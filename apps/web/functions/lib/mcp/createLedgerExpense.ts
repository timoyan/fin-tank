/**
 * Create one shared-ledger expense or income. Does not write personal transactions.
 */
import currency from "currency.js";
import {
  authorize,
  type OAuthGrantPrincipal,
  type Principal,
  recordAuthzAuditEvent,
} from "#fn/authz";
import { type LedgerNotifyEnv, notifyLedgerDirty } from "#fn/ledgerNotify";
import {
  expenseCostTwd,
  hydrateSplits,
  type MoneySplit,
  parseMoneySplits,
  primaryPayerUserId,
  serializeMoneySplits,
  validateSplits,
} from "#fn/ledgerSplits";
import { toolError } from "#fn/mcp/errors";
import {
  hashIdempotencyPayload,
  lookupIdempotency,
  storeIdempotency,
} from "#fn/mcp/idempotency";
import {
  LEDGER_NOT_FOUND_MESSAGE,
  resolveLedgerAccess,
} from "#fn/mcp/ledgerAccess";
import { loadExchangeRates, todayTaipeiYmd } from "#fn/mcp/projections";
import type { McpToolResult } from "#fn/mcp/types";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const REJECTED_FIELDS = [
  "receipt_url",
  "receipts",
  "receipts_json",
  "voice_note_url",
  "settled_tx_id",
  "position_id",
  "quantity",
  "source_funding_id",
  "dest_funding_id",
  "funding_id",
] as const;

export type CreateLedgerExpenseInput = {
  ledger_id?: string;
  date?: string;
  entry_type?: string;
  amount_twd?: number;
  amount_foreign?: number;
  foreign_currency?: string;
  fee_twd?: number;
  category_id?: string;
  description?: string | null;
  pay_splits?: unknown;
  cost_shares?: unknown;
  idempotency_key?: string | null;
  receipt_url?: unknown;
  receipts?: unknown;
  receipts_json?: unknown;
  voice_note_url?: unknown;
  settled_tx_id?: unknown;
  position_id?: unknown;
  quantity?: unknown;
  source_funding_id?: unknown;
  dest_funding_id?: unknown;
  funding_id?: unknown;
};

export type CreatedLedgerExpense = {
  id: string;
  ledger_id: string;
  date: string;
  entry_type: "expense" | "income";
  amount_twd: number;
  amount_foreign: number;
  foreign_currency: string | null;
  fee_twd: number;
  category_id: string;
  description: string | null;
  pay_splits: MoneySplit[];
  cost_shares: MoneySplit[];
  payer_user_id: string | null;
};

export type CreateLedgerExpenseAuth = {
  userId: string;
  grantId: string;
  scopes: readonly string[];
  clientId?: string;
  resource?: string | null;
  resourceConstraints?: OAuthGrantPrincipal["resourceConstraints"];
  /** Optional real caller principal (e.g. UserSessionPrincipal from in-app chat). */
  principal?: Principal;
};

function toPrincipal(auth: CreateLedgerExpenseAuth): Principal {
  if (auth.principal) return auth.principal;
  return {
    kind: "oauth_grant",
    userId: auth.userId,
    clientId: auth.clientId ?? "mcp",
    grantId: auth.grantId,
    scopes: [...auth.scopes],
    resource: auth.resource ?? null,
    resourceConstraints: auth.resourceConstraints ?? null,
  };
}

type ExpenseRow = {
  id: string;
  ledger_id: string;
  date: string;
  entry_type: string | null;
  amount_twd: number;
  amount_foreign: number;
  foreign_currency: string | null;
  fee_twd: number;
  category_id: string;
  description: string | null;
  payer_user_id: string | null;
  pay_splits_json: string | null;
  cost_shares_json: string | null;
};

function fail(message: string): ToolFail {
  return toolError("invalid_input", message);
}

