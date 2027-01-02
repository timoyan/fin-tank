/**
 * Shared ledger／portfolio read helpers (102).
 *
 * Rows are field-for-field what the `/api/sync` ledgers pull emits for the
 * same table (minus `user_id`, plus an `owner_user_id` alias on containers),
 * so arrays are drop-in for the client store. Soft-deleted rows are returned
 * with `is_deleted: 1`, exactly where sync already sends them, so the client
 * overlay can retire a row it cached before the delete.
 *
 * Split columns stay JSON strings on the wire; `hydrateLedgerSplits` on the
 * client is the single splits implementation.
 */

import { normalizeLedgerStatus } from "./ledgers";
import { accessibleBookIds, accessibleLedgerIds } from "./syncPull/accessible";

export type SharedLedger = {
  id: string;
  name: string;
  start_date: string;
  end_date: string | null;
  note: string | null;
  status: "open" | "closed";
  owner_user_id: string | null;
  sharing_paused: 0 | 1;
  sharing_paused_at: number | null;
  allow_mcp_access: 0 | 1;
  updated_at: number;
  is_deleted: 0 | 1;
};

export type SharedLedgerExpense = {
  id: string;
  ledger_id: string;
  date: string;
  category_id: string;
  entry_type: "expense" | "income";
  amount_twd: number;
  amount_foreign: number;
  foreign_currency: string | null;
  fee_twd: number;
  description: string | null;
  payer: string | null;
  payer_user_id: string | null;
  pay_splits_json: string | null;
  cost_shares_json: string | null;
  created_by: string | null;
  receipt_url: string | null;
  receipts_json: string | null;
  voice_note_url: string | null;
  source: string;
  settled_tx_id: string | null;
  updated_at: number;
  is_deleted: 0 | 1;
};

export type SharedLedgerCategory = {
  id: string;
  ledger_id: string;
  name: string;
  updated_at: number;
  is_deleted: 0 | 1;
};

export type SharedPortfolioBook = {
  id: string;
  name: string;
  currency: "TWD" | "USD";
  status: "open" | "closed";
  owner_user_id: string | null;
  sharing_paused: 0 | 1;
  sharing_paused_at: number | null;
  allow_mcp_access: 0 | 1;
  updated_at: number;
  is_deleted: 0 | 1;
};

export type SharedCapitalEvent = {
  id: string;
  book_id: string;
  kind: "contribute" | "withdraw" | "pnl";
  member_user_id: string | null;
  participant_id: string | null;
  amount: number;
  currency: "TWD" | "USD";
  note: string | null;
  created_by: string | null;
  date: string;
  updated_at: number;
  is_deleted: 0 | 1;
};

export type SharedPortfolioInstrument = {
  id: string;
  book_id: string;
  symbol: string;
  name: string;
  currency: "TWD" | "USD";
  asset_class: "stock" | "etf" | "fund";
  last_price: number;
  last_price_at: number;
  data_source_provider: string | null;
  data_source_code: string | null;
  last_synced_nav_date: string | null;
  updated_at: number;
  is_deleted: 0 | 1;
};

export type SharedPortfolioPosition = {
  id: string;
  book_id: string;
  instrument_id: string;
  quantity: number;
  cost_basis: number;
  updated_at: number;
  is_deleted: 0 | 1;
};

export type SharedPortfolioTrade = {
  id: string;
  book_id: string;
  instrument_id: string;
  kind: "buy" | "sell" | "dividend";
  date: string;
  quantity: number;
  unit_price: number;
  amount: number;
  fee: number;
  realized_pnl: number | null;
  currency: "TWD" | "USD";
  note: string | null;
  created_by: string | null;
  updated_at: number;
  is_deleted: 0 | 1;
};

export type SharedPortfolioHoldings = {
  instruments: SharedPortfolioInstrument[];
  positions: SharedPortfolioPosition[];
  trades: SharedPortfolioTrade[];
};

export type SharedExpensePage = {
  expenses: SharedLedgerExpense[];
  nextCursor?: string;
};

type Row = Record<string, unknown>;

function text(value: unknown): string {
  return value == null ? "" : String(value);
}

function nullableText(value: unknown): string | null {
  if (value == null) return null;
  const s = String(value);
  return s === "" ? null : s;
}

