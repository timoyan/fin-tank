import type {
  CategoryGroup,
  CategoryItem,
  SystemState,
} from "@/shared/model/finance/types";

/** 「系統」群組（如科目「初始化」）不計入月度收支統計；仍可影響水箱水位 */
export const SYSTEM_CATEGORY_GROUP_NAME = "系統";

/** 開帳／水位初始化科目名（即使群組資料未同步也排除統計） */
export const INIT_CATEGORY_NAME = "初始化";

export function isExcludedFromMonthStatsGroup(groupName: string): boolean {
  return groupName.trim() === SYSTEM_CATEGORY_GROUP_NAME;
}

/** 依群組名稱或科目名判斷是否排除月度統計 */
export function isExcludedFromMonthStatsCategory(
  category: Pick<CategoryItem, "group_id" | "name">,
  groups: CategoryGroup[] | undefined,
): boolean {
  if (category.name.trim() === INIT_CATEGORY_NAME) return true;
  const group = (groups || []).find(
    (g) => g.id === category.group_id && g.is_deleted !== 1,
  );
  return isExcludedFromMonthStatsGroup(group?.name || "");
}

/** 建立排除月度統計的 category id 集合 */
export function monthStatsExcludedCategoryIds(
  state: Pick<SystemState, "categories" | "groups">,
): Set<string> {
  const out = new Set<string>();
  for (const c of state.categories || []) {
    if (c.is_deleted === 1) continue;
    if (isExcludedFromMonthStatsCategory(c, state.groups)) out.add(c.id);
  }
  return out;
}
