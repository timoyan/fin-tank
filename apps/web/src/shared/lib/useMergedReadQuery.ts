import { useMemo } from "react";
import { mergeLwwRows } from "@/shared/lib/mergeLwwRows";

export type MergedReadQueryResult<T> = {
  value: T;
  loading: boolean;
  error: string | null;
};

type LwwRow = { id: string; updated_at: number };

type QuerySnapshot<T> = {
  value: T;
  loading: boolean;
  error: string | null;
};

/** LWW overlay for a query snapshot + store rows (personal catalog, domain, shared lists). */
export function useMergedReadRows<T extends LwwRow>(
  query: QuerySnapshot<T[]>,
  store: readonly T[],
): MergedReadQueryResult<T[]> {
  const value = useMemo(
    () => mergeLwwRows(query.value, store),
    [query.value, store],
  );
  return { value, loading: query.loading, error: query.error };
}

/** Runs `useQueryHook(enabled)` then {@link useMergedReadRows}. */
export function useMergedReadQuery<T extends LwwRow>(
  useQueryHook: (enabled: boolean) => QuerySnapshot<T[]>,
  store: readonly T[],
  enabled = true,
): MergedReadQueryResult<T[]> {
  const query = useQueryHook(enabled);
  return useMergedReadRows(query, store);
}