function readSplits(
  raw: unknown,
  label: string,
): { ok: true; splits: MoneySplit[] } | { ok: false; message: string } {
  if (raw == null) return { ok: true, splits: [] };
  if (!Array.isArray(raw)) return { ok: false, message: `${label} 格式不正確` };
  for (const item of raw) {
    if (!item || typeof item !== "object") {
      return { ok: false, message: `${label} 格式不正確` };
    }
    const row = item as Record<string, unknown>;
    if (typeof row.user_id !== "string" || !row.user_id.trim()) {
      return { ok: false, message: `${label} 格式不正確` };
    }
    if (
      typeof row.amount_twd !== "number" ||
      !Number.isFinite(row.amount_twd) ||
      row.amount_twd <= 0
    ) {
      return { ok: false, message: `${label} 金額須為正數` };
    }
  }
  return { ok: true, splits: parseMoneySplits(raw) };
}

function stableSplits(splits: MoneySplit[]): MoneySplit[] {
  return [...splits].sort(
    (a, b) => a.user_id.localeCompare(b.user_id) || a.amount_twd - b.amount_twd,
  );
}

function toCreated(row: ExpenseRow): CreatedLedgerExpense {
  const { entryType, pay, shares } = hydrateSplits(row);
  return {
    id: row.id,
    ledger_id: row.ledger_id,
    date: row.date,
    entry_type: entryType,
    amount_twd: Number(row.amount_twd) || 0,
    amount_foreign: Number(row.amount_foreign) || 0,
    foreign_currency: row.foreign_currency || null,
    fee_twd: entryType === "income" ? 0 : Number(row.fee_twd) || 0,
    category_id: row.category_id,
    description: row.description || null,
    pay_splits: pay,
    cost_shares: shares,
    payer_user_id: primaryPayerUserId(pay) || row.payer_user_id || null,
  };
}

async function loadExpense(
  db: D1Database,
  expenseId: string,
): Promise<CreatedLedgerExpense | null> {
  const row = await db
    .prepare(
      `SELECT id, ledger_id, date, entry_type, amount_twd, amount_foreign,
              foreign_currency, fee_twd, category_id, description, payer_user_id,
              pay_splits_json, cost_shares_json
         FROM ledger_expenses
        WHERE id = ? AND is_deleted = 0
        LIMIT 1`,
    )
    .bind(expenseId)
    .first<ExpenseRow>();
  return row ? toCreated(row) : null;
}

async function partyIds(
  db: D1Database,
  ledgerId: string,
  ownerUserId: string,
): Promise<Set<string>> {
  const members = await db
    .prepare("SELECT user_id FROM ledger_members WHERE ledger_id = ?")
    .bind(ledgerId)
    .all<{ user_id: string }>();
  const participants = await db
    .prepare(
      `SELECT id FROM ledger_participants
        WHERE ledger_id = ? AND is_deleted = 0`,
    )
    .bind(ledgerId)
    .all<{ id: string }>();
  const ids = new Set<string>();
  if (ownerUserId) ids.add(ownerUserId);
  for (const row of members.results || []) {
    if (row.user_id) ids.add(row.user_id);
  }
  for (const row of participants.results || []) {
    if (row.id) ids.add(row.id);
  }
  return ids;
}

type LedgerAccessOk = Extract<
  Awaited<ReturnType<typeof resolveLedgerAccess>>,
  { ok: true }
>;

type ParsedLedgerExpenseInput = {
  ledgerId: string;
  date: string;
  entryType: "expense" | "income";
  categoryId: string;
  description: string | null;
  paySplits: MoneySplit[];
  shareSplits: MoneySplit[];
};

type ToolFail = Extract<McpToolResult<never>, { ok: false }>;

function parseCreateLedgerExpenseInput(
  input: CreateLedgerExpenseInput,
  today: string,
): { ok: true; data: ParsedLedgerExpenseInput } | ToolFail {
  const ledgerId =
    typeof input.ledger_id === "string" ? input.ledger_id.trim() : "";
  if (!ledgerId) return fail("ledger_id 必填");

  const date = typeof input.date === "string" ? input.date.trim() : "";
  if (!date || !DATE_RE.test(date)) return fail("date 必填且須為 YYYY-MM-DD");
  if (date > today) return fail("不可建立未來日期的交易");

  const entryType =
    input.entry_type == null || input.entry_type === ""
      ? "expense"
      : input.entry_type;
  if (entryType !== "expense" && entryType !== "income") {
    return fail("entry_type 須為 expense 或 income");
  }

  const categoryId =
    typeof input.category_id === "string" ? input.category_id.trim() : "";
  if (!categoryId) return fail("category_id 必填");

  let description: string | null = null;
  if (input.description != null) {
    if (typeof input.description !== "string") {
      return fail("description 格式不正確");
    }
    description = input.description.trim() || null;
  }

  const payParsed = readSplits(input.pay_splits, "pay_splits");
  if (!payParsed.ok) return fail(payParsed.message);
  const shareParsed = readSplits(input.cost_shares, "cost_shares");
  if (!shareParsed.ok) return fail(shareParsed.message);
  if (entryType === "income" && shareParsed.splits.length > 0) {
    return fail("income must not have cost_shares");
  }
  return {
    ok: true,
    data: {
      ledgerId,
      date,
      entryType,
      categoryId,
      description,
      paySplits: payParsed.splits,
      shareSplits: shareParsed.splits,
    },
  };
}

