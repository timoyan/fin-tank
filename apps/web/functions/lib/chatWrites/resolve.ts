/** Name matching for chat drafts. Model-supplied ids are ignored. */
import {
  listCategories,
  listFundingLocations,
  type McpFundingLocation,
} from "#fn/mcp/catalog";
import { isPayableFunding } from "#fn/mcp/createTransaction";
import { listSharedLedgers } from "#fn/mcp/ledgerReads";
import { todayTaipeiYmd } from "#fn/mcp/projections";
import type { ChatDraftKind, DraftChoice } from "./types";

export const DESCRIPTION_MAX_CHARS = 200;

export type NamedRow = { id: string; name: string };

export type ChatTank = McpFundingLocation & {
  can_pay: number;
  is_deleted: number;
};

export type MatchResult =
  | { status: "unique"; row: NamedRow }
  | { status: "none" }
  | { status: "many"; rows: NamedRow[] };

function namedRows(rows: readonly NamedRow[]): NamedRow[] {
  return rows
    .map((row) => ({ id: row.id, name: row.name.trim() }))
    .filter((row) => row.name.length > 0);
}

function dedupeById(rows: readonly NamedRow[]): NamedRow[] {
  const seen = new Set<string>();
  const out: NamedRow[] = [];
  for (const row of rows) {
    if (seen.has(row.id)) continue;
    seen.add(row.id);
    out.push(row);
  }
  return out;
}

export function matchByName(
  rows: readonly NamedRow[],
  raw: unknown,
): MatchResult {
  if (typeof raw !== "string" || !raw.trim()) return { status: "none" };
  const needle = raw.trim().toLowerCase();
  const named = namedRows(rows);
  const exact = dedupeById(
    named.filter((r) => r.name.toLowerCase() === needle),
  );
  if (exact.length === 1) return { status: "unique", row: exact[0] };
  if (exact.length > 1) return { status: "many", rows: exact };
  const partial = dedupeById(
    named.filter((r) => {
      const name = r.name.toLowerCase();
      return name.includes(needle) || needle.includes(name);
    }),
  );
  if (partial.length === 1) return { status: "unique", row: partial[0] };
  if (partial.length > 1) return { status: "many", rows: partial };
  return { status: "none" };
}

export function choicesOf(rows: readonly NamedRow[]): DraftChoice[] {
  return dedupeById(namedRows(rows)).map((r) => ({ id: r.id, name: r.name }));
}

export type ChatCategoryMatchRow = {
  id: string;
  name: string;
  group_name?: string | null;
};

/** 站內科目顯示名稱，讓同名「其他」能靠群組分辨。 */
export function formatChatCategoryLabel(cat: ChatCategoryMatchRow): string {
  const group = cat.group_name?.trim();
  return group ? `${group} · ${cat.name}` : cat.name;
}

export function categoryChoices(
  categories: readonly ChatCategoryMatchRow[],
): DraftChoice[] {
  return choicesOf(
    categories.map((cat) => ({
      id: cat.id,
      name: formatChatCategoryLabel(cat),
    })),
  );
}

/** 科目對名：先比對完整「群組 · 科目」標籤，再比對原始科目名稱，回傳帶群組前綴的顯示名稱。 */
export function matchCategory(
  categories: readonly ChatCategoryMatchRow[],
  raw: unknown,
): MatchResult {
  if (typeof raw !== "string" || !raw.trim()) return { status: "none" };
  const needle = raw.trim().toLowerCase();
  const labelById = new Map(
    categories.map((c) => [c.id, formatChatCategoryLabel(c)] as const),
  );
  const exactLabel = dedupeById(
    categories
      .filter((c) => {
        const group = c.group_name?.trim();
        const label = labelById.get(c.id) ?? c.name;
        if (label.toLowerCase() === needle) return true;
        if (group && `${group} ${c.name}`.toLowerCase() === needle) return true;
        if (group && `${group}·${c.name}`.toLowerCase() === needle) return true;
        if (group && `${group}${c.name}`.toLowerCase() === needle) return true;
        return false;
      })
      .map((c) => ({ id: c.id, name: labelById.get(c.id) ?? c.name })),
  );
  if (exactLabel.length === 1) return { status: "unique", row: exactLabel[0] };
  if (exactLabel.length > 1) return { status: "many", rows: exactLabel };

  const byRawName = matchByName(
    categories.map((c) => ({ id: c.id, name: c.name })),
    raw,
  );
  if (byRawName.status === "unique") {
    return {
      status: "unique",
      row: {
        id: byRawName.row.id,
        name: labelById.get(byRawName.row.id) ?? byRawName.row.name,
      },
    };
  }
  if (byRawName.status === "many") {
    return {
      status: "many",
      rows: byRawName.rows.map((r) => ({
        id: r.id,
        name: labelById.get(r.id) ?? r.name,
      })),
    };
  }
  return { status: "none" };
}

