import {
  normalizeLedgerReceipts,
  receiptUrlFromReceipts,
} from "@/shared/ledger/receiptHelpers";
import {
  hydrateLedgerSplits,
  primaryPayerUserId,
} from "@/shared/model/finance/ledgerSplits";
import {
  normalizePortfolioInstrument,
  normalizePortfolioPosition,
  normalizePortfolioTrade,
} from "@/shared/model/finance/portfolioBookHoldings";
import type {
  CurrencyCode,
  Ledger,
  LedgerCategory,
  LedgerExpense,
  LedgerMember,
  LedgerMemberRole,
  LedgerParticipant,
  LedgerStatus,
  PortfolioBook,
  PortfolioBookInstrument,
  PortfolioBookPosition,
  PortfolioBookTrade,
  PortfolioCapitalEvent,
  PortfolioMember,
  PortfolioParticipant,
} from "@/shared/model/finance/types";

export type SharedQueryResult<T> = {
  value: T;
  loading: boolean;
  error: string | null;
};

/** Module-level defaults keep the pre-fetch value identity-stable. */
export const EMPTY_LEDGERS: Ledger[] = [];
export const EMPTY_LEDGER_CATEGORIES: LedgerCategory[] = [];
export const EMPTY_LEDGER_EXPENSES: LedgerExpense[] = [];
export const EMPTY_PORTFOLIO_BOOKS: PortfolioBook[] = [];
export const EMPTY_CAPITAL_EVENTS: PortfolioCapitalEvent[] = [];
export const EMPTY_PORTFOLIO_HOLDINGS: {
  instruments: PortfolioBookInstrument[];
  positions: PortfolioBookPosition[];
  trades: PortfolioBookTrade[];
} = { instruments: [], positions: [], trades: [] };
export const EMPTY_LEDGER_MEMBERS: LedgerMember[] = [];
export const EMPTY_LEDGER_PARTICIPANTS: LedgerParticipant[] = [];
export const EMPTY_PORTFOLIO_MEMBERS: PortfolioMember[] = [];
export const EMPTY_PORTFOLIO_PARTICIPANTS: PortfolioParticipant[] = [];

export type RawRow = Record<string, unknown>;

export function rowId(raw: RawRow): string {
  return String(raw.id ?? "");
}

export function updatedAt(raw: RawRow): number {
  return Number(raw.updated_at) || 0;
}

export function deletedFlag(raw: RawRow): number {
  return raw.is_deleted === 1 ? 1 : 0;
}

export function nullableText(value: unknown): string | null {
  if (value == null) return null;
  const s = String(value);
  return s === "" ? null : s;
}

export function ledgerStatus(value: unknown): LedgerStatus {
  return value === "closed" || value === "settled" ? "closed" : "open";
}

export function currencyCode(value: unknown): CurrencyCode {
  return value === "USD" ? "USD" : "TWD";
}

/**
 * Catalog／roster GET bodies are `{ listKey: rows }` after raw-cache; older
 * batch queryFns and persist may still leave a bare array under the same key.
 */
export function rowsFromCache(data: unknown, listKey: string): RawRow[] {
  if (Array.isArray(data)) return data as RawRow[];
  if (data && typeof data === "object") {
    const inner = (data as Record<string, unknown>)[listKey];
    if (Array.isArray(inner)) return inner as RawRow[];
  }
  return [];
}

export function ledgersFromApi(data: unknown): Ledger[] {
  return rowsFromCache(data, "ledgers").map((raw) => ({
    id: rowId(raw),
    name: String(raw.name ?? ""),
    start_date: String(raw.start_date ?? ""),
    end_date: nullableText(raw.end_date),
    note: nullableText(raw.note),
    status: ledgerStatus(raw.status),
    owner_user_id: nullableText(raw.owner_user_id ?? raw.user_id),
    sharing_paused: raw.sharing_paused === 1 ? 1 : 0,
    sharing_paused_at:
      typeof raw.sharing_paused_at === "number" ? raw.sharing_paused_at : null,
    updated_at: updatedAt(raw),
    is_deleted: deletedFlag(raw),
  }));
}

export function ledgerCategoriesFromApi(data: unknown): LedgerCategory[] {
  return rowsFromCache(data, "ledgerCategories").map((raw) => ({
    id: rowId(raw),
    ledger_id: String(raw.ledger_id ?? ""),
    name: String(raw.name ?? ""),
    updated_at: updatedAt(raw),
    is_deleted: deletedFlag(raw),
  }));
}

/**
 * Splits and receipts arrive as JSON strings, exactly as sync pull sends them;
 * hydration runs through the same `hydrateLedgerSplits` path `mergeServer.ts`
 * uses so there is only one splits implementation.
 */