async function authorizeLedgerExpenseWrite(
  db: D1Database,
  principal: Principal,
  authUserId: string,
  access: LedgerAccessOk,
): Promise<McpToolResult<never> | null> {
  const writeDecision = authorize(principal, "ledger.expense.write", {
    kind: "shared_container",
    containerKind: "ledger",
    containerId: access.data.ledger.id,
    role: access.data.role,
    status: access.data.ledger.status,
    sharingPaused: access.data.ledger.sharing_paused,
    allowExternalAgent: access.data.ledger.allow_mcp_access !== 0,
  });
  if (writeDecision.allow) return null;
  await recordAuthzAuditEvent(db, {
    userId:
      principal.kind === "oauth_grant" || principal.kind === "user_session"
        ? principal.userId
        : authUserId,
    principalKind: principal.kind,
    grantId: principal.kind === "oauth_grant" ? principal.grantId : null,
    capability: "ledger.expense.write",
    resourceType: "ledger",
    resourceId: access.data.ledger.id,
    decision: "deny",
    reason: writeDecision.reason,
  });
  if (writeDecision.reason === "external_agent_disabled") {
    return toolError("forbidden", "此共享帳本未開放外部 Agent 存取");
  }
  if (writeDecision.reason === "resource_constrained") {
    return toolError("not_found", LEDGER_NOT_FOUND_MESSAGE);
  }
  return toolError("forbidden", "目前不能在這本共享帳本記帳");
}

async function checkExpenseIdempotency(
  db: D1Database,
  auth: CreateLedgerExpenseAuth,
  ledgerId: string,
  parsed: ParsedLedgerExpenseInput,
  input: CreateLedgerExpenseInput,
  nowMs: number,
): Promise<
  | { ok: true; idemKey: string | null; requestHash: string }
  | { ok: false; result: McpToolResult<CreatedLedgerExpense> }
> {
  const idemKey =
    typeof input.idempotency_key === "string" && input.idempotency_key.trim()
      ? input.idempotency_key.trim()
      : null;
  if (!idemKey) return { ok: true, idemKey: null, requestHash: "" };
  const requestHash = await hashIdempotencyPayload({
    ledger_id: ledgerId,
    date: parsed.date,
    entry_type: parsed.entryType,
    amount_twd: input.amount_twd ?? null,
    amount_foreign: input.amount_foreign ?? null,
    foreign_currency:
      typeof input.foreign_currency === "string"
        ? input.foreign_currency.trim().toUpperCase()
        : null,
    fee_twd: input.fee_twd ?? null,
    category_id: parsed.categoryId,
    description: parsed.description,
    pay_splits:
      input.pay_splits == null ? null : stableSplits(parsed.paySplits),
    cost_shares:
      input.cost_shares == null ? null : stableSplits(parsed.shareSplits),
  });
  const looked = await lookupIdempotency(
    db,
    auth.userId,
    auth.grantId,
    idemKey,
    requestHash,
    nowMs,
  );
  if (looked.status === "conflict") {
    return {
      ok: false,
      result: toolError("conflict", "冪等鍵衝突：內容與先前請求不同"),
    };
  }
  if (looked.status === "hit") {
    const existing = await loadExpense(db, looked.transaction_id);
    if (existing) return { ok: false, result: { ok: true, data: existing } };
    return {
      ok: false,
      result: toolError("conflict", "冪等鍵指向的紀錄不存在"),
    };
  }
  return { ok: true, idemKey, requestHash };
}

