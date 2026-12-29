import type { GroupConfig } from "../report.types";

/**
 * 分群列各月合計（signed）：優先 summary formula，否則 Σ 非 summary 子項。
 * 驗收對齊舊 `*合計`，不以子列畫面 abs 加總為準。
 */
export function groupMonthTotal(
  group: GroupConfig,
  monthData: Record<string, number>,
): number {
  const summary = group.subGroups.find((s) => s.isSummary && s.formula);
  if (summary?.formula) {
    return summary.formula(monthData);
  }
  return group.subGroups
    .filter((s) => !s.isSummary)
    .reduce((sum, s) => sum + (monthData[s.id] || 0), 0);
}

/** 該月全表合計：Σ 各分群 `groupMonthTotal`（signed，含 hideHeader 群組） */
export function reportMonthGrandTotal(
  groups: GroupConfig[],
  monthData: Record<string, number>,
): number {
  return groups.reduce(
    (sum, group) => sum + groupMonthTotal(group, monthData),
    0,
  );
}

/** 可見且可展開的分群名稱（hideHeader 除外） */
export function expandableGroupNames(groups: GroupConfig[]): string[] {
  return groups.filter((g) => !g.hideHeader).map((g) => g.groupName);
}
