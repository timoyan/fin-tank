import { useState } from "react";
import { createPortal } from "react-dom";
import {
  formatYm,
  getLocalCurrentYm,
  isYmDisabled,
  MONTH_LABELS,
  parseYmParts,
} from "./datePickerUtils";
import { useDatePickerPopover } from "./useDatePickerPopover";
import { useDesktopDatePicker } from "./useDesktopDatePicker";

type MonthPickerView = "month" | "year";

const CALENDAR_ICON = (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
  >
    <rect x="3" y="4" width="18" height="18" rx="2" />
    <path d="M16 2v4M8 2v4M3 10h18" />
  </svg>
);

export interface MonthFieldProps {
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  id?: string;
  disabled?: boolean;
  min?: string;
  max?: string;
  placeholder?: string;
  "aria-label"?: string;
}

/** Shared month input: native on touch devices, custom React popover on desktop (`pointer: fine`). */
export function MonthField({
  value,
  onChange,
  required,
  id,
  disabled,
  min,
  max,
  placeholder,
  "aria-label": ariaLabel,
}: MonthFieldProps) {
  const useCustom = useDesktopDatePicker();
  const { open, setOpen, anchorRef, popoverRef, pos } = useDatePickerPopover();
  const currentYm = getLocalCurrentYm();
  const initialParts = parseYmParts(value) ?? parseYmParts(currentYm);

  const [view, setView] = useState<MonthPickerView>("month");
  const [viewYear, setViewYear] = useState(
    () => initialParts?.year ?? new Date().getFullYear(),
  );

  if (!useCustom) {
    return (
      <span className="date-field">
        <input
          type="month"
          className="ark-input"
          /* 固定精簡顯示格式，避免中文長月份把欄位撐歪／裁切錯位 */
          lang="en-CA"
          id={id}
          value={value}
          min={min}
          max={max}
          onChange={(e) => onChange(e.target.value)}
          required={required}
          disabled={disabled}
          aria-label={ariaLabel}
        />
        <svg
          className="date-field-icon"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
        >
          <rect x="3" y="4" width="18" height="18" rx="2" />
          <path d="M16 2v4M8 2v4M3 10h18" />
        </svg>
      </span>
    );
  }

  const toggleOpen = () => {
    if (disabled) return;
    if (!open) {
      const target = parseYmParts(value) ?? parseYmParts(getLocalCurrentYm());
      if (target) {
        setViewYear(target.year);
      }
      setView("month");
      setOpen(true);
    } else {
      setOpen(false);
    }
  };

  const startYear = Math.floor(viewYear / 12) * 12;
  const currentMonthDisabled = isYmDisabled(currentYm, min, max);
  const monthRows: number[][] = [
    [1, 2, 3],
    [4, 5, 6],
    [7, 8, 9],
    [10, 11, 12],
  ];
  const yearRows: number[][] = [0, 3, 6, 9].map((offset) => [
    startYear + offset,
    startYear + offset + 1,
    startYear + offset + 2,
  ]);

  return (
    <div ref={anchorRef} className="ft-dp-root">
      <div className="ft-dp-control">
        <input
          type="text"
          inputMode="numeric"
          pattern="\d{4}-\d{2}"
          className="ark-input ft-dp-input"
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          required={required}
          disabled={disabled}
          aria-label={ariaLabel}
          placeholder={placeholder ?? "YYYY-MM"}
          autoComplete="off"
        />
        <button
          type="button"
          className="ft-dp-trigger"
          aria-label="開啟月份選擇器"
          aria-expanded={open}
          disabled={disabled}
          onClick={toggleOpen}
        >
          {CALENDAR_ICON}
        </button>
      </div>

      {open && typeof document !== "undefined"
        ? createPortal(
            <div
              ref={popoverRef}
              className="ft-dp-content"
              style={{ position: "fixed", top: pos.top, left: pos.left }}
            >
              {view === "month" ? (
                <>
                  <div className="ft-dp-header">
                    <button
                      type="button"
                      className="ft-dp-nav-btn"
                      aria-label="上一年"
                      onClick={() => setViewYear((y) => y - 1)}
                    >
                      ‹
                    </button>
                    <button
                      type="button"
                      className="ft-dp-view-trigger"
                      onClick={() => setView("year")}
                    >
                      {viewYear}年
                    </button>
                    <button
                      type="button"
                      className="ft-dp-nav-btn"
                      aria-label="下一年"
                      onClick={() => setViewYear((y) => y + 1)}
                    >
                      ›
                    </button>
                  </div>
                  <table className="ft-dp-table">
                    <tbody>
                      {monthRows.map((row) => (
                        <tr key={row[0]}>
                          {row.map((m) => {
                            const ym = formatYm(viewYear, m);
                            const cellDisabled = isYmDisabled(ym, min, max);
                            return (
                              <td key={ym}>
                                <button
                                  type="button"
                                  className="ft-dp-cell-trigger"
                                  disabled={cellDisabled}
                                  data-disabled={cellDisabled ? "" : undefined}
                                  data-selected={ym === value ? "" : undefined}
                                  data-today={ym === currentYm ? "" : undefined}
                                  aria-label={`${viewYear}年${m}月`}
                                  onClick={() => {
                                    onChange(ym);
                                    setOpen(false);
                                  }}
                                >
                                  {MONTH_LABELS[m - 1]}
                                </button>
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <div className="ft-dp-footer">
                    <button
                      type="button"
                      className="ft-dp-footer-btn"
                      disabled={currentMonthDisabled}
                      onClick={() => {
                        onChange(currentYm);
                        setOpen(false);
                      }}
                    >
                      本月
                    </button>
                    {!required && value ? (
                      <button
                        type="button"
                        className="ft-dp-footer-btn"
                        onClick={() => {
                          onChange("");
                          setOpen(false);
                        }}
                      >
                        清除
                      </button>
                    ) : null}
                  </div>
                </>
              ) : null}

              {view === "year" ? (
                <>
                  <div className="ft-dp-header">
                    <button
                      type="button"
                      className="ft-dp-nav-btn"
                      aria-label="上一個年代"
                      onClick={() => setViewYear((y) => y - 12)}
                    >
                      ‹
                    </button>
                    <span className="ft-dp-view-trigger">
                      {startYear} - {startYear + 11}
                    </span>
                    <button
                      type="button"
                      className="ft-dp-nav-btn"
                      aria-label="下一個年代"
                      onClick={() => setViewYear((y) => y + 12)}
                    >
                      ›
                    </button>
                  </div>
                  <table className="ft-dp-table">
                    <tbody>
                      {yearRows.map((row) => (
                        <tr key={row[0]}>
                          {row.map((y) => (
                            <td key={y}>
                              <button
                                type="button"
                                className="ft-dp-cell-trigger"
                                data-selected={y === viewYear ? "" : undefined}
                                aria-label={`${y}年`}
                                onClick={() => {
                                  setViewYear(y);
                                  setView("month");
                                }}
                              >
                                {y}
                              </button>
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </>
              ) : null}
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
