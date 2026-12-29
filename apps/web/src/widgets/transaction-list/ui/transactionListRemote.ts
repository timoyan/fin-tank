import type { Transaction } from "@/shared/model/finance/types";

export type RemoteListItem = {
  id: string;
  date: string;
  amount: number;
  currency: string;
  exchange_rate: number;
  category_id: string | null;
  category_name?: string | null;
  source_funding_id: string;
  dest_funding_id: string | null;
  description: string | null;
  kind: string;
  updated_at: number;
};

export function remoteItemToTx(row: RemoteListItem): Transaction {
  return {
    id: row.id,
    date: row.date,
    amount: row.amount,
    currency: row.currency || "TWD",
    exchange_rate: row.exchange_rate ?? 1,
    category_id: row.category_id || "",
    source_funding_id: row.source_funding_id,
    dest_funding_id: row.dest_funding_id,
    description: row.description,
    kind: (row.kind as Transaction["kind"]) || "cash",
    updated_at: row.updated_at,
    is_deleted: 0,
  };
}

export function sortListedTxs(rows: Transaction[]): Transaction[] {
  return [...rows].sort((a, b) => {
    const byDate = b.date.localeCompare(a.date);
    if (byDate !== 0) return byDate;
    return (b.updated_at || 0) - (a.updated_at || 0);
  });
}

/** Match GET /api/transactions filters (exclude_buy_sell + date/category). */
export function txMatchesListFilters(
  tx: Transaction,
  from: string,
  to: string,
  categoryId: string,
): boolean {
  if (tx.is_deleted === 1) return false;
  const kind = tx.kind || "cash";
  if (kind === "buy" || kind === "sell") return false;
  if (from && tx.date < from) return false;
  if (to && tx.date > to) return false;
  if (categoryId && tx.category_id !== categoryId) return false;
  return true;
}

/**
 * Optimistically patch the API-backed list after a local write so the UI does
 * not wait for debounce→push→GET (which otherwise returns stale D1 rows).
 */
export function applyLocalWriteToRemoteList(
  prev: Transaction[] | null,
  tx: Transaction,
  from: string,
  to: string,
  categoryId: string,
): Transaction[] {
  const base = prev ? [...prev] : [];
  const idx = base.findIndex((t) => t.id === tx.id);
  if (tx.is_deleted === 1) {
    if (idx >= 0) base.splice(idx, 1);
    return sortListedTxs(base);
  }
  if (!txMatchesListFilters(tx, from, to, categoryId)) {
    if (idx >= 0) base.splice(idx, 1);
    return sortListedTxs(base);
  }
  if (idx >= 0) base[idx] = { ...tx, is_deleted: 0 };
  else base.push({ ...tx, is_deleted: 0 });
  return sortListedTxs(base);
}