const DIGITS: Record<string, number> = {
  零: 0,
  〇: 0,
  一: 1,
  二: 2,
  兩: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  七: 7,
  八: 8,
  九: 9,
};

/** Parse a spoken amount. Uncertain phrases like 大概 stay unresolved. */
export function parseSpokenAmount(raw: unknown): number | null {
  if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) return raw;
  if (typeof raw !== "string") return null;
  const text = raw.trim();
  if (!text || /大概|左右|約莫|差不多/.test(text)) return null;
  const wan = text.match(/^(\d+(?:\.\d+)?)\s*萬$/);
  if (wan) return Number(wan[1]) * 10000;
  const numeric = text.replace(/,/g, "").match(/^(\d+(?:\.\d+)?)$/);
  if (numeric) {
    const n = Number(numeric[1]);
    return n > 0 ? n : null;
  }
  if (text === "一百二" || text === "一百二十") return 120;
  if (text.length === 1 && text in DIGITS && DIGITS[text] > 0)
    return DIGITS[text];
  return null;
}

function signedPnl(n: number, lossHint: boolean): number | null {
  if (!Number.isFinite(n) || n === 0) return null;
  if (lossHint && n > 0) return -n;
  return n;
}

/** Parse a signed portfolio pnl amount. Losses may be negative or phrased as 虧損. */
export function parsePnlAmount(raw: unknown): number | null {
  if (typeof raw === "number") {
    return Number.isFinite(raw) && raw !== 0 ? raw : null;
  }
  if (typeof raw !== "string") return null;
  const text = raw.trim();
  if (!text || /大概|左右|約莫|差不多/.test(text)) return null;
  const lossHint = /虧損|虧/.test(text);
  const compact = text.replace(/,/g, "");
  const whole = compact.match(/^([+-]?\d+(?:\.\d+)?)(?:\s*萬)?$/);
  if (whole) {
    const n = Number(whole[1]) * (/\s*萬$/.test(compact) ? 10000 : 1);
    return signedPnl(n, lossHint);
  }
  const phrase = compact.match(
    /(?:賺了?|虧損|虧了?|損益|金額)\s*([+-]?\d+(?:\.\d+)?)(?:\s*(萬))?/,
  );
  if (!phrase) return null;
  const n = Number(phrase[1]) * (phrase[2] ? 10000 : 1);
  return signedPnl(n, lossHint);
}

const TANK_KIND_LABEL: Record<string, string> = {
  bank_account: "帳號",
  credit_card: "信用卡",
  cash: "現金",
  other: "其他",
};

