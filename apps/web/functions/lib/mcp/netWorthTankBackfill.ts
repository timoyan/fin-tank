/**
 * One-time historical month-end tank balance backfill helper (pure).
 * Replays D1 `transactions` + `bank_bill_payments` forward into month-end
 * `tanks_twd` points without mutating existing `net_worth_snapshots`.
 * Companion tool for 142-net-worth-history.
 */
import currency from "currency.js";
import {
  affectsTankBalance,
  amountToTwd,
  type BalanceTx,
  classificationForFunding,
  tankTypeIdForKind,
  txNativeDelta,
} from "#fn/mcp/catalog";
import {
  isValidYearMonth,
  previousTaipeiMonth,
  roundMoney,
} from "#fn/mcp/netWorthHistory";
import { type ExchangeRatesMap, todayTaipeiYmd } from "#fn/mcp/projections";
import { applyBillDebitsToBalances } from "#fn/reconcileFundingBalances";

export interface BackfillFundingRow {
  id: string;
  kind: string;
  currency: string;
  balance?: number;
}

export interface BackfillTankTypeRow {
  id: string;
  classification: string;
}

export type BackfillTxRow = BalanceTx & { date: string };

export interface BackfillBillRow {
  amount: number;
  debit_funding_id: string;
  paid_at: number;
  bill_year_month: string;
  is_deleted?: number;
}

export interface BackfillMonthPoint {
  year_month: string;
  tanks_twd: number;
  portfolio_twd: 0;
  shared_books_twd: 0;
  loans_twd: 0;
  source: "manual";
  existing_source: "auto" | "manual" | null;
  will_insert: boolean;
}

export interface BackfillUserResult {
  points: BackfillMonthPoint[];
  stored_current_asset_tanks_twd: number;
  replayed_current_asset_tanks_twd: number;
  drift_twd: number;
}

export interface ComputeHistoricalTankSnapshotsOptions {
  funding: ReadonlyArray<BackfillFundingRow>;
  tankTypes: ReadonlyArray<BackfillTankTypeRow>;
  transactions: ReadonlyArray<BackfillTxRow>;
  bills: ReadonlyArray<BackfillBillRow>;
  rates: ExchangeRatesMap;
  existingMonths?: ReadonlyMap<string, "auto" | "manual">;
  fromMonth?: string;
  toMonth?: string;
  nowMs?: number;
}

export interface BackfillInsertRow {
  user_id: string;
  year_month: string;
  tanks_twd: number;
}

/** Normalize a transaction date string into `YYYY-MM`, or `null` if invalid. */
export function extractTxYearMonth(dateStr: string): string | null {
  const normalized = dateStr.trim().replace(/\./g, "-").slice(0, 7);
  return isValidYearMonth(normalized) ? normalized : null;
}

/**
 * Determine the effective `YYYY-MM` of a bank bill payment.
 * Uses `paid_at` in Asia/Taipei when positive/finite; otherwise falls back to `bill_year_month`.
 */
export function extractBillYearMonth(bill: BackfillBillRow): string | null {
  if (Number.isFinite(bill.paid_at) && bill.paid_at > 0) {
    const ym = todayTaipeiYmd(bill.paid_at).slice(0, 7);
    return isValidYearMonth(ym) ? ym : null;
  }
  const fallback = bill.bill_year_month.trim().replace(/\./g, "-").slice(0, 7);
  return isValidYearMonth(fallback) ? fallback : null;
}

