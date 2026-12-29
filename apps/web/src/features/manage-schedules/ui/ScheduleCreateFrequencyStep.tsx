import { useId } from "react";
import type { ScheduleFrequency } from "@/entities/schedule";
import AppSelect from "@/shared/ui/AppSelect";
import { fieldLabel } from "./schedulePanelStyles";
import { WEEKDAY_LABEL } from "./schedulerLabels";

export function ScheduleCreateFrequencyStep({
  frequency,
  interval,
  intervalYears,
  intervalMonths,
  intervalWeeks,
  intervalDays,
  dayOfMonth,
  weekday,
  monthOfYear,
  onFrequencyChange,
  onIntervalChange,
  onIntervalYearsChange,
  onIntervalMonthsChange,
  onIntervalWeeksChange,
  onIntervalDaysChange,
  onDayOfMonthChange,
  onWeekdayChange,
  onMonthOfYearChange,
}: {
  frequency: ScheduleFrequency;
  interval: string;
  intervalYears: string;
  intervalMonths: string;
  intervalWeeks: string;
  intervalDays: string;
  dayOfMonth: string;
  weekday: string;
  monthOfYear: string;
  onFrequencyChange: (v: ScheduleFrequency) => void;
  onIntervalChange: (v: string) => void;
  onIntervalYearsChange: (v: string) => void;
  onIntervalMonthsChange: (v: string) => void;
  onIntervalWeeksChange: (v: string) => void;
  onIntervalDaysChange: (v: string) => void;
  onDayOfMonthChange: (v: string) => void;
  onWeekdayChange: (v: string) => void;
  onMonthOfYearChange: (v: string) => void;
}) {
  const baseId = useId();
  return (
    <>
      <div style={fieldLabel}>
        <span id={`${baseId}-freq`}>週期</span>
        <AppSelect
          value={frequency}
          onChange={(v) => onFrequencyChange(v as ScheduleFrequency)}
          aria-labelledby={`${baseId}-freq`}
          options={[
            { value: "daily", label: "每日" },
            { value: "weekly", label: "每週" },
            { value: "monthly", label: "每月" },
            { value: "yearly", label: "每年" },
            { value: "custom", label: "自訂年月日" },
          ]}
        />
      </div>
      {frequency !== "custom" &&
        (frequency === "daily" ||
          frequency === "weekly" ||
          frequency === "monthly") && (
          <label style={fieldLabel}>
            {frequency === "daily"
              ? "每隔幾天"
              : frequency === "weekly"
                ? "每隔幾週"
                : "每隔幾月"}
            <input
              type="number"
              className="ark-input"
              min="1"
              value={interval}
              onChange={(e) => onIntervalChange(e.target.value)}
              required
            />
          </label>
        )}
      {frequency === "custom" && (
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          {(
            [
              ["年", intervalYears, onIntervalYearsChange],
              ["月", intervalMonths, onIntervalMonthsChange],
              ["週", intervalWeeks, onIntervalWeeksChange],
              ["日", intervalDays, onIntervalDaysChange],
            ] as const
          ).map(([label, val, setVal]) => (
            <label key={label} style={{ ...fieldLabel, flex: 1, minWidth: 64 }}>
              {label}
              <input
                type="number"
                className="ark-input"
                min="0"
                value={val}
                onChange={(e) => setVal(e.target.value)}
              />
            </label>
          ))}
        </div>
      )}
      {frequency === "monthly" && (
        <label style={fieldLabel}>
          每月執行日（29–31 遇短月改月底）
          <input
            type="number"
            className="ark-input"
            min="1"
            max="31"
            value={dayOfMonth}
            onChange={(e) => onDayOfMonthChange(e.target.value)}
            required
          />
        </label>
      )}
      {frequency === "weekly" && (
        <div style={fieldLabel}>
          <span id={`${baseId}-weekday`}>星期</span>
          <AppSelect
            value={weekday}
            onChange={onWeekdayChange}
            aria-labelledby={`${baseId}-weekday`}
            options={WEEKDAY_LABEL.map((label, i) => ({
              value: String(i),
              label: `週${label}`,
            }))}
          />
        </div>
      )}
      {frequency === "yearly" && (
        <div className="settings-form-row">
          <div style={fieldLabel}>
            <span id={`${baseId}-month`}>月份</span>
            <AppSelect
              value={monthOfYear}
              onChange={onMonthOfYearChange}
              aria-labelledby={`${baseId}-month`}
              options={Array.from({ length: 12 }, (_, i) => ({
                value: String(i + 1),
                label: `${i + 1}月`,
              }))}
            />
          </div>
          <div style={fieldLabel}>
            <span id={`${baseId}-day`}>日期</span>
            <AppSelect
              value={dayOfMonth}
              onChange={onDayOfMonthChange}
              aria-labelledby={`${baseId}-day`}
              options={Array.from({ length: 31 }, (_, i) => ({
                value: String(i + 1),
                label: `${i + 1}日`,
              }))}
            />
          </div>
        </div>
      )}
    </>
  );
}