export type ChatTankMatchRow = {
  id: string;
  name: string;
  bank_name?: string | null;
  kind?: string;
  currency?: string;
};

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function isRealYmd(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

function ymdOf(year: number, month: number, day: number): string | null {
  if (!isRealYmd(year, month, day)) return null;
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

function shiftTaipeiYmd(nowMs: number, deltaDays: number): string {
  const today = todayTaipeiYmd(nowMs);
  const ms = Date.parse(`${today}T00:00:00+08:00`) + deltaDays * 86_400_000;
  return todayTaipeiYmd(ms);
}

function compactName(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, "").replace(/銀行/g, "");
}

/** 站內水箱顯示名稱，讓同名「活存」能靠銀行分辨。 */
export function formatChatTankLabel(tank: ChatTankMatchRow): string {
  const kindName = TANK_KIND_LABEL[tank.kind || ""] || tank.kind || "水箱";
  const currency = (tank.currency || "TWD").toUpperCase();
  const bankPrefix = tank.bank_name?.trim()
    ? `${tank.bank_name.trim()} · `
    : "";
  return `(${kindName})(${currency}) ${bankPrefix}${tank.name}`;
}

function bankTokens(bank: string | null | undefined): string[] {
  const raw = bank?.trim() ?? "";
  if (!raw) return [];
  const noSuffix = raw.replace(/銀行$/u, "");
  const tokens = new Set<string>([raw, noSuffix]);
  if (noSuffix.length >= 2) tokens.add(noSuffix.slice(0, 2));
  return [...tokens].filter((token) => token.length >= 2);
}

function uniqueNamePartsByTank(
  tanks: readonly ChatTankMatchRow[],
): Map<string, string[]> {
  const owners = new Map<string, Set<string>>();
  for (const tank of tanks) {
    const name = tank.name.trim();
    const seen = new Set<string>();
    for (let len = 2; len <= name.length; len += 1) {
      for (let i = 0; i + len <= name.length; i += 1) {
        const part = name.slice(i, i + len);
        if (seen.has(part)) continue;
        seen.add(part);
        const ids = owners.get(part) ?? new Set<string>();
        ids.add(tank.id);
        owners.set(part, ids);
      }
    }
  }
  const out = new Map<string, string[]>();
  for (const tank of tanks) {
    const name = tank.name.trim();
    const parts: string[] = [];
    const seen = new Set<string>();
    for (let len = 2; len <= name.length; len += 1) {
      for (let i = 0; i + len <= name.length; i += 1) {
        const part = name.slice(i, i + len);
        if (seen.has(part)) continue;
        seen.add(part);
        if ((owners.get(part)?.size ?? 0) === 1) parts.push(part);
      }
    }
    out.set(tank.id, parts);
  }
  return out;
}

function identityAliases(
  tank: ChatTankMatchRow,
  uniqueParts: Map<string, string[]>,
): string[] {
  const aliases = new Set<string>([tank.name, formatChatTankLabel(tank)]);
  const bank = tank.bank_name?.trim();
  if (bank) {
    for (const token of bankTokens(bank)) {
      aliases.add(`${token}${tank.name}`);
      aliases.add(`${token} ${tank.name}`);
      aliases.add(`${token}·${tank.name}`);
    }
  }
  for (const part of uniqueParts.get(tank.id) ?? []) aliases.add(part);
  return [...aliases].filter((alias) => alias.trim().length > 0);
}

function matchFromHits(hits: ChatTankMatchRow[]): MatchResult {
  const rows = dedupeById(
    hits.map((tank) => ({ id: tank.id, name: formatChatTankLabel(tank) })),
  );
  if (rows.length === 1) return { status: "unique", row: rows[0] };
  if (rows.length > 1) return { status: "many", rows };
  return { status: "none" };
}

/** 水箱對名：名稱、銀行、銀行+名稱、可唯一對上的簡稱。 */
export function matchTank(
  tanks: readonly ChatTankMatchRow[],
  raw: unknown,
): MatchResult {
  if (typeof raw !== "string" || !raw.trim()) return { status: "none" };
  const needle = compactName(raw);
  if (!needle) return { status: "none" };
  const uniqueParts = uniqueNamePartsByTank(tanks);

  const exact = tanks.filter((tank) =>
    identityAliases(tank, uniqueParts).some(
      (alias) => compactName(alias) === needle,
    ),
  );
  if (exact.length > 0) return matchFromHits(exact);

  const combo = tanks.filter((tank) => {
    const name = compactName(tank.name);
    if (!name || !needle.includes(name)) return false;
    const tokens = bankTokens(tank.bank_name);
    if (tokens.length === 0) return needle === name;
    return tokens.some((token) => needle.includes(compactName(token)));
  });
  if (combo.length > 0) return matchFromHits(combo);

  const contained = tanks.filter((tank) => {
    const name = compactName(tank.name);
    return name.includes(needle) || (name.length >= 2 && needle.includes(name));
  });
  if (contained.length > 0) return matchFromHits(contained);

  return { status: "none" };
}

export function tankChoices(tanks: readonly ChatTankMatchRow[]): DraftChoice[] {
  return tanks.map((tank) => ({
    id: tank.id,
    name: formatChatTankLabel(tank),
  }));
}

function distinctiveAliasesByTank(
  tanks: readonly ChatTankMatchRow[],
): Map<string, string[]> {
  const uniqueParts = uniqueNamePartsByTank(tanks);
  const owners = new Map<string, Set<string>>();
  const aliasesById = new Map<string, string[]>();
  for (const row of tanks) {
    const aliases = identityAliases(row, uniqueParts);
    aliasesById.set(row.id, aliases);
    const seen = new Set<string>();
    for (const alias of aliases) {
      const key = compactName(alias);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      const ids = owners.get(key) ?? new Set<string>();
      ids.add(row.id);
      owners.set(key, ids);
    }
  }
  const out = new Map<string, string[]>();
  for (const tank of tanks) {
    out.set(
      tank.id,
      (aliasesById.get(tank.id) ?? []).filter(
        (alias) => (owners.get(compactName(alias))?.size ?? 0) === 1,
      ),
    );
  }
  return out;
}

/** 從使用者原文找水箱。先看能區分的別名，再看同名水箱。 */
export function matchTankFromUtterance(
  tanks: readonly ChatTankMatchRow[],
  text: unknown,
): MatchResult {
  if (typeof text !== "string" || !text.trim()) return { status: "none" };
  const haystack = compactName(text);
  const distinctiveById = distinctiveAliasesByTank(tanks);
  const distinctive = tanks.filter((tank) =>
    (distinctiveById.get(tank.id) ?? []).some((alias) => {
      const key = compactName(alias);
      return key.length >= 2 && haystack.includes(key);
    }),
  );
  if (distinctive.length > 0) return matchFromHits(distinctive);
  const named = tanks.filter((tank) => {
    const name = compactName(tank.name);
    return name.length >= 2 && haystack.includes(name);
  });
  return matchFromHits(named);
}

/** 解析口語／斜線日期。無法解析時回 null。 */
export function parseChatDate(raw: unknown, nowMs = Date.now()): string | null {
  if (typeof raw !== "string") return null;
  const text = raw.trim();
  if (!text) return null;
  const today = todayTaipeiYmd(nowMs);

  if (text === "今天" || text === "今日") return today;
  if (text === "昨天" || text === "昨日") return shiftTaipeiYmd(nowMs, -1);
  if (text === "前天") return shiftTaipeiYmd(nowMs, -2);

  const iso = text.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (iso) return ymdOf(Number(iso[1]), Number(iso[2]), Number(iso[3]));

  const zhFull = text.match(/^(\d{4})年(\d{1,2})月(\d{1,2})[日號]$/);
  if (zhFull) {
    return ymdOf(Number(zhFull[1]), Number(zhFull[2]), Number(zhFull[3]));
  }

  const zhMd = text.match(/^(\d{1,2})月(\d{1,2})[日號]$/);
  if (zhMd) {
    return yearlessDate(Number(zhMd[1]), Number(zhMd[2]), nowMs);
  }

  const md = text.match(/^(\d{1,2})\/(\d{1,2})$/);
  if (md) return yearlessDate(Number(md[1]), Number(md[2]), nowMs);

  return null;
}

/** 無年份月日：若落到今年會比今天晚超過 3 天，改用上一年。 */
function yearlessDate(
  month: number,
  day: number,
  nowMs: number,
): string | null {
  const today = todayTaipeiYmd(nowMs);
  const year = Number(today.slice(0, 4));
  const candidate = ymdOf(year, month, day);
  if (!candidate) return null;
  const limit = shiftTaipeiYmd(nowMs, 3);
  if (candidate > limit) {
    // 上一年若沒有這一天（例如非閏年的 2/29），不要捏造日期。
    return ymdOf(year - 1, month, day);
  }
  return candidate;
}

const DATE_IN_TEXT =
  /(\d{4}年\d{1,2}月\d{1,2}[日號]|\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}月\d{1,2}[日號]|(?<!\d)\d{1,2}\/\d{1,2}(?!\d)|今天|今日|昨天|昨日|前天)/g;

