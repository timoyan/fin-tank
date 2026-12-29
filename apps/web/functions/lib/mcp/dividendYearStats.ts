/**
 * Personal annual dividend stats from D1 (`GET /api/stats/dividend-year`).
 * Preserves historical dividends even when positions/instruments are soft-deleted.
 */
import currency from "currency.js";
import { formatInvestInstrumentLabel } from "#fn/mcp/investYearStats";
import {
  type ExchangeRatesMap,
  loadExchangeRates,
  toTwd,
} from "#fn/mcp/projections";
import { yearDateRange } from "#fn/mcp/yearStats";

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

export type DividendYearStats = {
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

export type DividendTxRow = {
  id: string;
  date: string;
  amount: number;
  currency: string | null;
  exchange_rate: number | null;
  description: string | null;
  kind: string | null;
  is_deleted: number;
  position_id: string | null;
  instrument_id: string | null;
  instrument_symbol: string | null;
  instrument_name: string | null;
  instrument_currency: string | null;
};

export function aggregateDividendYearStats(
  year: number,
  rows: ReadonlyArray<DividendTxRow>,
  dripBuyIds: ReadonlySet<string>,
  rates: ExchangeRatesMap,
): DividendYearStats {
  let totalTwd = currency(0);
  let cashTwd = currency(0);
  let dripTwd = currency(0);
  let payoutCount = 0;
  let cashCount = 0;
  let dripCount = 0;

  const monthTotalsTwd = new Map<string, currency>();
  const totalsByCurrency = new Map<string, Map<string, currency>>();
  const annualByCurrency = new Map<string, currency>();

  type InstAcc = {
    instrument_id: string;
    label: string;
    currency: string;
    total_twd: currency;
    total_native: currency;
    cash_twd: currency;
    drip_twd: currency;
    payout_count: number;
    month_twd: Map<string, currency>;
    month_native: Map<string, currency>;
  };
  const byInstrument = new Map<string, InstAcc>();
  const items: DividendPayoutItem[] = [];

  for (const row of rows) {
    if (row.is_deleted === 1 || row.kind !== "dividend") continue;
    if (!row.date.startsWith(`${year}-`)) continue;
    const amountNative = Math.abs(Number(row.amount) || 0);
    if (!Number.isFinite(amountNative) || amountNative <= 0) continue;

    const month = row.date.slice(0, 7);
    const ccy =
      (row.currency || row.instrument_currency || "TWD").trim().toUpperCase() ||
      "TWD";
    const amountTwdVal = toTwd(amountNative, ccy, rates, row.exchange_rate);
    const amountTwd = currency(amountTwdVal);
    const amountNat = currency(amountNative);

    const isDrip =
      row.id.startsWith("div-") && dripBuyIds.has(`drip-${row.id.slice(4)}`);

    const instrumentId = row.instrument_id || `__removed__:${ccy}`;
    const rawLabel = formatInvestInstrumentLabel(
      row.instrument_symbol,
      row.instrument_name,
    );
    const instrumentLabel = rawLabel || "已移除標的";
    const desc =
      typeof row.description === "string" && row.description.trim()
        ? row.description.trim()
        : null;

    items.push({
      id: row.id,
      date: row.date,
      month,
      instrument_id: instrumentId,
      instrument_label: instrumentLabel,
      currency: ccy,
      amount_native: amountNat.value,
      amount_twd: amountTwd.value,
      is_drip: isDrip,
      description: desc,
    });

    totalTwd = totalTwd.add(amountTwd);
    payoutCount += 1;
    if (isDrip) {
      dripTwd = dripTwd.add(amountTwd);
      dripCount += 1;
    } else {
      cashTwd = cashTwd.add(amountTwd);
      cashCount += 1;
    }

    monthTotalsTwd.set(
      month,
      (monthTotalsTwd.get(month) ?? currency(0)).add(amountTwd),
    );

    let ccyMonths = totalsByCurrency.get(ccy);
    if (!ccyMonths) {
      ccyMonths = new Map<string, currency>();
      totalsByCurrency.set(ccy, ccyMonths);
    }
    ccyMonths.set(month, (ccyMonths.get(month) ?? currency(0)).add(amountNat));
    annualByCurrency.set(
      ccy,
      (annualByCurrency.get(ccy) ?? currency(0)).add(amountNat),
    );

    let instAcc = byInstrument.get(instrumentId);
    if (!instAcc) {
      instAcc = {
        instrument_id: instrumentId,
        label: instrumentLabel,
        currency: row.instrument_currency?.trim().toUpperCase() || ccy,
        total_twd: currency(0),
        total_native: currency(0),
        cash_twd: currency(0),
        drip_twd: currency(0),
        payout_count: 0,
        month_twd: new Map<string, currency>(),
        month_native: new Map<string, currency>(),
      };
      byInstrument.set(instrumentId, instAcc);
    }
    instAcc.total_twd = instAcc.total_twd.add(amountTwd);
    instAcc.total_native = instAcc.total_native.add(amountNat);
    if (isDrip) {
      instAcc.drip_twd = instAcc.drip_twd.add(amountTwd);
    } else {
      instAcc.cash_twd = instAcc.cash_twd.add(amountTwd);
    }
    instAcc.payout_count += 1;
    instAcc.month_twd.set(
      month,
      (instAcc.month_twd.get(month) ?? currency(0)).add(amountTwd),
    );
    instAcc.month_native.set(
      month,
      (instAcc.month_native.get(month) ?? currency(0)).add(amountNat),
    );
  }

  items.sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    if (a.id !== b.id) return a.id < b.id ? 1 : -1;
    return 0;
  });

  const yearTotalVal = totalTwd.value;
  const instruments: DividendInstrumentRow[] = Array.from(byInstrument.values())
    .map((acc) => {
      const month_twd: Record<string, number> = {};
      for (const [m, val] of acc.month_twd) month_twd[m] = val.value;
      const month_native: Record<string, number> = {};
      for (const [m, val] of acc.month_native) month_native[m] = val.value;
      const sharePercent =
        yearTotalVal > 0 ? (acc.total_twd.value / yearTotalVal) * 100 : 0;
      return {
        instrument_id: acc.instrument_id,
        label: acc.label,
        currency: acc.currency,
        total_twd: acc.total_twd.value,
        total_native: acc.total_native.value,
        cash_twd: acc.cash_twd.value,
        drip_twd: acc.drip_twd.value,
        payout_count: acc.payout_count,
        share_percent: sharePercent,
        month_twd,
        month_native,
      };
    })
    .sort((a, b) => {
      if (b.total_twd !== a.total_twd) return b.total_twd - a.total_twd;
      return a.label.localeCompare(b.label, "zh-Hant");
    });

  const monthTotalsOut: Record<string, number> = {};
  for (const [m, val] of monthTotalsTwd) monthTotalsOut[m] = val.value;

  const totalsByCurrencyOut: Record<string, Record<string, number>> = {};
  for (const [ccy, mMap] of totalsByCurrency) {
    const rec: Record<string, number> = {};
    for (const [m, val] of mMap) rec[m] = val.value;
    totalsByCurrencyOut[ccy] = rec;
  }

  const annualByCurrencyOut: Record<string, number> = {};
  for (const [ccy, val] of annualByCurrency) {
    annualByCurrencyOut[ccy] = val.value;
  }

  return {
    year,
    total_twd: yearTotalVal,
    cash_twd: cashTwd.value,
    drip_twd: dripTwd.value,
    payout_count: payoutCount,
    cash_count: cashCount,
    drip_count: dripCount,
    month_totals_twd: monthTotalsOut,
    totals_by_currency: totalsByCurrencyOut,
    annual_totals_by_currency: annualByCurrencyOut,
    instruments,
    items,
  };
}