async function resolveAndValidateSplits(
  db: D1Database,
  access: LedgerAccessOk,
  authUserId: string,
  entryType: "expense" | "income",
  cost: number,
  paySplits: MoneySplit[],
  shareSplits: MoneySplit[],
  input: CreateLedgerExpenseInput,
): Promise<{ ok: true; pay: MoneySplit[]; shares: MoneySplit[] } | ToolFail> {
  const parties = await partyIds(
    db,
    access.data.ledger.id,
    access.data.ledger.user_id,
  );
  let pay = paySplits;
  let shares = entryType === "income" ? [] : shareSplits;
  if (pay.length === 0) {
    if (input.pay_splits != null) return fail("pay_splits required");
    if (!parties.has(authUserId)) {
      return fail("實付或分攤對象不是這本帳本的成員");
    }
    pay = [{ user_id: authUserId, amount_twd: cost }];
  }
  if (entryType !== "income" && shares.length === 0) {
    if (input.cost_shares != null || pay.length !== 1) {
      return fail("cost_shares required");
    }
    const payer = pay[0];
    if (payer) {
      shares = [{ user_id: payer.user_id, amount_twd: payer.amount_twd }];
    }
  }
  const splitErr = validateSplits(entryType, pay, shares, cost);
  if (splitErr) return fail(splitErr);
  for (const row of [...pay, ...shares]) {
    if (!parties.has(row.user_id)) {
      return fail("實付或分攤對象不是這本帳本的成員");
    }
  }
  return { ok: true, pay, shares };
}