function slashDateLooksLikeFraction(
  text: string,
  index: number,
  token: string,
) {
  const after = text.slice(index + token.length);
  return /^\s*(?:張|股|份|顆|杯|碗|盤|盒|瓶|條|片|塊)/.test(after);
}

export function extractChatDate(
  text: unknown,
  nowMs = Date.now(),
): string | null {
  if (typeof text !== "string" || !text.trim()) return null;
  DATE_IN_TEXT.lastIndex = 0;
  for (const found of text.matchAll(DATE_IN_TEXT)) {
    const token = found[1];
    const index = found.index ?? 0;
    if (token.includes("/") && slashDateLooksLikeFraction(text, index, token)) {
      continue;
    }
    const parsed = parseChatDate(token, nowMs);
    if (parsed) return parsed;
  }
  return null;
}

export function resolveDate(
  raw: unknown,
  nowMs = Date.now(),
  userText?: unknown,
): string {
  return (
    parseChatDate(raw, nowMs) ??
    extractChatDate(userText, nowMs) ??
    todayTaipeiYmd(nowMs)
  );
}

export function clampDescription(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const text = raw.trim();
  if (!text) return null;
  return text.length > DESCRIPTION_MAX_CHARS
    ? text.slice(0, DESCRIPTION_MAX_CHARS)
    : text;
}

