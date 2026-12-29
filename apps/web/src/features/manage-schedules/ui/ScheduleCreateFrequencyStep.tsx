import { useId } from "react";
import { useTranslation } from "react-i18next";
import type { ScheduleFrequency } from "@/entities/schedule";
import AppSelect from "@/shared/ui/AppSelect";
import { fieldLabel } from "./schedulePanelStyles";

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
  const { t } = useTranslation("schedules");
  const baseId = useId();
  return (
    <>
      <div style={fieldLabel}>
        <span id={`${baseId}-freq`}>{t("form.frequencyLabel")}</span>
        <AppSelect
          value={frequency}
          onChange={(v) => onFrequencyChange(v as ScheduleFrequency)}
          aria-labelledby={`${baseId}-freq`}
          options={[
            { value: "daily", label: t("frequencies.daily") },
            { value: "weekly", label: t("frequencies.weekly") },
            { value: "monthly", label: t("frequencies.monthly") },
            { value: "yearly", label: t("frequencies.yearly") },
            { value: "custom", label: t("frequencies.custom") },
          ]}
        />
      </div>
      {frequency !== "custom" &&
        (frequency === "daily" ||
          frequency === "weekly" ||
          frequency === "monthly") && (
          <label style={fieldLabel}>
            {frequency === "daily"
              ? t("form.intervalDays")
              : frequency === "weekly"
                ? t("form.intervalWeeks")
                : t("form.intervalMonths")}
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
              [t("form.unitYears"), intervalYears, onIntervalYearsChange],
              [t("form.unitMonths"), intervalMonths, onIntervalMonthsChange],
              [t("form.unitWeeks"), intervalWeeks, onIntervalWeeksChange],
              [t("form.unitDays"), intervalDays, onIntervalDaysChange],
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
          {t("form.dayOfMonthLabel")}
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
          <span id={`${baseId}-weekday`}>{t("form.weekdayLabel")}</span>
          <AppSelect
            value={weekday}
            onChange={onWeekdayChange}
            aria-labelledby={`${baseId}-weekday`}
            options={[0, 1, 2, 3, 4, 5, 6].map((i) => ({
              value: String(i),
              label: t(`weekdays.${i}`),
            }))}
          />
        </div>
      )}
      {frequency === "yearly" && (
        <div className="settings-form-row">
          <div style={fieldLabel}>
            <span id={`${baseId}-month`}>{t("form.monthLabel")}</span>
            <AppSelect
              value={monthOfYear}
              onChange={onMonthOfYearChange}
              aria-labelledby={`${baseId}-month`}
              options={Array.from({ length: 12 }, (_, i) => ({
                value: String(i + 1),
                label: t("meta.monthOption", { month: i + 1 }),
              }))}
            />
          </div>
          <div style={fieldLabel}>
            <span id={`${baseId}-day`}>{t("form.dayLabel")}</span>
            <AppSelect
              value={dayOfMonth}
              onChange={onDayOfMonthChange}
              aria-labelledby={`${baseId}-day`}
              options={Array.from({ length: 31 }, (_, i) => ({
                value: String(i + 1),
                label: t("meta.dayOption", { day: i + 1 }),
              }))}
            />
          </div>
        </div>
      )}
    </>
  );
}
