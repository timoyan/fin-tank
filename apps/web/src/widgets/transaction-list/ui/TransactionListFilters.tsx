import { useId } from "react";
import { useTranslation } from "react-i18next";
import { PersonalCategorySelect } from "@/entities/category";
import {
  btnBase,
  currentMonthFilterRange,
  FilterDateField,
} from "./transactionListHelpers";

export function TransactionListFilters({
  filterFrom,
  filterTo,
  filterCategoryId,
  listedCategoryIds,
  onFromChange,
  onToChange,
  onCategoryChange,
  onClear,
}: {
  filterFrom: string;
  filterTo: string;
  filterCategoryId: string;
  listedCategoryIds: ReadonlySet<string>;
  onFromChange: (v: string) => void;
  onToChange: (v: string) => void;
  onCategoryChange: (v: string) => void;
  onClear: () => void;
}) {
  const { t } = useTranslation("ledger");
  const fromId = useId();
  const toId = useId();
  const defaults = currentMonthFilterRange();
  const showClear =
    Boolean(filterCategoryId) ||
    filterFrom !== defaults.from ||
    filterTo !== defaults.to;

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "8px",
        width: "100%",
        minWidth: 0,
      }}
    >
      <div className="settings-date-row">
        <label
          htmlFor={fromId}
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "4px",
            fontSize: "0.7rem",
            color: "var(--ft-text-muted)",
            minWidth: 0,
            maxWidth: "100%",
          }}
        >
          {t("filters.from")}
          <FilterDateField
            id={fromId}
            value={filterFrom}
            onChange={onFromChange}
            aria-label={t("filters.fromAria")}
          />
        </label>
        <label
          htmlFor={toId}
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "4px",
            fontSize: "0.7rem",
            color: "var(--ft-text-muted)",
            minWidth: 0,
            maxWidth: "100%",
          }}
        >
          {t("filters.to")}
          <FilterDateField
            id={toId}
            value={filterTo}
            onChange={onToChange}
            aria-label={t("filters.toAria")}
          />
        </label>
      </div>
      <div
        style={{
          display: "flex",
          gap: "8px",
          flexWrap: "wrap",
          alignItems: "flex-end",
          width: "100%",
          minWidth: 0,
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "4px",
            fontSize: "0.7rem",
            color: "var(--ft-text-muted)",
            flex: "1 1 10rem",
            minWidth: 0,
          }}
        >
          <span>{t("filters.category")}</span>
          <PersonalCategorySelect
            mode="filter"
            value={filterCategoryId}
            onChange={onCategoryChange}
            allowedCategoryIds={listedCategoryIds}
            placeholder={t("filters.allCategories")}
            aria-label={t("filters.categoryAria")}
          />
        </div>
        {showClear && (
          <button
            type="button"
            className="action-btn"
            onClick={onClear}
            style={{
              ...btnBase,
              background: "var(--ft-border-subtle)",
              border: "1px solid var(--ft-text-faint)",
              color: "var(--ft-text-muted)",
            }}
          >
            {t("filters.clear")}
          </button>
        )}
      </div>
    </div>
  );
}