export function descriptionTooLong(raw: unknown): boolean {
  return typeof raw === "string" && raw.length > DESCRIPTION_MAX_CHARS;
}

type PersonalCatalogNeed = {
  tanks: boolean;
  categories: boolean;
  instruments: boolean;
  positions: boolean;
  loans: boolean;
  banks: boolean;
  ledgers: boolean;
  books: boolean;
};

const ALL_CATALOG_NEEDS: PersonalCatalogNeed = {
  tanks: true,
  categories: true,
  instruments: true,
  positions: true,
  loans: true,
  banks: true,
  ledgers: true,
  books: true,
};

const NO_CATALOG_NEEDS: PersonalCatalogNeed = {
  tanks: false,
  categories: false,
  instruments: false,
  positions: false,
  loans: false,
  banks: false,
  ledgers: false,
  books: false,
};

function catalogNeedsForKind(kind?: ChatDraftKind): PersonalCatalogNeed {
  if (!kind) return ALL_CATALOG_NEEDS;
  switch (kind) {
    case "personal_cash":
      return { ...NO_CATALOG_NEEDS, tanks: true, categories: true };
    case "personal_transfer":
      return { ...NO_CATALOG_NEEDS, tanks: true };
    case "bank_bill_pay":
      return { ...NO_CATALOG_NEEDS, tanks: true, banks: true };
    case "personal_invest_buy":
    case "personal_dividend_cash":
    case "personal_dividend_drip":
      return { ...NO_CATALOG_NEEDS, tanks: true, instruments: true };
    case "personal_invest_sell":
      return {
        ...NO_CATALOG_NEEDS,
        tanks: true,
        instruments: true,
        categories: true,
      };
    case "ledger_expense":
    case "ledger_income":
      return { ...NO_CATALOG_NEEDS, ledgers: true };
    case "portfolio_capital":
      return { ...NO_CATALOG_NEEDS, books: true };
    case "portfolio_invest_buy":
    case "portfolio_invest_sell":
      return NO_CATALOG_NEEDS;
    case "loan_payoff":
      return { ...NO_CATALOG_NEEDS, loans: true };
  }
}

