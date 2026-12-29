import type { CSSProperties, ReactNode } from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import {
  buildMonthGrid,
  formatCalendarMonthLabel,
  shiftCalendarMonth,
} from "@/shared/lib/monthCalendar";
import { cx, glassPanel } from "@/shared/ui/panda";

const glassPanelLight = glassPanel({ tone: "light" });
const WEEKDAY_KEYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

/** 蓋過月度統計 dialog（z-index 2001），避免被 overflow:hidden 裁切 */
const CELL_FLOAT_Z = 2100;

const monthNavBtnStyle: CSSProperties = {
  padding: "4px 10px",
  background: "var(--ft-accent-soft)",
  border: "1px solid var(--ft-accent-soft)",
  color: "var(--ft-accent-text)",
  borderRadius: "6px",
  cursor: "pointer",
  fontSize: "1rem",
  fontWeight: 600,
  lineHeight: 1,
  minWidth: "32px",
  minHeight: "32px",
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
};

/** 格內容視圖：resting 可截斷；float 顯示全文 */
export type MonthDayContentView = {
  revealFullText: boolean;
};

export type MonthCalendarGridProps = {
  yearMonth: string;
  onYearMonthChange: (next: string) => void;
  caption?: ReactNode;
  /** 僅本月日期會呼叫；float 時 `revealFullText: true` */
  renderDayContent: (date: string, view: MonthDayContentView) => ReactNode;
  /** 格最小高度（預設與 cellMaxHeight 相同用途：未 hover 時一律等高） */
  cellMinHeight?: number;
  /** 未 hover 時固定格高（預設 160）；有／無內容的本月格與佔位格同高 */
  cellMaxHeight?: number;
  /** 依容器高度均分週列（仍受 cellMinHeight 下限；忽略 cellMaxHeight 上限） */
  fillAvailableHeight?: boolean;
};

type GridCell = ReturnType<typeof buildMonthGrid>[number];

type FloatAnchor = { left: number; top: number; width: number };

type ActiveFloat = { date: string; anchor: FloatAnchor };

function dayPanelChrome(
  inMonth: boolean,
  opts: { floated: boolean; expand: boolean; cellHeight: number },
): CSSProperties {
  const { floated, expand, cellHeight } = opts;
  return {
    height: expand ? "auto" : cellHeight,
    minHeight: cellHeight,
    maxHeight: expand ? "none" : cellHeight,
    padding: "4px 6px",
    borderRadius: 8,
    border: inMonth
      ? floated
        ? "1px solid var(--ft-accent-soft)"
        : "1px solid var(--ft-border-subtle)"
      : "1px solid var(--ft-border-subtle)",
    background: inMonth
      ? floated
        ? "var(--ft-glass-bg)"
        : "var(--ft-glass-bg)"
      : "var(--ft-glass-bg)",
    opacity: inMonth ? 1 : 0.5,
    display: "flex",
    flexDirection: "column",
    gap: 2,
    overflow: expand ? "visible" : "hidden",
    boxSizing: "border-box",
    width: "100%",
    boxShadow: floated
      ? "0 16px 40px var(--ft-overlay-scrim), 0 0 0 1px var(--ft-accent-soft)"
      : undefined,
    transform: floated ? "translateY(-2px)" : undefined,
  };
}

function MonthDayCell({
  cell,
  cellHeight,
  floatAnchor,
  onFloat,
  onUnfloat,
  renderDayContent,
}: {
  cell: GridCell;
  cellHeight: number;
  /** Non-null when this cell is the exclusive floated day. */
  floatAnchor: FloatAnchor | null;
  onFloat: (anchor: FloatAnchor) => void;
  onUnfloat: () => void;
  renderDayContent: (date: string, view: MonthDayContentView) => ReactNode;
}) {
  const slotRef = useRef<HTMLDivElement>(null);
  const floated = floatAnchor != null;

  if (!cell.inMonth || !cell.date) {
    return (
      <div style={{ height: cellHeight, minHeight: cellHeight }}>
        <div
          className={glassPanelLight}
          style={dayPanelChrome(false, {
            floated: false,
            expand: false,
            cellHeight,
          })}
        >
          <div
            style={{
              fontSize: "0.7rem",
              fontWeight: 700,
              color: "var(--ft-text-faint)",
              flexShrink: 0,
            }}
          >
            {cell.day ?? ""}
          </div>
        </div>
      </div>
    );
  }

  const date = cell.date;

  const onEnter = () => {
    const slot = slotRef.current;
    if (!slot) return;
    const rect = slot.getBoundingClientRect();
    onFloat({
      left: rect.left,
      top: rect.top,
      width: rect.width,
    });
  };

  const dayLabel = (
    <div
      style={{
        fontSize: "0.7rem",
        fontWeight: 700,
        color: "var(--ft-text-secondary)",
        flexShrink: 0,
      }}
    >
      {cell.day ?? ""}
    </div>
  );

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: pointer hover float, not a focusable control
    <div
      ref={slotRef}
      data-month-cal-date={date}
      data-month-cal-floated={floated ? "true" : undefined}
      style={{
        position: "relative",
        height: cellHeight,
        minHeight: cellHeight,
      }}
      onMouseEnter={onEnter}
    >
      <div
        className={glassPanelLight}
        style={{
          ...dayPanelChrome(true, {
            floated: false,
            expand: false,
            cellHeight,
          }),
          visibility: floated ? "hidden" : "visible",
          pointerEvents: floated ? "none" : "auto",
        }}
      >
        {dayLabel}
        <div
          style={{
            flex: 1,
            minHeight: 0,
            overflowY: "auto",
            display: "flex",
            flexDirection: "column",
            gap: 3,
          }}
        >
          {renderDayContent(date, { revealFullText: false })}
        </div>
      </div>

      {floatAnchor
        ? createPortal(
            // biome-ignore lint/a11y/noStaticElementInteractions: hover dismiss layer mirrors the day cell
            <div
              className={cx(glassPanelLight, "month-cal-day-float")}
              data-month-cal-float={date}
              onMouseLeave={onUnfloat}
              style={{
                ...dayPanelChrome(true, {
                  floated: true,
                  expand: true,
                  cellHeight,
                }),
                position: "fixed",
                left: floatAnchor.left,
                top: floatAnchor.top,
                width: floatAnchor.width,
                zIndex: CELL_FLOAT_Z,
                pointerEvents: "auto",
              }}
            >
              {dayLabel}
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 3,
                  overflow: "visible",
                }}
              >
                {renderDayContent(date, { revealFullText: true })}
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}

