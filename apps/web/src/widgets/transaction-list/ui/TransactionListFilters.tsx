import { useId } from "react";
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
          起始日期
          <FilterDateField
            id={fromId}
            value={filterFrom}
            onChange={onFromChange}
            aria-label="篩選起始日期"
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
          結束日期
          <FilterDateField
            id={toId}
            value={filterTo}
            onChange={onToChange}
            aria-label="篩選結束日期"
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
          <span>科目</span>
          <PersonalCategorySelect
            mode="filter"
            value={filterCategoryId}
            onChange={onCategoryChange}
            allowedCategoryIds={listedCategoryIds}
            placeholder="全部科目"
            aria-label="篩選科目"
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
            清除篩選
          </button>
        )}
      </div>
    </div>
  );
}
