import { useMemo, useState } from "react";
import { queryKeys } from "@/shared/api/queryKeys";
import { formatMoney } from "@/shared/lib/formatMoney";
import {
  clampMonthToYear,
  defaultCalendarMonth,
} from "@/shared/lib/monthCalendar";
import { usePersonalReadsEnabled } from "@/shared/lib/personalReadsGate";
import { usePersonalGetQuery } from "@/shared/lib/usePersonalGetQuery";
import MonthCalendarGrid from "@/shared/ui/MonthCalendarGrid";

export type SpendCalendarRow = {
  id: string;
  date: string;
  amount: number;
  currency: string;
  category_id: string | null;
  category_name: string | null;
  dest_funding_id: string | null;
  description: string | null;
  updated_at: number;
};

type CalendarMonthResponse = {
  month: string;
  items: SpendCalendarRow[];
};

function calendarItemsFromApi(data: CalendarMonthResponse): SpendCalendarRow[] {
  return data.items || [];
}

export function groupSpendCalendarRowsByDate(
  items: SpendCalendarRow[],
): Map<string, SpendCalendarRow[]> {
  const map = new Map<string, SpendCalendarRow[]>();
  for (const row of items) {
    const list = map.get(row.date);
    if (list) list.push(row);
    else map.set(row.date, [row]);
  }
  return map;
}

export type SpendCalendarGridProps = {
  reportYear: number;
};

const BANNER: React.CSSProperties = {
  margin: "0 0 0.5rem",
  fontSize: "0.8rem",
};

export default function SpendCalendarGrid({
  reportYear,
}: SpendCalendarGridProps) {
  const [calendarMonth, setCalendarMonth] = useState(() =>
    defaultCalendarMonth(reportYear),
  );
  const [prevReportYear, setPrevReportYear] = useState(reportYear);
  if (reportYear !== prevReportYear) {
    setPrevReportYear(reportYear);
    setCalendarMonth(clampMonthToYear(calendarMonth, reportYear));
  }

  const readsReady = usePersonalReadsEnabled();
  const {
    value: items,
    loading: calendarLoading,
    error,
  } = usePersonalGetQuery(
    queryKeys.personal.stats.calendar(calendarMonth),
    `stats/calendar?month=${calendarMonth}`,
    calendarItemsFromApi,
    "無法載入日曆",
    [],
    readsReady,
  );
  const loading = !readsReady || calendarLoading;

  const byDate = useMemo(() => groupSpendCalendarRowsByDate(items), [items]);

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        minHeight: 0,
        flex: 1,
      }}
    >
      {error ? (
        <p
          role="alert"
          aria-live="assertive"
          style={{ ...BANNER, color: "var(--ft-danger)" }}
        >
          {error}
        </p>
      ) : null}
      {loading ? (
        <p
          role="status"
          aria-live="polite"
          style={{ ...BANNER, color: "var(--ft-text-faint)" }}
        >
          載入日曆…
        </p>
      ) : null}
      <MonthCalendarGrid
        yearMonth={calendarMonth}
        onYearMonthChange={setCalendarMonth}
        caption="含轉帳；不含投資買賣與系統科目 · 僅瀏覽"
        renderDayContent={(date, view) => {
          const txs = byDate.get(date) || [];
          const trunc = !view.revealFullText;
          return (
            <>
              {txs.map((t) => {
                const isTransfer = t.dest_funding_id != null;
                const catName = (t.category_name || "").trim() || "未知科目";
                const label = isTransfer ? "轉帳" : catName;
                const desc = (t.description || "").trim();
                return (
                  <div
                    key={t.id}
                    style={{
                      fontSize: "0.65rem",
                      lineHeight: 1.25,
                      borderBottom: "1px solid var(--ft-hover-wash)",
                      paddingBottom: 2,
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        gap: 4,
                        alignItems: trunc ? "center" : "flex-start",
                      }}
                    >
                      <span
                        className="month-cal-trunc"
                        style={{
                          color: isTransfer
                            ? "var(--ft-accent-text)"
                            : "var(--ft-text-dim)",
                          minWidth: 0,
                          flex: 1,
                        }}
                      >
                        {label}
                      </span>
                      <span
                        style={{
                          flexShrink: 0,
                          fontWeight: 700,
                          color: isTransfer
                            ? "var(--ft-text-secondary)"
                            : t.amount > 0
                              ? "var(--ft-success)"
                              : "var(--ft-danger-rose)",
                        }}
                      >
                        {isTransfer
                          ? formatMoney(Math.abs(t.amount), t.currency)
                          : formatMoney(t.amount, t.currency, {
                              signed: true,
                            })}
                      </span>
                    </div>
                    {desc ? (
                      <div
                        className="month-cal-trunc"
                        style={{
                          color: "var(--ft-text-muted)",
                        }}
                      >
                        {desc}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </>
          );
        }}
      />
    </div>
  );
}
