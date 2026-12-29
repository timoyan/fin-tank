// 定義大分組與其對應的計算規則或子科目
export interface SubGroup {
  id: string;
  name: string;
  isSummary?: boolean;
  formula?: (monthData: Record<string, number>) => number;
  items?: string[];
}

export interface GroupConfig {
  groupName: string;
  hideHeader?: boolean;
  subGroups: SubGroup[];
}

export type VoluntaryPensionSource = "transaction" | "retirement_plan" | "none";

export interface DualSavingsContext {
  mortgagePrincipalCategoryIds: ReadonlySet<string>;
  voluntaryPensionCategoryIds: ReadonlySet<string>;
  fallbackMonthlyVoluntaryPensionTwd: number;
  investNetTwdByMonth: Readonly<Record<string, number>>;
}

export interface DualSavingsBreakdown {
  liquiditySavingsTwd: number;
  cashRetentionTwd: number;
  investNetTwd: number;
  mortgagePrincipalTwd: number;
  voluntaryPensionTwd: number;
  voluntaryPensionSource: VoluntaryPensionSource;
  broadSavingsTwd: number;
  liquidityIncomeTwd: number;
  broadIncomeTwd: number;
}

/** 產出指定年份的 12 個月 key（例如 2026 → `2026.01` … `2026.12`） */
export function buildMonthsForYear(year: number): string[] {
  return Array.from({ length: 12 }, (_, i) => {
    const m = String(i + 1).padStart(2, "0");
    return `${year}.${m}`;
  });
}

/**
 * 月度統計預設年份：有交易時取「有交易的最近一年」，否則取當年。
 */
export function resolveDefaultReportYear(
  transactions: { date: string; is_deleted?: number }[],
): number {
  const currentYear = new Date().getFullYear();
  let maxYear: number | null = null;
  for (const t of transactions) {
    if (t.is_deleted === 1) continue;
    const y = Number.parseInt(t.date.slice(0, 4), 10);
    if (!Number.isFinite(y)) continue;
    if (maxYear === null || y > maxYear) maxYear = y;
  }
  return maxYear ?? currentYear;
}
