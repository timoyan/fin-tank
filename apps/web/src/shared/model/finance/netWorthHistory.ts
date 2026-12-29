/**
 * Pure domain helpers for Net Worth History (142-net-worth-history).
 */
import currency from "currency.js";

export type NetWorthSnapshotSource = "auto" | "manual";
export type NetWorthRange = "6m" | "12m" | "all";

export interface NetWorthSnapshotInput {
  tanks_twd: number;
  portfolio_twd: number;
  shared_books_twd: number;
  loans_twd: number;
}

export interface NetWorthSnapshotRecord extends NetWorthSnapshotInput {
  year_month: string;
  total_twd: number;
  net_after_loans_twd: number;
  source: NetWorthSnapshotSource;
  captured_at: number;
}

export interface GrowthDelta {
  amount: number;
  percent: number | null;
}

export interface NetWorthPeriodSummary {
  latest: NetWorthSnapshotRecord | null;
  previous: NetWorthSnapshotRecord | null;
  start: NetWorthSnapshotRecord | null;
  latestValue: number | null;
  momDelta: GrowthDelta | null;
  periodDelta: GrowthDelta | null;
}

export interface AllocationShares {
  year_month: string;
  tanks: number;
  portfolio: number;
  sharedBooks: number;
  loans: number;
  positiveTotal: number;
  tanksPct: number;
  portfolioPct: number;
  sharedBooksPct: number;
}

export interface TimelinePoint {
  index: number;
  snapshot: NetWorthSnapshotRecord;
  monthIndex: number;
  value: number;
  x: number;
  y: number;
}

export interface TimelineCoords {
  points: TimelinePoint[];
  polyline: string;
  areaPath: string;
  zeroY: number;
  minVal: number;
  maxVal: number;
  yTicks: Array<{ value: number; y: number }>;
  hasNegative: boolean;
}

export function yearMonthToIndex(yearMonth: string): number {
  const [yStr, mStr] = yearMonth.split("-");
  const y = Number.parseInt(yStr ?? "", 10);
  const m = Number.parseInt(mStr ?? "", 10);
  if (!Number.isFinite(y) || !Number.isFinite(m)) return 0;
  return y * 12 + (m - 1);
}

