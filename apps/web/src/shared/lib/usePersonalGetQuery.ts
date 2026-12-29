import {
  keepPreviousData,
  type QueryKey,
  useQuery,
} from "@tanstack/react-query";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { api } from "@/shared/api/apiClient";

/**
 * Personal GET via TanStack Query; delayed loading on refetch; last-good on error.
 * Cache stores **raw** JSON; `map` runs in the observer so the same queryKey can
 * drive different views (e.g. dashboard KPIs vs month-report projections on
 * `stats/year`). Mapping inside `queryFn` poisoned the shared cache.
 * Invalidation (sync settle) replaces epoch / sourceIdentity reconcile.
 */
export function usePersonalGetQuery<TData, TMapped>(
  queryKey: QueryKey,
  path: string,
  map: (data: TData) => TMapped,
  errorMessage: string,
  initial: TMapped,
  enabled = true,
): {
  value: TMapped;
  loading: boolean;
  error: string | null;
  isSuccess: boolean;
} {
  const errorMessageRef = useRef(errorMessage);
  const lastGoodRef = useRef<TMapped>(initial);
  const hasCachedRef = useRef(false);
  const [delayedLoading, setDelayedLoading] = useState(false);

  useLayoutEffect(() => {
    errorMessageRef.current = errorMessage;
  }, [errorMessage]);

  const query = useQuery({
    queryKey,
    queryFn: async () => api.get(path).json<TData>(),
    enabled,
    placeholderData: keepPreviousData,
  });

  const mapped = useMemo(
    () => (query.data !== undefined ? map(query.data) : undefined),
    [query.data, map],
  );

  useEffect(() => {
    if (query.isSuccess && mapped !== undefined) {
      lastGoodRef.current = mapped;
      hasCachedRef.current = true;
    }
  }, [query.isSuccess, mapped]);

  useEffect(() => {
    if (!enabled || !query.isFetching) {
      setDelayedLoading(false);
      return;
    }
    if (hasCachedRef.current || mapped !== undefined) {
      const timer = setTimeout(() => setDelayedLoading(true), 400);
      return () => clearTimeout(timer);
    }
    setDelayedLoading(true);
  }, [enabled, query.isFetching, mapped]);

  const loading =
    enabled && query.isFetching && (delayedLoading || !hasCachedRef.current);

  const value =
    mapped !== undefined
      ? mapped
      : hasCachedRef.current
        ? lastGoodRef.current
        : initial;

  const error = query.isError ? errorMessageRef.current : null;

  return {
    value,
    loading,
    error,
    isSuccess: query.isSuccess || hasCachedRef.current,
  };
}
