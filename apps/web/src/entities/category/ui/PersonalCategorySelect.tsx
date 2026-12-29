import type { CSSProperties } from "react";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useShallow } from "zustand/shallow";
import { buildPersonalCategorySelectGroups } from "@/entities/category/lib/buildPersonalCategorySelectGroups";
import { usePersonalReadsEnabled } from "@/shared/lib/personalReadsGate";
import { useMergedCategoryCatalog } from "@/shared/lib/usePersonalCatalogQuery";
import { useFinanceStore } from "@/shared/model/finance/store";
import AppSelect from "@/shared/ui/AppSelect";

export type PersonalCategorySelectMode = "filter" | "payment";

export type PersonalCategorySelectProps = {
  mode: PersonalCategorySelectMode;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  name?: string;
  id?: string;
  className?: string;
  style?: CSSProperties;
  "aria-label"?: string;
  portalled?: boolean;
  /**
   * When set, only these category ids appear (plus current `value` if non-empty).
   * Used by transaction list filter to limit options to categories in the current list.
   */
  allowedCategoryIds?: ReadonlySet<string> | readonly string[];
  extraTopOptions?: { value: string; label: string }[];
};

/**
 * Personal category select with encapsulated options from finance store.
 * Selection remains controlled via value/onChange.
 */
export default function PersonalCategorySelect({
  mode,
  value,
  onChange,
  placeholder,
  disabled,
  required,
  name,
  id,
  className,
  style,
  "aria-label": ariaLabel,
  portalled,
  allowedCategoryIds,
  extraTopOptions,
}: PersonalCategorySelectProps) {
  const { t, i18n } = useTranslation("common");
  const { categories: storeCategories, groups: storeGroups } = useFinanceStore(
    useShallow((s) => ({
      categories: s.categories || [],
      groups: s.groups || [],
    })),
  );
  const catalogEnabled = usePersonalReadsEnabled();
  const {
    value: { categories, groups },
  } = useMergedCategoryCatalog(storeGroups, storeCategories, catalogEnabled);

  const scopedCategories = useMemo(() => {
    if (allowedCategoryIds == null) return categories;
    const allow = new Set(
      allowedCategoryIds instanceof Set
        ? allowedCategoryIds
        : allowedCategoryIds,
    );
    if (value) allow.add(value);
    if (allow.size === 0) return [];
    return categories.filter((c) => allow.has(c.id));
  }, [categories, allowedCategoryIds, value]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: re-compute labels on live locale switch
  const categoryGroups = useMemo(
    () => buildPersonalCategorySelectGroups(scopedCategories, groups),
    [scopedCategories, groups, i18n.language],
  );

  const topOptions = useMemo(() => {
    const base =
      mode === "filter" ? [{ value: "", label: t("categories.all") }] : [];
    const merged = extraTopOptions?.length
      ? [...base, ...extraTopOptions]
      : base;
    return merged.length > 0 ? merged : undefined;
  }, [mode, extraTopOptions, t]);

  return (
    <AppSelect
      value={value}
      onChange={onChange}
      options={topOptions}
      groups={categoryGroups}
      placeholder={
        placeholder ??
        (mode === "filter"
          ? t("categories.all")
          : t("categories.pickPlaceholder"))
      }
      disabled={disabled}
      required={required}
      name={name}
      id={id}
      className={className}
      style={style}
      aria-label={ariaLabel}
      portalled={portalled}
    />
  );
}
