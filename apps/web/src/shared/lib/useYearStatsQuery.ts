import { queryKeys } from "@/shared/api/queryKeys";
import { usePersonalReadsEnabled } from "@/shared/lib/personalReadsGate";
import { usePersonalGetQuery } from "@/shared/lib/usePersonalGetQuery";
import type { SyncStatusLite } from "@/shared/lib/useSyncReconcileEpoch";

/** GET /api/stats/year body. */
export type YearStatsResponse = {
  year: number;
  months: Array<{
    month: string;
    income_twd: number;
    expense_twd: number;
    net_twd: number;
    investment_pnl_twd?: number;
    by_category?: Array<{ category_id: string; amount_twd: number }>;
  }>;
};

/** GET /api/stats/invest-year body. */
export type InvestYearStatsResponse = {
  year: number;
  instruments: Array<{
    instrument_id: string;
    label: string;
    month_spend_twd: Record<string, number>;
    month_buy_twd?: Record<string, number>;
    month_sell_twd?: Record<string, number>;
    month_net_twd?: Record<string, number>;
  }>;
  totals_by_currency: Record<string, Record<string, number>>;
  sell_totals_by_currency?: Record<string, Record<string, number>>;
  net_totals_by_currency?: Record<string, Record<string, number>>;
};

export type DividendPayoutItem = {
  id: string;
  date: string;
  month: string;
  instrument_id: string;
  instrument_label: string;
  currency: string;
  amount_native: number;
  amount_twd: number;
  is_drip: boolean;
  description: string | null;
};

export type DividendInstrumentRow = {
  instrument_id: string;
  label: string;
  currency: string;
  total_twd: number;
  total_native: number;
  cash_twd: number;
  drip_twd: number;
  payout_count: number;
  share_percent: number;
  month_twd: Record<string, number>;
  month_native: Record<string, number>;
};

/** GET /api/stats/dividend-year body. */
export type DividendYearStatsResponse = {
  year: number;
  total_twd: number;
  cash_twd: number;
  drip_twd: number;
  payout_count: number;
  cash_count: number;
  drip_count: number;
  month_totals_twd: Record<string, number>;
  totals_by_currency: Record<string, Record<string, number>>;
  annual_totals_by_currency: Record<string, number>;
  instruments: DividendInstrumentRow[];
  items: DividendPayoutItem[];
};

/**
 * Fetch a year-scoped stats GET; delayed loading on refetch;
 * keeps last-good `value` on error.
 * `resource` = path segment under `stats/` (default `year`).
 */
export function useYearStatsQuery<T, TData = YearStatsResponse>(
  year: number,
  sourceIdentity: unknown,
  syncStatus: SyncStatusLite,
  map: (data: TData) => T,
  errorMessage: string,
  initial: T,
  resource = "year",
): { value: T; loading: boolean; error: string | null } {
  void sourceIdentity;
  void syncStatus;
  const enabled = usePersonalReadsEnabled();
  const queryKey =
    resource === "invest-year"
      ? queryKeys.personal.stats.investYear(year)
      : resource === "dividend-year"
        ? queryKeys.personal.stats.dividendYear(year)
        : queryKeys.personal.stats.year(year);
  const result = usePersonalGetQuery(
    queryKey,
    `stats/${resource}?year=${year}`,
    map,
    errorMessage,
    initial,
    enabled,
  );
  return {
    ...result,
    loading: !enabled || result.loading,
  };
}