export function shiftYearMonth(yearMonth: string, deltaMonths: number): string {
  const total = yearMonthToIndex(yearMonth) + deltaMonths;
  const y = Math.floor(total / 12);
  const m = (total % 12) + 1;
  return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}`;
}

export function sortSnapshotsAsc(
  snapshots: ReadonlyArray<NetWorthSnapshotRecord>,
): NetWorthSnapshotRecord[] {
  return [...snapshots].sort((a, b) =>
    a.year_month.localeCompare(b.year_month),
  );
}

export function filterSnapshotsByRange(
  snapshots: ReadonlyArray<NetWorthSnapshotRecord>,
  range: NetWorthRange,
  currentMonth?: string,
): NetWorthSnapshotRecord[] {
  const sorted = sortSnapshotsAsc(snapshots);
  if (range === "all" || sorted.length === 0) return sorted;
  const anchor = currentMonth ?? sorted[sorted.length - 1].year_month;
  const offset = range === "6m" ? -5 : -11;
  const cutoff = shiftYearMonth(anchor, offset);
  return sorted.filter((s) => s.year_month >= cutoff);
}

export function getSnapshotMetricValue(
  snapshot: NetWorthSnapshotRecord,
  deductLoans: boolean,
): number {
  return deductLoans ? snapshot.net_after_loans_twd : snapshot.total_twd;
}

export function hasAnyLoans(
  snapshots: ReadonlyArray<NetWorthSnapshotRecord>,
): boolean {
  return snapshots.some((s) => s.loans_twd > 0);
}

export function computeGrowthDelta(from: number, to: number): GrowthDelta {
  const amount = currency(to).subtract(from).value;
  if (from === 0) {
    return { amount, percent: null };
  }
  const percent = (amount / Math.abs(from)) * 100;
  return {
    amount,
    percent: Number.isFinite(percent) ? Math.round(percent * 100) / 100 : null,
  };
}

export function computePeriodSummary(
  snapshots: ReadonlyArray<NetWorthSnapshotRecord>,
  deductLoans: boolean,
): NetWorthPeriodSummary {
  const sorted = sortSnapshotsAsc(snapshots);
  if (sorted.length === 0) {
    return {
      latest: null,
      previous: null,
      start: null,
      latestValue: null,
      momDelta: null,
      periodDelta: null,
    };
  }
  const latest = sorted[sorted.length - 1];
  const latestValue = getSnapshotMetricValue(latest, deductLoans);
  if (sorted.length === 1) {
    return {
      latest,
      previous: null,
      start: latest,
      latestValue,
      momDelta: null,
      periodDelta: null,
    };
  }
  const previous = sorted[sorted.length - 2];
  const start = sorted[0];
  return {
    latest,
    previous,
    start,
    latestValue,
    momDelta: computeGrowthDelta(
      getSnapshotMetricValue(previous, deductLoans),
      latestValue,
    ),
    periodDelta: computeGrowthDelta(
      getSnapshotMetricValue(start, deductLoans),
      latestValue,
    ),
  };
}

export function computeAllocationShares(
  snapshot: NetWorthSnapshotRecord,
): AllocationShares {
  const tanks = Math.max(0, snapshot.tanks_twd);
  const portfolio = Math.max(0, snapshot.portfolio_twd);
  const sharedBooks = Math.max(0, snapshot.shared_books_twd);
  const loans = Math.max(0, snapshot.loans_twd);
  const positiveTotal = currency(tanks).add(portfolio).add(sharedBooks).value;

  if (positiveTotal <= 0) {
    return {
      year_month: snapshot.year_month,
      tanks,
      portfolio,
      sharedBooks,
      loans,
      positiveTotal: 0,
      tanksPct: 0,
      portfolioPct: 0,
      sharedBooksPct: 0,
    };
  }

  return {
    year_month: snapshot.year_month,
    tanks,
    portfolio,
    sharedBooks,
    loans,
    positiveTotal,
    tanksPct: Math.round((tanks / positiveTotal) * 1000) / 10,
    portfolioPct: Math.round((portfolio / positiveTotal) * 1000) / 10,
    sharedBooksPct: Math.round((sharedBooks / positiveTotal) * 1000) / 10,
  };
}

export interface TimelineChartDimensions {
  width: number;
  height: number;
  padLeft: number;
  padRight: number;
  padTop: number;
  padBottom: number;
}

export function computeTimelineCoords(
  snapshots: ReadonlyArray<NetWorthSnapshotRecord>,
  deductLoans: boolean,
  dims: TimelineChartDimensions,
): TimelineCoords {
  const sorted = sortSnapshotsAsc(snapshots);
  const plotW = dims.width - dims.padLeft - dims.padRight;
  const plotH = dims.height - dims.padTop - dims.padBottom;

  if (sorted.length === 0) {
    const zeroY = dims.padTop + plotH / 2;
    return {
      points: [],
      polyline: "",
      areaPath: "",
      zeroY,
      minVal: 0,
      maxVal: 0,
      yTicks: [],
      hasNegative: false,
    };
  }

  const values = sorted.map((s) => getSnapshotMetricValue(s, deductLoans));
  const rawMin = Math.min(...values);
  const rawMax = Math.max(...values);
  const hasNegative = rawMin < 0;

  let minVal = hasNegative ? rawMin : Math.min(0, rawMin);
  let maxVal = Math.max(0, rawMax);

  if (maxVal === minVal) {
    const pad = Math.max(1000, Math.abs(maxVal) * 0.1);
    minVal = hasNegative ? minVal - pad : 0;
    maxVal = maxVal + pad;
  } else {
    const span = maxVal - minVal;
    const pad = span * 0.1;
    if (hasNegative) minVal -= pad;
    maxVal += pad;
  }

  const span = Math.max(1, maxVal - minVal);
  const yOf = (val: number) => dims.padTop + ((maxVal - val) / span) * plotH;

  const monthIndices = sorted.map((s) => yearMonthToIndex(s.year_month));
  const minMonth = monthIndices[0];
  const maxMonth = monthIndices[monthIndices.length - 1];
  const monthSpan = maxMonth - minMonth;

  const points: TimelinePoint[] = sorted.map((snapshot, index) => {
    const monthIndex = monthIndices[index];
    const value = values[index];
    const x =
      sorted.length === 1 || monthSpan === 0
        ? dims.padLeft + plotW / 2
        : dims.padLeft + ((monthIndex - minMonth) / monthSpan) * plotW;
    const y = yOf(value);
    return { index, snapshot, monthIndex, value, x, y };
  });

  const zeroY = yOf(0);
  const polyline = points
    .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(" ");

  const areaPath =
    points.length > 1
      ? [
          `M ${points[0].x.toFixed(1)} ${zeroY.toFixed(1)}`,
          ...points.map((p) => `L ${p.x.toFixed(1)} ${p.y.toFixed(1)}`),
          `L ${points[points.length - 1].x.toFixed(1)} ${zeroY.toFixed(1)}`,
          "Z",
        ].join(" ")
      : "";

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => {
    const value = minVal + span * t;
    return { value, y: yOf(value) };
  });

  return {
    points,
    polyline,
    areaPath,
    zeroY,
    minVal,
    maxVal,
    yTicks,
    hasNegative,
  };
}