/** 週一月格殼：月導覽＋表頭＋可捲格內容（領域無關） */
export default function MonthCalendarGrid({
  yearMonth,
  onYearMonthChange,
  caption,
  renderDayContent,
  cellMinHeight = 160,
  cellMaxHeight = 160,
  fillAvailableHeight = false,
}: MonthCalendarGridProps) {
  const { t } = useTranslation("common");
  const cells = useMemo(() => buildMonthGrid(yearMonth), [yearMonth]);
  const fixedCellHeight = Math.max(cellMinHeight, cellMaxHeight);
  const weekRowCount = useMemo(
    () => Math.ceil(cells.length / 7),
    [cells.length],
  );
  const gridRef = useRef<HTMLDivElement>(null);
  const [measuredCellHeight, setMeasuredCellHeight] = useState(fixedCellHeight);
  /** Exclusive hover — one float at a time (avoids lag leaving many cells "hovered"). */
  const [activeFloat, setActiveFloat] = useState<ActiveFloat | null>(null);

  useEffect(() => {
    if (!fillAvailableHeight) {
      setMeasuredCellHeight(fixedCellHeight);
      return;
    }

    const node = gridRef.current;
    if (!node) return;

    const measure = () => {
      const available = node.clientHeight;
      if (available <= 0 || weekRowCount <= 0) return;
      const rowGapTotal = 4 * (weekRowCount - 1);
      const perRow = Math.floor((available - rowGapTotal) / weekRowCount);
      setMeasuredCellHeight(Math.max(cellMinHeight, perRow));
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [fillAvailableHeight, fixedCellHeight, cellMinHeight, weekRowCount]);

  const cellHeight = fillAvailableHeight ? measuredCellHeight : fixedCellHeight;
  const liveFloat = activeFloat?.date.startsWith(`${yearMonth}-`)
    ? activeFloat
    : null;

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "0.75rem",
        height: "100%",
        minHeight: 0,
      }}
    >
      <fieldset
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: "8px",
          flexShrink: 0,
          border: 0,
          margin: 0,
          padding: 0,
          minWidth: 0,
        }}
        aria-label={t("calendar.navAria")}
      >
        <button
          type="button"
          className="action-btn"
          aria-label={t("calendar.prevMonth")}
          title={t("calendar.prevMonth")}
          onClick={() => onYearMonthChange(shiftCalendarMonth(yearMonth, -1))}
          style={monthNavBtnStyle}
        >
          ‹
        </button>
        <span
          style={{
            minWidth: "6.5rem",
            textAlign: "center",
            fontWeight: 600,
            fontSize: "0.95rem",
            color: "var(--ft-accent-text)",
          }}
        >
          {formatCalendarMonthLabel(yearMonth)}
        </span>
        <button
          type="button"
          className="action-btn"
          aria-label={t("calendar.nextMonth")}
          title={t("calendar.nextMonth")}
          onClick={() => onYearMonthChange(shiftCalendarMonth(yearMonth, 1))}
          style={monthNavBtnStyle}
        >
          ›
        </button>
      </fieldset>

      {caption ? (
        <div
          style={{
            margin: 0,
            fontSize: "0.72rem",
            color: "var(--ft-text-muted)",
          }}
        >
          {caption}
        </div>
      ) : null}

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(7, minmax(0, 1fr))",
          gap: "4px",
          flexShrink: 0,
        }}
      >
        {WEEKDAY_KEYS.map((key) => (
          <div
            key={key}
            style={{
              textAlign: "center",
              fontSize: "0.7rem",
              fontWeight: 600,
              color: "var(--ft-text-dim)",
              padding: "4px 0",
            }}
          >
            {t(`calendar.weekdays.${key}`)}
          </div>
        ))}
      </div>

      <div
        key={yearMonth}
        ref={gridRef}
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(7, minmax(0, 1fr))",
          gridAutoRows: `${cellHeight}px`,
          gap: "4px",
          flex: 1,
          minHeight: 0,
          overflow: fillAvailableHeight ? "hidden" : "auto",
          alignContent: "start",
        }}
      >
        {cells.map((cell, idx) => {
          const date = cell.date;
          const isActive = date != null && liveFloat?.date === date;
          return (
            <MonthDayCell
              key={date ?? `pad-${idx}`}
              cell={cell}
              cellHeight={cellHeight}
              floatAnchor={isActive ? liveFloat.anchor : null}
              onFloat={(anchor) => {
                if (!date) return;
                setActiveFloat({ date, anchor });
              }}
              onUnfloat={() => {
                if (!date) return;
                setActiveFloat((cur) => (cur?.date === date ? null : cur));
              }}
              renderDayContent={renderDayContent}
            />
          );
        })}
      </div>
    </div>
  );
}