function num(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function flag(value: unknown): 0 | 1 {
  return value ? 1 : 0;
}

function nullableInt(value: unknown): number | null {
  if (value == null) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function currency(value: unknown): "TWD" | "USD" {
  return value === "USD" ? "USD" : "TWD";
}

export function toSharedLedger(row: Row): SharedLedger {
  return {
    id: text(row.id),
    name: text(row.name),
    start_date: text(row.start_date),
    end_date: nullableText(row.end_date),
    note: nullableText(row.note),
    status: normalizeLedgerStatus(row.status),
    owner_user_id: nullableText(row.owner_user_id ?? row.user_id),
    sharing_paused: flag(row.sharing_paused),
    sharing_paused_at: nullableInt(row.sharing_paused_at),
    allow_mcp_access: row.allow_mcp_access === 0 ? 0 : 1,
    updated_at: num(row.updated_at),
    is_deleted: flag(row.is_deleted),
  };
}

export function toSharedLedgerExpense(row: Row): SharedLedgerExpense {
  return {
    id: text(row.id),
    ledger_id: text(row.ledger_id),
    date: text(row.date),
    category_id: text(row.category_id),
    entry_type: row.entry_type === "income" ? "income" : "expense",
    amount_twd: num(row.amount_twd),
    amount_foreign: num(row.amount_foreign),
    foreign_currency: nullableText(row.foreign_currency),
    fee_twd: num(row.fee_twd),
    description: nullableText(row.description),
    payer: nullableText(row.payer),
    payer_user_id: nullableText(row.payer_user_id),
    pay_splits_json: nullableText(row.pay_splits_json),
    cost_shares_json: nullableText(row.cost_shares_json),
    created_by: nullableText(row.created_by),
    receipt_url: nullableText(row.receipt_url),
    receipts_json: nullableText(row.receipts_json),
    voice_note_url: nullableText(row.voice_note_url),
    source: text(row.source) || "manual",
    settled_tx_id: nullableText(row.settled_tx_id),
    updated_at: num(row.updated_at),
    is_deleted: flag(row.is_deleted),
  };
}

export function toSharedLedgerCategory(row: Row): SharedLedgerCategory {
  return {
    id: text(row.id),
    ledger_id: text(row.ledger_id),
    name: text(row.name),
    updated_at: num(row.updated_at),
    is_deleted: flag(row.is_deleted),
  };
}

export function toSharedPortfolioBook(row: Row): SharedPortfolioBook {
  return {
    id: text(row.id),
    name: text(row.name),
    currency: currency(row.currency),
    status: normalizeLedgerStatus(row.status),
    owner_user_id: nullableText(row.owner_user_id ?? row.user_id),
    sharing_paused: flag(row.sharing_paused),
    sharing_paused_at: nullableInt(row.sharing_paused_at),
    allow_mcp_access: row.allow_mcp_access === 0 ? 0 : 1,
    updated_at: num(row.updated_at),
    is_deleted: flag(row.is_deleted),
  };
}

export function toSharedCapitalEvent(row: Row): SharedCapitalEvent {
  return {
    id: text(row.id),
    book_id: text(row.book_id),
    kind:
      row.kind === "withdraw" || row.kind === "pnl" ? row.kind : "contribute",
    member_user_id: nullableText(row.member_user_id),
    participant_id: nullableText(row.participant_id),
    amount: num(row.amount),
    currency: currency(row.currency),
    note: nullableText(row.note),
    created_by: nullableText(row.created_by),
    date: text(row.date),
    updated_at: num(row.updated_at),
    is_deleted: flag(row.is_deleted),
  };
}

/** Opaque continuation token over the `(date DESC, id DESC)` expense keyset. */
export type ExpenseCursor = { v: 1; d: string; id: string };

export const EXPENSE_LIMIT_DEFAULT = 100;
export const EXPENSE_LIMIT_MAX = 200;

export function encodeExpenseCursor(cursor: ExpenseCursor): string {
  return encodeURIComponent(JSON.stringify(cursor));
}

/**
 * @returns the cursor, or `null` when the token is malformed or not `v: 1`.
 * Callers answer `400` on `null` — a silent restart from page one would make a
 * truncated list look complete.
 */
export function decodeExpenseCursor(raw: string): ExpenseCursor | null {
  if (!raw) return null;
  let body = raw;
  try {
    body = decodeURIComponent(raw);
  } catch {
    body = raw;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return null;
  }
  const { v, d, id } = parsed as Record<string, unknown>;
  if (v !== 1) return null;
  if (typeof d !== "string" || d === "") return null;
  if (typeof id !== "string" || id === "") return null;
  return { v: 1, d, id };
}

/** `limit` clamped to `[1, 200]`; absent or non-numeric falls back to 100. */
export function clampExpenseLimit(raw: string | null | undefined): number {
  if (raw == null || raw === "") return EXPENSE_LIMIT_DEFAULT;
  const n = Number(raw);
  if (!Number.isFinite(n)) return EXPENSE_LIMIT_DEFAULT;
  return Math.min(EXPENSE_LIMIT_MAX, Math.max(1, Math.trunc(n)));
}

function inPlaceholders(count: number): string {
  return new Array(count).fill("?").join(",");
}

const LEDGER_COLUMNS = `id, name, start_date, end_date, note, status,
       user_id AS owner_user_id, sharing_paused, sharing_paused_at, allow_mcp_access, updated_at, is_deleted`;

const EXPENSE_COLUMNS = `id, ledger_id, date, category_id, entry_type, amount_twd, amount_foreign,
       foreign_currency, fee_twd, description, payer, payer_user_id, pay_splits_json,
       cost_shares_json, created_by, receipt_url, receipts_json, voice_note_url, source,
       settled_tx_id, updated_at, is_deleted`;

const BOOK_COLUMNS = `id, name, currency, status, user_id AS owner_user_id,
       sharing_paused, sharing_paused_at, allow_mcp_access, updated_at, is_deleted`;

const CAPITAL_EVENT_COLUMNS = `id, book_id, kind, member_user_id, participant_id, amount,
       currency, note, created_by, date, updated_at, is_deleted`;

/** Ledgers the user owns or is a member of, ordered `start_date DESC, id`. */
export async function listSharedLedgers(
  db: D1Database,
  userId: string,
): Promise<SharedLedger[]> {
  const ids = await accessibleLedgerIds(db, userId);
  if (ids.length === 0) return [];
  const { results } = await db
    .prepare(
      `SELECT ${LEDGER_COLUMNS}
         FROM ledgers
         WHERE id IN (${inPlaceholders(ids.length)})
         ORDER BY start_date DESC, id`,
    )
    .bind(...ids)
    .all<Row>();
  return (results || []).map(toSharedLedger);
}

/** Full per-ledger taxonomy, ordered `name COLLATE NOCASE, id`. */
export async function listSharedLedgerCategories(
  db: D1Database,
  ledgerId: string,
): Promise<SharedLedgerCategory[]> {
  const { results } = await db
    .prepare(
      `SELECT id, ledger_id, name, updated_at, is_deleted
         FROM ledger_categories
         WHERE ledger_id = ?
         ORDER BY name COLLATE NOCASE, id`,
    )
    .bind(ledgerId)
    .all<Row>();
  return (results || []).map(toSharedLedgerCategory);
}

/**
 * One keyset page of a ledger's expenses, ordered `date DESC, id DESC`.
 * Reads `limit + 1` rows to decide whether another page exists; `nextCursor`
 * is omitted on the last page.
 */
export async function listSharedLedgerExpensesPage(
  db: D1Database,
  ledgerId: string,
  options: { limit: number; cursor?: ExpenseCursor | null },
): Promise<SharedExpensePage> {
  const { limit, cursor } = options;
  const where = cursor
    ? "ledger_id = ? AND (date < ? OR (date = ? AND id < ?))"
    : "ledger_id = ?";
  const params: unknown[] = cursor
    ? [ledgerId, cursor.d, cursor.d, cursor.id]
    : [ledgerId];
  const { results } = await db
    .prepare(
      `SELECT ${EXPENSE_COLUMNS}
         FROM ledger_expenses
         WHERE ${where}
         ORDER BY date DESC, id DESC
         LIMIT ?`,
    )
    .bind(...params, limit + 1)
    .all<Row>();
  const rows = results || [];
  const hasMore = rows.length > limit;
  const expenses = rows.slice(0, limit).map(toSharedLedgerExpense);
  const last = expenses[expenses.length - 1];
  if (!hasMore || !last) return { expenses };
  return {
    expenses,
    nextCursor: encodeExpenseCursor({ v: 1, d: last.date, id: last.id }),
  };
}

/** Books the user owns or is a member of, ordered `updated_at DESC, id`. */
export async function listSharedPortfolioBooks(
  db: D1Database,
  userId: string,
): Promise<SharedPortfolioBook[]> {
  const ids = await accessibleBookIds(db, userId);
  if (ids.length === 0) return [];
  const { results } = await db
    .prepare(
      `SELECT ${BOOK_COLUMNS}
         FROM portfolio_books
         WHERE id IN (${inPlaceholders(ids.length)})
         ORDER BY updated_at DESC, id`,
    )
    .bind(...ids)
    .all<Row>();
  return (results || []).map(toSharedPortfolioBook);
}

/** All capital events for one book, ordered `date DESC, id`. */
export async function listSharedCapitalEvents(
  db: D1Database,
  bookId: string,
): Promise<SharedCapitalEvent[]> {
  const { results } = await db
    .prepare(
      `SELECT ${CAPITAL_EVENT_COLUMNS}
         FROM portfolio_capital_events
         WHERE book_id = ?
         ORDER BY date DESC, id`,
    )
    .bind(bookId)
    .all<Row>();
  return (results || []).map(toSharedCapitalEvent);
}

const PORTFOLIO_INSTRUMENT_COLUMNS = `id, book_id, symbol, name, currency, asset_class,
       last_price, last_price_at, data_source_provider, data_source_code,
       last_synced_nav_date, updated_at, is_deleted`;

const PORTFOLIO_POSITION_COLUMNS =
  "id, book_id, instrument_id, quantity, cost_basis, updated_at, is_deleted";

const PORTFOLIO_TRADE_COLUMNS = `id, book_id, instrument_id, kind, date, quantity, unit_price,
       amount, fee, realized_pnl, currency, note, created_by, updated_at, is_deleted`;

export function toSharedPortfolioInstrument(
  row: Row,
): SharedPortfolioInstrument {
  const assetClass =
    row.asset_class === "etf" || row.asset_class === "fund"
      ? row.asset_class
      : "stock";
  return {
    id: text(row.id),
    book_id: text(row.book_id),
    symbol: text(row.symbol),
    name: text(row.name),
    currency: currency(row.currency),
    asset_class: assetClass,
    last_price: num(row.last_price),
    last_price_at: num(row.last_price_at),
    data_source_provider: nullableText(row.data_source_provider),
    data_source_code: nullableText(row.data_source_code),
    last_synced_nav_date: nullableText(row.last_synced_nav_date),
    updated_at: num(row.updated_at),
    is_deleted: flag(row.is_deleted),
  };
}

export function toSharedPortfolioPosition(row: Row): SharedPortfolioPosition {
  return {
    id: text(row.id),
    book_id: text(row.book_id),
    instrument_id: text(row.instrument_id),
    quantity: num(row.quantity),
    cost_basis: num(row.cost_basis),
    updated_at: num(row.updated_at),
    is_deleted: flag(row.is_deleted),
  };
}

export function toSharedPortfolioTrade(row: Row): SharedPortfolioTrade {
  const kind =
    row.kind === "sell" || row.kind === "dividend" ? row.kind : "buy";
  const rawRealized = row.realized_pnl;
  const realized =
    rawRealized === null || rawRealized === undefined
      ? null
      : Number(rawRealized);
  return {
    id: text(row.id),
    book_id: text(row.book_id),
    instrument_id: text(row.instrument_id),
    kind,
    date: text(row.date),
    quantity: num(row.quantity),
    unit_price: num(row.unit_price),
    amount: num(row.amount),
    fee: num(row.fee),
    realized_pnl:
      kind === "sell" && realized !== null && Number.isFinite(realized)
        ? realized
        : null,
    currency: currency(row.currency),
    note: nullableText(row.note),
    created_by: nullableText(row.created_by),
    updated_at: num(row.updated_at),
    is_deleted: flag(row.is_deleted),
  };
}

/** Shared portfolio book holdings (instruments, positions, trades) for one book. */
export async function listSharedPortfolioHoldings(
  db: D1Database,
  bookId: string,
): Promise<SharedPortfolioHoldings> {
  const [instrRes, posRes, tradeRes] = await db.batch([
    db
      .prepare(
        `SELECT ${PORTFOLIO_INSTRUMENT_COLUMNS}
           FROM portfolio_instruments
           WHERE book_id = ?
           ORDER BY symbol ASC, id ASC`,
      )
      .bind(bookId),
    db
      .prepare(
        `SELECT ${PORTFOLIO_POSITION_COLUMNS}
           FROM portfolio_positions
           WHERE book_id = ?
           ORDER BY id ASC`,
      )
      .bind(bookId),
    db
      .prepare(
        `SELECT ${PORTFOLIO_TRADE_COLUMNS}
           FROM portfolio_trades
           WHERE book_id = ?
           ORDER BY date DESC, updated_at DESC, id DESC`,
      )
      .bind(bookId),
  ]);

  return {
    instruments: ((instrRes.results as Row[]) || []).map(
      toSharedPortfolioInstrument,
    ),
    positions: ((posRes.results as Row[]) || []).map(toSharedPortfolioPosition),
    trades: ((tradeRes.results as Row[]) || []).map(toSharedPortfolioTrade),
  };
}
