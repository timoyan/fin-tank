import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { formatMoney } from "@/shared/lib/formatMoney";
import { defaultCalendarMonth } from "@/shared/lib/monthCalendar";
import type { ScheduleRule } from "@/shared/model/finance/types";
import MonthCalendarGrid from "@/shared/ui/MonthCalendarGrid";
import { groupScheduleOccurrencesByDate } from "../lib/scheduleMonthOccurrences";

export type ScheduleMonthCalendarProps = {
  schedules: ScheduleRule[];
  onSelectSchedule?: (id: string) => void;
};

export default function ScheduleMonthCalendar({
  schedules,
  onSelectSchedule,
}: ScheduleMonthCalendarProps) {
  const { t } = useTranslation("schedules");
  const [yearMonth, setYearMonth] = useState(() =>
    defaultCalendarMonth(new Date().getFullYear()),
  );

  const byDate = useMemo(
    () => groupScheduleOccurrencesByDate(schedules, yearMonth),
    [schedules, yearMonth],
  );

  return (
    <div
      style={{
        flex: 1,
        minHeight: 0,
        height: "100%",
        display: "flex",
        flexDirection: "column",
      }}
    >
      <MonthCalendarGrid
        yearMonth={yearMonth}
        onYearMonthChange={setYearMonth}
        caption={t("workspace.calendarCaption")}
        fillAvailableHeight
        cellMinHeight={72}
        cellMaxHeight={140}
        renderDayContent={(date, view) => {
          const items = byDate.get(date) || [];
          const trunc = !view.revealFullText;
          return (
            <>
              {items.map((item) => {
                const row = (
                  <div
                    style={{
                      fontSize: "0.65rem",
                      lineHeight: 1.25,
                      borderBottom: "1px solid var(--ft-hover-wash)",
                      paddingBottom: 2,
                      width: "100%",
                      textAlign: "left",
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
                          color: "var(--ft-text-dim)",
                          minWidth: 0,
                          flex: 1,
                        }}
                      >
                        {item.name}
                      </span>
                      <span
                        style={{
                          flexShrink: 0,
                          fontWeight: 700,
                          color:
                            item.amount > 0
                              ? "var(--ft-success)"
                              : item.amount < 0
                                ? "var(--ft-danger-rose)"
                                : "var(--ft-text-secondary)",
                        }}
                      >
                        {formatMoney(item.amount, item.currency, {
                          signed: true,
                        })}
                      </span>
                    </div>
                  </div>
                );
                if (!onSelectSchedule)
                  return <div key={item.ruleId}>{row}</div>;
                return (
                  <button
                    key={item.ruleId}
                    type="button"
                    onClick={() => onSelectSchedule(item.ruleId)}
                    style={{
                      display: "block",
                      width: "100%",
                      padding: 0,
                      margin: 0,
                      border: "none",
                      background: "transparent",
                      cursor: "pointer",
                      color: "inherit",
                    }}
                  >
                    {row}
                  </button>
                );
              })}
            </>
          );
        }}
      />
    </div>
  );
}
