import { i18n } from "@/shared/i18n";
import type { CategoryItem } from "@/shared/model/finance/types";

/** Select／列表用：`科目 (類型)`，例 `月薪 (收入)`；群組由下拉分組標題呈現 */
export function formatCategoryLabel(
  cat: Pick<CategoryItem, "name" | "type">,
): string {
  const typeName =
    cat.type === "income"
      ? i18n.t("categories.income", { ns: "common", defaultValue: "收入" })
      : i18n.t("categories.expense", { ns: "common", defaultValue: "支出" });
  return `${cat.name} (${typeName})`;
}
