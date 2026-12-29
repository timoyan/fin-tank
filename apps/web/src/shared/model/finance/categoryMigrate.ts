import { SYSTEM_CATEGORY_GROUP_NAME } from "@/shared/model/finance/categoryStats";
import type { CategoryGroup, CategoryItem } from "@/shared/model/finance/types";

export type MoveCategoryRejectReason =
  | "same_group"
  | "duplicate_name"
  | "system_group"
  | "source_missing"
  | "target_missing"
  | "no_target";

export type MoveCategoryResult =
  | { ok: true; item: CategoryItem }
  | { ok: false; reason: MoveCategoryRejectReason };

function activeGroups(groups: CategoryGroup[]): CategoryGroup[] {
  return groups.filter((g) => g.is_deleted !== 1);
}

function activeCategories(categories: CategoryItem[]): CategoryItem[] {
  return categories.filter((c) => c.is_deleted !== 1);
}

export function isSystemCategoryGroup(
  group: Pick<CategoryGroup, "name"> | undefined | null,
): boolean {
  return (group?.name ?? "").trim() === SYSTEM_CATEGORY_GROUP_NAME;
}

/** 合法遷移目標：未刪除、非目前群組、非「系統」 */
export function listLegalMigrateTargets(
  groups: CategoryGroup[],
  sourceGroupId: string,
): CategoryGroup[] {
  return activeGroups(groups).filter(
    (g) => g.id !== sourceGroupId && !isSystemCategoryGroup(g),
  );
}

/**
 * 驗證並產生遷移後的科目（只改 group_id／updated_at）。
 * `now` 可注入以利測試。
 */
export function planMoveCategoryItem(
  categories: CategoryItem[],
  groups: CategoryGroup[],
  categoryId: string,
  targetGroupId: string,
  now: number = Date.now(),
): MoveCategoryResult {
  const item = activeCategories(categories).find((c) => c.id === categoryId);
  if (!item) return { ok: false, reason: "source_missing" };

  const sourceGroup = activeGroups(groups).find((g) => g.id === item.group_id);
  if (isSystemCategoryGroup(sourceGroup)) {
    return { ok: false, reason: "system_group" };
  }

  const legal = listLegalMigrateTargets(groups, item.group_id);
  if (legal.length === 0) return { ok: false, reason: "no_target" };

  if (targetGroupId === item.group_id)
    return { ok: false, reason: "same_group" };

  const targetGroup = activeGroups(groups).find((g) => g.id === targetGroupId);
  if (!targetGroup) return { ok: false, reason: "target_missing" };
  if (isSystemCategoryGroup(targetGroup)) {
    return { ok: false, reason: "system_group" };
  }
  if (!legal.some((g) => g.id === targetGroupId)) {
    return { ok: false, reason: "system_group" };
  }

  const trimmedName = item.name.trim();
  const duplicate = activeCategories(categories).some(
    (c) =>
      c.id !== item.id &&
      c.group_id === targetGroupId &&
      c.name.trim() === trimmedName,
  );
  if (duplicate) return { ok: false, reason: "duplicate_name" };

  return {
    ok: true,
    item: {
      ...item,
      group_id: targetGroupId,
      updated_at: now,
    },
  };
}

export function moveCategoryRejectMessage(
  reason: MoveCategoryRejectReason,
): string {
  switch (reason) {
    case "same_group":
      return "目標分類與目前相同，無需遷移。";
    case "duplicate_name":
      return "目標分類已有同名科目，請先改名後再遷移。";
    case "system_group":
      return "不可將科目遷入或遷出「系統」分類。";
    case "source_missing":
      return "找不到要遷移的科目。";
    case "target_missing":
      return "找不到目標分類。";
    case "no_target":
      return "目前沒有可遷移的目標分類。";
    default:
      return "無法完成遷移。";
  }
}
