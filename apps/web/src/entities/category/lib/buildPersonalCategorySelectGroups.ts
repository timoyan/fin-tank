import { formatCategoryLabel } from "@/entities/category/lib/formatCategoryLabel";
import { i18n } from "@/shared/i18n";
import type { CategoryGroup, CategoryItem } from "@/shared/model/finance/types";

export type PersonalCategorySelectGroup = {
  label: string;
  options: { value: string; label: string }[];
};

/**
 * Project personal categories/groups into AppSelect groups.
 * Skips deleted rows; orphans land under「未分類」; empty groups omitted.
 */
export function buildPersonalCategorySelectGroups(
  categories: CategoryItem[],
  groups: CategoryGroup[],
): PersonalCategorySelectGroup[] {
  const activeCategoryItems = categories.filter((c) => c.is_deleted !== 1);
  const activeGroups = groups.filter((g) => g.is_deleted !== 1);
  const byGroupId = new Map<string, CategoryItem[]>();
  const ungrouped: CategoryItem[] = [];
  const known = new Set(activeGroups.map((g) => g.id));

  for (const c of activeCategoryItems) {
    if (known.has(c.group_id)) {
      const list = byGroupId.get(c.group_id) || [];
      list.push(c);
      byGroupId.set(c.group_id, list);
    } else {
      ungrouped.push(c);
    }
  }

  const out: PersonalCategorySelectGroup[] = [];
  for (const g of activeGroups) {
    const items = byGroupId.get(g.id);
    if (!items?.length) continue;
    out.push({
      label: g.name,
      options: items.map((c) => ({
        value: c.id,
        label: formatCategoryLabel(c),
      })),
    });
  }
  if (ungrouped.length) {
    out.push({
      label: i18n.t("categories.uncategorized", {
        ns: "common",
        defaultValue: "未分類",
      }),
      options: ungrouped.map((c) => ({
        value: c.id,
        label: formatCategoryLabel(c),
      })),
    });
  }
  return out;
}
