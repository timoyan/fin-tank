/** Read-only loans and net worth history aggregators for chat reads. */
import currency from "currency.js";
import { listNetWorthSnapshots } from "#fn/mcp/netWorthHistory";
import {
  currentTaipeiMonth,
  loadExchangeRates,
  todayTaipeiYmd,
  toTwd,
} from "#fn/mcp/projections";
import {
  type DomainLoanRatePeriod,
  listLoansWithRates,
} from "#fn/personalDomain";
import { clamp, roundMoney } from "./shared";

const MAX_LOANS = 20;
const MIN_NET_WORTH_LIMIT = 1;
const MAX_NET_WORTH_LIMIT = 24;
const DEFAULT_NET_WORTH_LIMIT = 12;

export const LOAN_STATUS_ERROR = "status 須為 open、paid_off 或 all";
export const NET_WORTH_LIMIT_ERROR = "limit 須為 1 到 24 的整數";

/**
 * Resolve active loan annual rate as of `todayYmd`:
 * latest `effective_from <= todayYmd` (fallback earliest future period, else `null`).
 */
export function resolveActiveLoanRatePct(
  periods: ReadonlyArray<DomainLoanRatePeriod>,
  todayYmd: string,
): number | null {
  const active = periods
    .filter((p) => p.is_deleted !== 1 && Number.isFinite(p.annual_rate_pct))
    .sort((a, b) => a.effective_from.localeCompare(b.effective_from));
  if (active.length === 0) return null;

  let latestPast: DomainLoanRatePeriod | null = null;
  for (const p of active) {
    if (p.effective_from <= todayYmd) {
      latestPast = p;
    } else {
      break;
    }
  }
  return (latestPast ?? active[0]).annual_rate_pct;
}

export type LoanStatusFilter = "open" | "paid_off" | "all";

export function parseLoanStatusFilter(raw: unknown): LoanStatusFilter | null {
  if (raw === undefined || raw === null) return "open";
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return "open";
  if (trimmed === "open" || trimmed === "paid_off" || trimmed === "all") {
    return trimmed;
  }
  return null;
}

export interface LoanDigestItem {
  name: string;
  kind: string;
  status: string;
  currency: string;
  balance_native: number;
  balance_twd: number;
  original_principal: number;
  annual_rate_pct: number | null;
  payment_amount: number;
  payment_day: number;
  start_date: string;
  end_date: string;
  grace_end_date: string | null;
}

export interface LoansDigest {
  filter: LoanStatusFilter;
  open_total_balance_twd: number;
  open_count: number;
  count: number;
  truncated: boolean;
  loans: LoanDigestItem[];
}

export async function readLoans(
  db: D1Database,
  userId: string,
  filter: LoanStatusFilter = "open",
  nowMs: number = Date.now(),
): Promise<LoansDigest> {
  const [rates, payload] = await Promise.all([
    loadExchangeRates(db),
    listLoansWithRates(db, userId),
  ]);
  const todayYmd = todayTaipeiYmd(nowMs);

  const periodsByLoan = new Map<string, DomainLoanRatePeriod[]>();
  for (const period of payload.loanRatePeriods) {
    if (period.is_deleted === 1) continue;
    const list = periodsByLoan.get(period.loan_id);
    if (list) list.push(period);
    else periodsByLoan.set(period.loan_id, [period]);
  }

  let openTotalTwd = currency(0);
  let openCount = 0;
  const activeLoans = payload.loans.filter((l) => l.is_deleted !== 1);

  for (const loan of activeLoans) {
    if (loan.status === "open") {
      openCount += 1;
      const bal = Math.max(0, Number(loan.balance) || 0);
      if (bal > 0) {
        openTotalTwd = openTotalTwd.add(
          toTwd(bal, loan.currency || "TWD", rates),
        );
      }
    }
  }

  const matched = activeLoans.filter((loan) =>
    filter === "all" ? true : loan.status === filter,
  );

  return {
    filter,
    open_total_balance_twd: openTotalTwd.value,
    open_count: openCount,
    count: matched.length,
    truncated: matched.length > MAX_LOANS,
    loans: matched.slice(0, MAX_LOANS).map((loan) => {
      const ccy = loan.currency || "TWD";
      const balanceNative = Math.max(0, Number(loan.balance) || 0);
      const balanceTwd = roundMoney(toTwd(balanceNative, ccy, rates));
      return {
        name: loan.name,
        kind: loan.kind,
        status: loan.status,
        currency: ccy,
        balance_native: balanceNative,
        balance_twd: balanceTwd,
        original_principal: Number(loan.original_principal) || 0,
        annual_rate_pct: resolveActiveLoanRatePct(
          periodsByLoan.get(loan.id) ?? [],
          todayYmd,
        ),
        payment_amount: Number(loan.payment_amount) || 0,
        payment_day: loan.payment_day,
        start_date: loan.start_date,
        end_date: loan.end_date,
        grace_end_date: loan.grace_end_date,
      };
    }),
  };
}

export function parseNetWorthLimit(raw: unknown): number | null {
  if (raw === undefined || raw === null || raw === "") {
    return DEFAULT_NET_WORTH_LIMIT;
  }
  const n = typeof raw === "number" ? raw : Number(raw);
  if (
    !Number.isInteger(n) ||
    n < MIN_NET_WORTH_LIMIT ||
    n > MAX_NET_WORTH_LIMIT
  ) {
    return null;
  }
  return n;
}

export interface NetWorthHistoryDigest {
  read_only: true;
  current_month: string;
  total_snapshot_count: number;
  returned_count: number;
  has_loans: boolean;
  snapshots: Array<{
    year_month: string;
    tanks_twd: number;
    portfolio_twd: number;
    shared_books_twd: number;
    loans_twd: number;
    total_twd: number;
    net_after_loans_twd: number;
    source: "auto" | "manual";
  }>;
}

export async function readNetWorthHistory(
  db: D1Database,
  userId: string,
  limit: number = DEFAULT_NET_WORTH_LIMIT,
  nowMs: number = Date.now(),
): Promise<NetWorthHistoryDigest> {
  const all = await listNetWorthSnapshots(db, userId);
  const sliced = all.slice(-clamp(Math.trunc(limit), 1, MAX_NET_WORTH_LIMIT));
  const hasLoans = sliced.some((s) => s.loans_twd > 0);
  return {
    read_only: true,
    current_month: currentTaipeiMonth(nowMs),
    total_snapshot_count: all.length,
    returned_count: sliced.length,
    has_loans: hasLoans,
    snapshots: sliced.map((s) => ({
      year_month: s.year_month,
      tanks_twd: s.tanks_twd,
      portfolio_twd: s.portfolio_twd,
      shared_books_twd: s.shared_books_twd,
      loans_twd: s.loans_twd,
      total_twd: s.total_twd,
      net_after_loans_twd: s.net_after_loans_twd,
      source: s.source,
    })),
  };
}