export function toLedgerExpense(raw: RawRow): LedgerExpense {
  const entryType = raw.entry_type === "income" ? "income" : "expense";
  const amountTwd = Number(raw.amount_twd) || 0;
  const feeTwd = entryType === "income" ? 0 : Number(raw.fee_twd) || 0;
  const legacyPayerId = nullableText(raw.payer_user_id);
  const { pay_splits, cost_shares } = hydrateLedgerSplits({
    entry_type: entryType,
    amount_twd: amountTwd,
    fee_twd: feeTwd,
    payer_user_id: legacyPayerId,
    pay_splits_json: raw.pay_splits_json,
    cost_shares_json: raw.cost_shares_json,
  });
  const ledgerId = String(raw.ledger_id ?? "");
  const id = rowId(raw);
  const timestamp = updatedAt(raw);
  const receipts = normalizeLedgerReceipts({
    receipts_json: raw.receipts_json,
    receipt_url: raw.receipt_url,
    updated_at: timestamp,
  });
  return {
    id,
    ledger_id: ledgerId,
    date: String(raw.date ?? ""),
    category_id: String(raw.category_id ?? ""),
    entry_type: entryType,
    amount_twd: amountTwd,
    amount_foreign: Number(raw.amount_foreign) || 0,
    foreign_currency: nullableText(raw.foreign_currency),
    fee_twd: feeTwd,
    description: nullableText(raw.description),
    payer: nullableText(raw.payer),
    payer_user_id: primaryPayerUserId(pay_splits) || legacyPayerId,
    pay_splits,
    cost_shares,
    created_by: nullableText(raw.created_by),
    receipts,
    receipt_url:
      receiptUrlFromReceipts(ledgerId, id, receipts) ??
      nullableText(raw.receipt_url),
    voice_note_url: nullableText(raw.voice_note_url),
    source:
      receipts.length > 0
        ? "receipt"
        : raw.source === "voice"
          ? "voice"
          : "manual",
    settled_tx_id: nullableText(raw.settled_tx_id),
    updated_at: timestamp,
    is_deleted: deletedFlag(raw),
  };
}

export function portfolioBooksFromApi(data: unknown): PortfolioBook[] {
  return rowsFromCache(data, "portfolioBooks").map((raw) => ({
    id: rowId(raw),
    name: String(raw.name ?? ""),
    currency: currencyCode(raw.currency),
    status: ledgerStatus(raw.status),
    owner_user_id: nullableText(raw.owner_user_id ?? raw.user_id),
    sharing_paused: raw.sharing_paused === 1 ? 1 : 0,
    sharing_paused_at:
      typeof raw.sharing_paused_at === "number" ? raw.sharing_paused_at : null,
    updated_at: updatedAt(raw),
    is_deleted: deletedFlag(raw),
  }));
}

export function capitalEventsFromApi(data: unknown): PortfolioCapitalEvent[] {
  return rowsFromCache(data, "portfolioCapitalEvents").map((raw) => ({
    id: rowId(raw),
    book_id: String(raw.book_id ?? ""),
    kind:
      raw.kind === "withdraw" || raw.kind === "pnl" ? raw.kind : "contribute",
    member_user_id: nullableText(raw.member_user_id),
    participant_id: nullableText(raw.participant_id),
    amount: Number(raw.amount) || 0,
    currency: currencyCode(raw.currency),
    note: nullableText(raw.note),
    created_by: nullableText(raw.created_by),
    date: String(raw.date ?? ""),
    updated_at: updatedAt(raw),
    is_deleted: deletedFlag(raw),
  }));
}

export function portfolioHoldingsFromApi(data: unknown): {
  instruments: PortfolioBookInstrument[];
  positions: PortfolioBookPosition[];
  trades: PortfolioBookTrade[];
} {
  if (!data || typeof data !== "object") return EMPTY_PORTFOLIO_HOLDINGS;
  const obj = data as Record<string, unknown>;
  const instruments = Array.isArray(obj.instruments)
    ? (obj.instruments as RawRow[]).map(normalizePortfolioInstrument)
    : [];
  const positions = Array.isArray(obj.positions)
    ? (obj.positions as RawRow[]).map(normalizePortfolioPosition)
    : [];
  const trades = Array.isArray(obj.trades)
    ? (obj.trades as RawRow[]).map(normalizePortfolioTrade)
    : [];
  return { instruments, positions, trades };
}

export function memberRole(value: unknown): LedgerMemberRole {
  return value === "owner" || value === "editor" || value === "viewer"
    ? value
    : "viewer";
}

export function ledgerMembersFromApi(data: unknown): LedgerMember[] {
  return rowsFromCache(data, "members").map((raw) => ({
    ledger_id: String(raw.ledger_id ?? ""),
    user_id: String(raw.user_id ?? ""),
    role: memberRole(raw.role),
    nickname: nullableText(raw.nickname),
    updated_at: updatedAt(raw),
  }));
}

export function ledgerParticipantsFromApi(data: unknown): LedgerParticipant[] {
  return rowsFromCache(data, "participants").map((raw) => ({
    ledger_id: String(raw.ledger_id ?? ""),
    id: rowId(raw),
    display_name: String(raw.display_name ?? ""),
    linked_user_id: nullableText(raw.linked_user_id),
    updated_at: updatedAt(raw),
    is_deleted: deletedFlag(raw),
  }));
}

export function portfolioMembersFromApi(data: unknown): PortfolioMember[] {
  return rowsFromCache(data, "members").map((raw) => ({
    book_id: String(raw.book_id ?? ""),
    user_id: String(raw.user_id ?? ""),
    role: memberRole(raw.role),
    nickname: nullableText(raw.nickname),
    updated_at: updatedAt(raw),
  }));
}

export function portfolioParticipantsFromApi(
  data: unknown,
): PortfolioParticipant[] {
  return rowsFromCache(data, "participants").map((raw) => ({
    book_id: String(raw.book_id ?? ""),
    id: rowId(raw),
    display_name: String(raw.display_name ?? ""),
    linked_user_id: nullableText(raw.linked_user_id),
    updated_at: updatedAt(raw),
    is_deleted: deletedFlag(raw),
  }));
}
