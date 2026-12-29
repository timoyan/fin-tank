/** Category entity — budget / PnL category types. */

export {
  INIT_CATEGORY_NAME,
  isExcludedFromMonthStatsCategory,
  isExcludedFromMonthStatsGroup,
  monthStatsExcludedCategoryIds,
  SYSTEM_CATEGORY_GROUP_NAME,
} from "@/shared/model/finance/categoryStats";
export type { CategoryGroup, CategoryItem } from "@/shared/model/finance/types";
export {
  buildPersonalCategorySelectGroups,
  type PersonalCategorySelectGroup,
} from "./lib/buildPersonalCategorySelectGroups";
export { formatCategoryLabel } from "./lib/formatCategoryLabel";
export {
  default as PersonalCategorySelect,
  type PersonalCategorySelectMode,
  type PersonalCategorySelectProps,
} from "./ui/PersonalCategorySelect";