export async function createLedgerExpense(
  db: D1Database,
  auth: CreateLedgerExpenseAuth,
  input: CreateLedgerExpenseInput,
  opts?: { todayYmd?: string; nowMs?: number; notifyEnv?: LedgerNotifyEnv },
): Promise<McpToolResult<CreatedLedgerExpense>> {
  for (const key of REJECTED_FIELDS) {
    if (input[key] !== undefined) return fail("此欄位不接受");
  }
  const principal = toPrincipal(auth);
  const scopeDecision = authorize(principal, "ledger.expense.write", {
    kind: "capability_only",
  });
  if (!scopeDecision.allow) {
    return toolError("forbidden", "insufficient_scope");
  }
  const parsed = parseCreateLedgerExpenseInput(
    input,
    opts?.todayYmd ?? todayTaipeiYmd(),
  );
  if (!parsed.ok) return parsed;

  const { ledgerId, date, entryType, categoryId, description } = parsed.data;
  const access = await resolveLedgerAccess(db, ledgerId, auth.userId);
  if (!access.ok) return access;
  const authError = await authorizeLedgerExpenseWrite(
    db,
    principal,
    auth.userId,
    access,
  );
  if (authError) return authError;

  const nowMs = opts?.nowMs ?? Date.now();
  const idem = await checkExpenseIdempotency(
    db,
    auth,
    access.data.ledger.id,
    parsed.data,
    input,
    nowMs,
  );
  if (!idem.ok) return idem.result;

  const amounts = await resolveAmounts(db, input, entryType);
  if (!amounts.ok) return amounts;
  const { amountTwd, amountForeign, foreignCurrency, feeTwd } = amounts.data;

  const category = await db
    .prepare(
      `SELECT id FROM ledger_categories
        WHERE ledger_id = ? AND id = ? AND is_deleted = 0
        LIMIT 1`,
    )
    .bind(access.data.ledger.id, categoryId)
    .first<{ id: string }>();
  if (!category) return toolError("not_found", "科目不存在");

  const resolvedSplits = await resolveAndValidateSplits(
    db,
    access,
    auth.userId,
    entryType,
    expenseCostTwd(entryType, amountTwd, feeTwd),
    parsed.data.paySplits,
    parsed.data.shareSplits,
    input,
  );
  if (!resolvedSplits.ok) return resolvedSplits;

  const { pay, shares } = resolvedSplits;
  const id = crypto.randomUUID();
  await db
    .prepare(
      `INSERT INTO ledger_expenses (
        user_id, id, ledger_id, date, category_id, amount_twd, amount_foreign,
        foreign_currency, fee_twd, description, payer, payer_user_id, created_by,
        receipt_url, receipts_json, voice_note_url, source, settled_tx_id,
        entry_type, pay_splits_json, cost_shares_json, updated_at, is_deleted
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      access.data.ledger.user_id,
      id,
      access.data.ledger.id,
      date,
      categoryId,
      amountTwd,
      amountForeign,
      foreignCurrency,
      feeTwd,
      description,
      null,
      primaryPayerUserId(pay),
      auth.userId,
      null,
      null,
      null,
      "manual",
      null,
      entryType,
      serializeMoneySplits(pay),
      entryType === "income" ? null : serializeMoneySplits(shares),
      nowMs,
      0,
    )
    .run();

  if (idem.idemKey) {
    await storeIdempotency(db, {
      userId: auth.userId,
      grantId: auth.grantId,
      idempotencyKey: idem.idemKey,
      requestHash: idem.requestHash,
      transactionId: id,
      nowMs,
    });
  }
  await notifyLedgerDirty(
    opts?.notifyEnv ?? { DB: db },
    access.data.ledger.id,
    nowMs,
  );

  const created = await loadExpense(db, id);
  if (!created) return toolError("internal", "記帳寫入後讀不到");
  if (principal.kind === "oauth_grant") {
    await recordAuthzAuditEvent(db, {
      userId: principal.userId,
      principalKind: principal.kind,
      grantId: principal.grantId,
      capability: "ledger.expense.write",
      resourceType: "ledger",
      resourceId: access.data.ledger.id,
      decision: "allow",
      now: nowMs,
    });
  }
  return { ok: true, data: created };
}

async function resolveAmounts(
  db: D1Database,
  input: CreateLedgerExpenseInput,
  entryType: "expense" | "income",
): Promise<
  McpToolResult<{
    amountTwd: number;
    amountForeign: number;
    foreignCurrency: string | null;
    feeTwd: number;
  }>
> {
  let fee = 0;
  if (input.fee_twd != null) {
    if (
      typeof input.fee_twd !== "number" ||
      !Number.isFinite(input.fee_twd) ||
      input.fee_twd < 0
    ) {
      return fail("fee_twd 須為 0 以上的數字");
    }
    fee = currency(input.fee_twd).value;
  }
  if (entryType === "income") {
    if (fee > 0) return fail("收入不可有手續費");
    fee = 0;
  }

  const hasForeignAmount = input.amount_foreign != null;
  const hasForeignCurrency =
    input.foreign_currency != null &&
    String(input.foreign_currency).trim() !== "";
  if (hasForeignAmount !== hasForeignCurrency) {
    return fail("外幣金額與幣別需同時提供");
  }

  let amountTwd: number | null = null;
  if (input.amount_twd != null) {
    if (
      typeof input.amount_twd !== "number" ||
      !Number.isFinite(input.amount_twd) ||
      input.amount_twd <= 0
    ) {
      return fail("amount_twd 須為正數");
    }
    const normalizedTwd = currency(input.amount_twd).value;
    if (normalizedTwd <= 0) return fail("amount_twd 須為正數");
    amountTwd = normalizedTwd;
  }

  let amountForeign = 0;
  let foreignCurrency: string | null = null;
  if (hasForeignAmount && hasForeignCurrency) {
    const foreign = input.amount_foreign;
    if (
      typeof foreign !== "number" ||
      !Number.isFinite(foreign) ||
      foreign <= 0
    ) {
      return fail("amount_foreign 須為正數");
    }
    const code = String(input.foreign_currency).trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(code)) return fail("foreign_currency 須為三碼幣別");
    if (code === "TWD") return fail("台幣請用 amount_twd");
    amountForeign = foreign;
    foreignCurrency = code;
    if (amountTwd == null) {
      const rates = await loadExchangeRates(db);
      const rate = rates[code];
      if (!rate || rate === 0) return fail("找不到匯率，無法折合台幣");
      const converted = currency(foreign).divide(rate).value;
      if (!Number.isFinite(converted) || converted <= 0) {
        return fail("無法折合台幣");
      }
      amountTwd = converted;
    }
  }

  if (amountTwd == null || amountTwd <= 0) return fail("amount_twd 須為正數");
  return {
    ok: true,
    data: { amountTwd, amountForeign, foreignCurrency, feeTwd: fee },
  };
}
