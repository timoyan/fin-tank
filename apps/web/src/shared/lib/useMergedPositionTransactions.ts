import { useMemo } from "react";
import { queryKeys } from "@/shared/api/queryKeys";
import { mergeLwwRows } from "@/shared/lib/mergeLwwRows";
import { usePersonalGetQuery } from "@/shared/lib/usePersonalGetQuery";
import type {
  Transaction,
  TransactionKind,
} from "@/shared/model/finance/types";

const EMPTY_TXS: Transaction[] = [];

type RawItem = {
  id?: string;
  date?: string;
  amount?: number;
  currency?: string;
  exchange_rate?: number;
  category_id?: string | null;
  source_funding_id?: string;
  dest_funding_id?: string | null;
  description?: string | null;
  kind?: string;
  updated_at?: number;
  position_id?: string | null;
  quantity?: number | null;
  is_deleted?: number;
};

function itemToTx(row: RawItem): Transaction {
  return {
    id: String(row.id ?? ""),
    date: String(row.date ?? ""),
    amount: Number(row.amount) || 0,
    currency: (row.currency as Transaction["currency"]) || "TWD",
    exchange_rate: Number(row.exchange_rate) || 1,
    category_id: row.category_id || "",
    source_funding_id: String(row.source_funding_id ?? ""),
    dest_funding_id: row.dest_funding_id ?? null,
    description: row.description ?? null,
    kind: (row.kind as TransactionKind) || "cash",
    updated_at: Number(row.updated_at) || 0,
    is_deleted: row.is_deleted === 1 ? 1 : 0,
    position_id: row.position_id ?? null,
    quantity: row.quantity ?? null,
  };
}

function txsFromListApi(data: { items?: RawItem[] }): Transaction[] {
  return (data.items || []).map(itemToTx);
}

export type SharedQueryResult<T> = {
  value: T;
  loading: boolean;
  error: string | null;
};

/**
 * Position-scoped invest trade history via GET /api/transactions?position_id=
 * （tombstones included）. Merge with local store overlay for in-flight writes.
 */
export function useMergedPositionTransactions(
  store: readonly Transaction[],
  positionId: string | null,
  enabled = true,
): SharedQueryResult<Transaction[]> {
  const listParams = {
    positionId: positionId || undefined,
    excludeBuySell: false as boolean,
  };
  const path =
    positionId != null && positionId.length > 0
      ? `transactions?position_id=${encodeURIComponent(positionId)}&exclude_buy_sell=0&limit=100`
      : "transactions";
  const query = usePersonalGetQuery(
    queryKeys.personal.transactions.list(listParams),
    path,
    txsFromListApi,
    "無法載入持倉交易",
    EMPTY_TXS,
    enabled && positionId != null && positionId.length > 0,
  );

  const value = useMemo(() => {
    if (!positionId) return EMPTY_TXS;
    const serverScoped = query.value.filter(
      (t) => t.position_id === positionId,
    );
    const storeScoped = store.filter((t) => t.position_id === positionId);
    return mergeLwwRows(serverScoped, storeScoped);
  }, [query.value, store, positionId]);

  return { value, loading: query.loading, error: query.error };
}
