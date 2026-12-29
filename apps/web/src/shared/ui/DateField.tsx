import { useState } from "react";
import { createPortal } from "react-dom";
import {
  buildPickerDayGrid,
  getLocalTodayYmd,
  isYmdDisabled,
  MONTH_LABELS,
  parseYmdParts,
  WEEKDAY_LABELS,
} from "./datePickerUtils";
import { useDatePickerPopover } from "./useDatePickerPopover";
import { useDesktopDatePicker } from "./useDesktopDatePicker";

type PickerView = "day" | "month" | "year";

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

export interface DateFieldProps {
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

/** Shared date input: native on touch devices, custom React popover on desktop (`pointer: fine`). */
export function DateField({
  value,
  onChange,
  required,
  id,
  disabled,
  min,
  max,
  placeholder,
  "aria-label": ariaLabel,
}: DateFieldProps) {
  const useCustom = useDesktopDatePicker();
  const { open, setOpen, anchorRef, popoverRef, pos } = useDatePickerPopover();
  const todayYmd = getLocalTodayYmd();
  const initialParts = parseYmdParts(value) ?? parseYmdParts(todayYmd);

  const [view, setView] = useState<PickerView>("day");
  const [viewYear, setViewYear] = useState(
    () => initialParts?.year ?? new Date().getFullYear(),
  );
  const [viewMonth, setViewMonth] = useState(
    () => initialParts?.month ?? new Date().getMonth() + 1,
  );

  if (!useCustom) {
    return (
      <span className="date-field">
        <input
          type="date"
          className="ark-input"
          /* 固定精簡顯示格式，避免中文長日期把欄位撐歪／裁切錯位 */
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
      const target = parseYmdParts(value) ?? parseYmdParts(getLocalTodayYmd());
      if (target) {
        setViewYear(target.year);
        setViewMonth(target.month);
      }
      setView("day");
      setOpen(true);
    } else {
      setOpen(false);
    }
  };

  const shiftMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth - 1 + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth() + 1);
  };

  const startYear = Math.floor(viewYear / 12) * 12;
  const dayGrid = buildPickerDayGrid(viewYear, viewMonth);
  const todayDisabled = isYmdDisabled(todayYmd, min, max);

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
          pattern="\d{4}-\d{2}-\d{2}"
          className="ark-input ft-dp-input"
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          required={required}
          disabled={disabled}
          aria-label={ariaLabel}
          placeholder={placeholder ?? "YYYY-MM-DD"}
          autoComplete="off"
        />
        <button
          type="button"
          className="ft-dp-trigger"
          aria-label="開啟日曆"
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
              {view === "day" ? (
                <>
                  <div className="ft-dp-header">
                    <button
                      type="button"
                      className="ft-dp-nav-btn"
                      aria-label="上個月"
                      onClick={() => shiftMonth(-1)}
                    >
                      ‹
                    </button>
                    <button
                      type="button"
                      className="ft-dp-view-trigger"
                      onClick={() => setView("month")}
                    >
                      {viewYear}年{viewMonth}月
                    </button>
                    <button
                      type="button"
                      className="ft-dp-nav-btn"
                      aria-label="下個月"
                      onClick={() => shiftMonth(1)}
                    >
                      ›
                    </button>
                  </div>
                  <table className="ft-dp-table">
                    <thead>
                      <tr>
                        {WEEKDAY_LABELS.map((label) => (
                          <th key={label} className="ft-dp-th">
                            {label}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {dayGrid.map((week) => (
                        <tr key={week[0].ymd}>
                          {week.map((cell) => {
                            const cellDisabled = isYmdDisabled(
                              cell.ymd,
                              min,
                              max,
                            );
                            return (
                              <td key={cell.ymd}>
                                <button
                                  type="button"
                                  className="ft-dp-cell-trigger"
                                  disabled={cellDisabled}
                                  data-selected={
                                    cell.ymd === value ? "" : undefined
                                  }
                                  data-today={
                                    cell.ymd === todayYmd ? "" : undefined
                                  }
                                  data-outside-range={
                                    cell.outside ? "" : undefined
                                  }
                                  data-disabled={cellDisabled ? "" : undefined}
                                  aria-label={cell.ymd}
                                  onClick={() => {
                                    onChange(cell.ymd);
                                    setOpen(false);
                                  }}
                                >
                                  {cell.day}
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
                      disabled={todayDisabled}
                      onClick={() => {
                        onChange(todayYmd);
                        setOpen(false);
                      }}
                    >
                      今天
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
                          {row.map((m) => (
                            <td key={m}>
                              <button
                                type="button"
                                className="ft-dp-cell-trigger"
                                data-selected={m === viewMonth ? "" : undefined}
                                aria-label={`${viewYear}年${m}月`}
                                onClick={() => {
                                  setViewMonth(m);
                                  setView("day");
                                }}
                              >
                                {MONTH_LABELS[m - 1]}
                              </button>
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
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