export async function getDividendYearStats(
  db: D1Database,
  userId: string,
  year: number,
  ratesOverride?: ExchangeRatesMap,
): Promise<DividendYearStats> {
  const { start, end } = yearDateRange(year);
  const [rates, divRes, dripRes] = await Promise.all([
    ratesOverride ? Promise.resolve(ratesOverride) : loadExchangeRates(db),
    db
      .prepare(
        `SELECT t.id, t.date, t.amount, t.currency, t.exchange_rate,
                t.description, t.kind, t.is_deleted, t.position_id,
                p.instrument_id,
                i.symbol AS instrument_symbol,
                i.name AS instrument_name,
                i.currency AS instrument_currency
         FROM transactions t
         LEFT JOIN positions p ON p.user_id = t.user_id AND p.id = t.position_id
         LEFT JOIN instruments i ON i.user_id = t.user_id AND i.id = p.instrument_id
         WHERE t.user_id = ?
           AND t.is_deleted = 0
           AND t.kind = 'dividend'
           AND t.date >= ?
           AND t.date < ?`,
      )
      .bind(userId, start, end)
      .all<DividendTxRow>(),
    db
      .prepare(
        `SELECT id
         FROM transactions
         WHERE user_id = ?
           AND is_deleted = 0
           AND kind = 'buy'
           AND id LIKE 'drip-%'
           AND date >= ?
           AND date < ?`,
      )
      .bind(userId, start, end)
      .all<{ id: string }>(),
  ]);

  const dripBuyIds = new Set((dripRes.results || []).map((r) => r.id));
  return aggregateDividendYearStats(
    year,
    divRes.results || [],
    dripBuyIds,
    rates,
  );
}