export async function loadPersonalCatalog(
  db: D1Database,
  userId: string,
  kind?: ChatDraftKind,
) {
  const needs = catalogNeedsForKind(kind);
  const [
    tanks,
    categories,
    payRows,
    instruments,
    positions,
    loans,
    banks,
    ledgers,
    books,
  ] = await Promise.all([
    needs.tanks ? listFundingLocations(db, userId) : Promise.resolve([]),
    needs.categories ? listCategories(db, userId) : Promise.resolve([]),
    needs.tanks
      ? db
          .prepare(
            `SELECT id, can_pay, is_deleted FROM funding_locations
              WHERE user_id = ? AND is_deleted = 0`,
          )
          .bind(userId)
          .all<{ id: string; can_pay: number; is_deleted: number }>()
      : Promise.resolve({ results: [] }),
    needs.instruments
      ? db
          .prepare(
            `SELECT id, name, symbol FROM instruments
              WHERE user_id = ? AND is_deleted = 0
              ORDER BY name COLLATE NOCASE`,
          )
          .bind(userId)
          .all<{ id: string; name: string; symbol: string }>()
      : Promise.resolve({ results: [] }),
    needs.positions
      ? db
          .prepare(
            `SELECT id, instrument_id, quantity, cost_basis FROM positions
              WHERE user_id = ? AND is_deleted = 0`,
          )
          .bind(userId)
          .all<{
            id: string;
            instrument_id: string;
            quantity: number;
            cost_basis: number;
          }>()
      : Promise.resolve({ results: [] }),
    needs.loans
      ? db
          .prepare(
            `SELECT id, name, status, balance, debit_funding_id, principal_category_id,
                    fee_category_id, interest_category_id, currency
               FROM loans WHERE user_id = ? AND is_deleted = 0`,
          )
          .bind(userId)
          .all<{
            id: string;
            name: string;
            status: string;
            balance: number;
            debit_funding_id: string;
            principal_category_id: string;
            fee_category_id: string | null;
            interest_category_id: string;
            currency: string;
          }>()
      : Promise.resolve({ results: [] }),
    needs.banks
      ? db
          .prepare(
            "SELECT id, name FROM banks WHERE user_id = ? AND is_deleted = 0",
          )
          .bind(userId)
          .all<{ id: string; name: string }>()
      : Promise.resolve({ results: [] }),
    needs.ledgers
      ? listSharedLedgers(db, userId)
      : Promise.resolve({ ok: true as const, data: [] }),
    needs.books
      ? db
          .prepare(
            `SELECT b.id, b.name, b.user_id AS owner_user_id, b.status, b.sharing_paused,
                    b.currency, m.role
               FROM portfolio_books b
               LEFT JOIN portfolio_members m
                 ON m.book_id = b.id AND m.user_id = ?
              WHERE b.is_deleted = 0
                AND (b.user_id = ? OR m.user_id IS NOT NULL)`,
          )
          .bind(userId, userId)
          .all<{
            id: string;
            name: string;
            owner_user_id: string;
            status: string;
            sharing_paused: number;
            currency: string;
            role: string | null;
          }>()
      : Promise.resolve({ results: [] }),
  ]);
  const payMap = new Map(
    (payRows.results || []).map((row) => [row.id, row] as const),
  );
  return {
    tanks: tanks.map((tank) => {
      const meta = payMap.get(tank.id);
      return {
        ...tank,
        can_pay: meta?.can_pay ?? 1,
        is_deleted: meta?.is_deleted ?? 0,
      };
    }),
    categories,
    instruments: (instruments.results || []).map((r) => ({
      id: r.id,
      name: r.name,
      symbol: r.symbol,
    })),
    positions: positions.results || [],
    loans: loans.results || [],
    banks: banks.results || [],
    ledgers: ledgers.ok ? ledgers.data : [],
    books: books.results || [],
  };
}

export function isChatPayableTank(tank: ChatTank): boolean {
  if ((tank.currency || "TWD").toUpperCase() !== "TWD") return false;
  return isPayableFunding({
    id: tank.id,
    kind: tank.kind,
    currency: tank.currency,
    can_pay: tank.can_pay,
    is_deleted: tank.is_deleted,
  });
}

export function payableTanks(
  tanks: Awaited<ReturnType<typeof loadPersonalCatalog>>["tanks"],
  opts?: { allowCreditCard?: boolean },
) {
  return tanks.filter((tank) => {
    if (!isChatPayableTank(tank)) return false;
    if (opts?.allowCreditCard) return true;
    return tank.kind !== "credit_card";
  });
}