/** Inclusive chronological list of `YYYY-MM` strings from `startYm` to `endYm`. */
export function enumerateYearMonths(startYm: string, endYm: string): string[] {
  if (!isValidYearMonth(startYm) || !isValidYearMonth(endYm)) {
    return [];
  }
  if (startYm > endYm) {
    return [];
  }
  const result: string[] = [];
  let year = Number.parseInt(startYm.slice(0, 4), 10);
  let month = Number.parseInt(startYm.slice(5, 7), 10);
  const endYear = Number.parseInt(endYm.slice(0, 4), 10);
  const endMonth = Number.parseInt(endYm.slice(5, 7), 10);

  while (year < endYear || (year === endYear && month <= endMonth)) {
    result.push(`${year}-${String(month).padStart(2, "0")}`);
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  return result;
}

function sumAssetBalancesTwd(
  assetFunding: ReadonlyArray<BackfillFundingRow>,
  getNativeBalance: (f: BackfillFundingRow) => number,
  rates: ExchangeRatesMap,
): number {
  let total = currency(0);
  for (const f of assetFunding) {
    const native = getNativeBalance(f);
    total = total.add(amountToTwd(native, f.currency || "TWD", rates));
  }
  return roundMoney(total.value);
}

/**
 * Replay transactions and bank bill payments forward to reconstruct month-end
 * `tanks_twd` snapshots for past completed months (up to `previousTaipeiMonth`).
 */
export function computeHistoricalTankSnapshots(
  opts: ComputeHistoricalTankSnapshotsOptions,
): BackfillUserResult {
  const nowMs = opts.nowMs ?? Date.now();
  const maxAllowedMonth = previousTaipeiMonth(nowMs);

  if (opts.fromMonth !== undefined && !isValidYearMonth(opts.fromMonth)) {
    throw new Error(
      `Invalid fromMonth: "${opts.fromMonth}" (expected YYYY-MM)`,
    );
  }
  if (opts.toMonth !== undefined) {
    if (!isValidYearMonth(opts.toMonth)) {
      throw new Error(`Invalid toMonth: "${opts.toMonth}" (expected YYYY-MM)`);
    }
    if (opts.toMonth > maxAllowedMonth) {
      throw new Error(
        `toMonth "${opts.toMonth}" exceeds max allowed past month "${maxAllowedMonth}" (cannot backfill current or future months)`,
      );
    }
  }

  const effectiveToMonth = opts.toMonth ?? maxAllowedMonth;
  if (opts.fromMonth !== undefined && opts.fromMonth > effectiveToMonth) {
    throw new Error(
      `fromMonth "${opts.fromMonth}" exceeds effective end month "${effectiveToMonth}"`,
    );
  }

  const typeMap = new Map<string, BackfillTankTypeRow>();
  for (const t of opts.tankTypes) {
    typeMap.set(t.id, t);
  }

  const assetFunding: BackfillFundingRow[] = [];
  for (const f of opts.funding) {
    const classification = classificationForFunding(
      f.kind,
      typeMap.get(tankTypeIdForKind(f.kind)),
    );
    if (classification === "asset") {
      assetFunding.push(f);
    }
  }

  const stored_current_asset_tanks_twd = sumAssetBalancesTwd(
    assetFunding,
    (f) => Number(f.balance) || 0,
    opts.rates,
  );

  const buckets = new Map<
    string,
    { txs: BackfillTxRow[]; bills: BackfillBillRow[] }
  >();
  let earliestPastMonth: string | null = null;

  const getOrCreateBucket = (ym: string) => {
    let bucket = buckets.get(ym);
    if (!bucket) {
      bucket = { txs: [], bills: [] };
      buckets.set(ym, bucket);
    }
    if (
      ym <= effectiveToMonth &&
      (earliestPastMonth === null || ym < earliestPastMonth)
    ) {
      earliestPastMonth = ym;
    }
    return bucket;
  };

  for (const tx of opts.transactions) {
    if (!affectsTankBalance(tx)) continue;
    const ym = extractTxYearMonth(tx.date);
    if (!ym) continue;
    getOrCreateBucket(ym).txs.push(tx);
  }

  for (const bill of opts.bills) {
    if (bill.is_deleted === 1 || !(bill.amount > 0)) continue;
    const ym = extractBillYearMonth(bill);
    if (!ym) continue;
    getOrCreateBucket(ym).bills.push(bill);
  }

  const balances = new Map<string, number>();
  const currencyById = new Map<string, string>();
  for (const f of opts.funding) {
    balances.set(f.id, 0);
    currencyById.set(f.id, f.currency || "TWD");
  }

  const applyBucket = (ym: string): void => {
    const bucket = buckets.get(ym);
    if (!bucket) return;

    for (const tx of bucket.txs) {
      if (balances.has(tx.source_funding_id)) {
        const tankCcy = currencyById.get(tx.source_funding_id) || "TWD";
        const nativeVal = txNativeDelta(tx, tankCcy, opts.rates);
        const prev = balances.get(tx.source_funding_id) || 0;
        if (tx.dest_funding_id != null) {
          balances.set(
            tx.source_funding_id,
            currency(prev).subtract(nativeVal).value,
          );
        } else {
          balances.set(
            tx.source_funding_id,
            currency(prev).add(nativeVal).value,
          );
        }
      }

      if (tx.dest_funding_id != null && balances.has(tx.dest_funding_id)) {
        const tankCcy = currencyById.get(tx.dest_funding_id) || "TWD";
        const nativeVal = txNativeDelta(tx, tankCcy, opts.rates);
        const prev = balances.get(tx.dest_funding_id) || 0;
        balances.set(tx.dest_funding_id, currency(prev).add(nativeVal).value);
      }
    }

    applyBillDebitsToBalances(balances, currencyById, bucket.bills, opts.rates);
  };

  const sortedBucketMonths = [...buckets.keys()].sort();
  const appliedMonths = new Set<string>();
  const points: BackfillMonthPoint[] = [];

  if (earliestPastMonth !== null) {
    const effectiveFromMonth = opts.fromMonth ?? earliestPastMonth;
    if (effectiveFromMonth <= effectiveToMonth) {
      for (const ym of sortedBucketMonths) {
        if (ym < effectiveFromMonth) {
          applyBucket(ym);
          appliedMonths.add(ym);
        }
      }

      for (const ym of enumerateYearMonths(
        effectiveFromMonth,
        effectiveToMonth,
      )) {
        applyBucket(ym);
        appliedMonths.add(ym);
        const tanks_twd = sumAssetBalancesTwd(
          assetFunding,
          (f) => balances.get(f.id) ?? 0,
          opts.rates,
        );
        const existing_source = opts.existingMonths?.get(ym) ?? null;
        points.push({
          year_month: ym,
          tanks_twd,
          portfolio_twd: 0,
          shared_books_twd: 0,
          loans_twd: 0,
          source: "manual",
          existing_source,
          will_insert: existing_source === null,
        });
      }
    }
  }

  for (const ym of sortedBucketMonths) {
    if (!appliedMonths.has(ym)) {
      applyBucket(ym);
      appliedMonths.add(ym);
    }
  }

  const replayed_current_asset_tanks_twd = sumAssetBalancesTwd(
    assetFunding,
    (f) => balances.get(f.id) ?? 0,
    opts.rates,
  );
  const drift_twd = roundMoney(
    currency(stored_current_asset_tanks_twd).subtract(
      replayed_current_asset_tanks_twd,
    ).value,
  );

  return {
    points,
    stored_current_asset_tanks_twd,
    replayed_current_asset_tanks_twd,
    drift_twd,
  };
}

/** Build `INSERT OR IGNORE` SQL statements for `net_worth_snapshots`. */
export function buildBackfillInsertSql(
  rows: ReadonlyArray<BackfillInsertRow>,
  capturedAtMs: number,
): string {
  if (!Number.isFinite(capturedAtMs)) {
    throw new Error(`Invalid capturedAtMs: ${String(capturedAtMs)}`);
  }
  if (rows.length === 0) {
    return "";
  }
  const capturedAt = Math.trunc(capturedAtMs);
  const lines: string[] = [];

  for (const row of rows) {
    if (!row.user_id || row.user_id.trim().length === 0) {
      throw new Error("Invalid user_id in backfill row (must be non-empty)");
    }
    if (!isValidYearMonth(row.year_month)) {
      throw new Error(
        `Invalid year_month in backfill row: "${row.year_month}"`,
      );
    }
    if (!Number.isFinite(row.tanks_twd)) {
      throw new Error(
        `Invalid tanks_twd in backfill row for "${row.year_month}": ${String(row.tanks_twd)}`,
      );
    }
    const escapedUserId = row.user_id.replace(/'/g, "''");
    const tanksValue = roundMoney(row.tanks_twd);
    lines.push(
      `INSERT OR IGNORE INTO net_worth_snapshots (user_id, year_month, tanks_twd, portfolio_twd, shared_books_twd, loans_twd, source, captured_at) VALUES ('${escapedUserId}', '${row.year_month}', ${tanksValue}, 0, 0, 0, 'manual', ${capturedAt});`,
    );
  }

  return lines.join("\n");
}
