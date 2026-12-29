import type { ScheduleFrequency } from "@/entities/schedule";
import { i18n } from "@/shared/i18n";

export function formatScheduleMeta(schedule: {
  frequency: ScheduleFrequency;
  dayOfMonth?: number | null;
  weekday?: number | null;
  monthOfYear?: number | null;
  interval: number;
  intervalYears?: number;
  intervalMonths?: number;
  intervalWeeks?: number;
  intervalDays?: number;
}): string {
  const t = (key: string, opts?: Record<string, unknown>) =>
    i18n.t(key, { ns: "schedules", ...opts });
  const {
    frequency,
    dayOfMonth,
    weekday,
    monthOfYear,
    interval,
    intervalYears = 0,
    intervalMonths = 0,
    intervalWeeks = 0,
    intervalDays = 0,
  } = schedule;
  switch (frequency) {
    case "daily":
      return interval > 1
        ? t("meta.everyNDays", { count: interval })
        : t("frequencies.daily");
    case "weekly": {
      const w =
        weekday != null && weekday >= 0 && weekday <= 6
          ? t(`weekdays.${weekday}`)
          : "?";
      return interval > 1
        ? t("meta.everyNWeeks", { count: interval, weekday: w })
        : t("meta.weeklyOn", { weekday: w });
    }
    case "monthly":
      return interval > 1
        ? t("meta.everyNMonths", { count: interval, day: dayOfMonth ?? "?" })
        : t("meta.monthlyOn", { day: dayOfMonth ?? "?" });
    case "yearly":
      return t("meta.yearlyOn", {
        month: monthOfYear ?? "?",
        day: dayOfMonth ?? "?",
      });
    case "custom": {
      const parts: string[] = [];
      if (intervalYears > 0)
        parts.push(t("meta.unitYear", { count: intervalYears }));
      if (intervalMonths > 0)
        parts.push(t("meta.unitMonth", { count: intervalMonths }));
      if (intervalWeeks > 0)
        parts.push(t("meta.unitWeek", { count: intervalWeeks }));
      if (intervalDays > 0)
        parts.push(t("meta.unitDay", { count: intervalDays }));
      if (parts.length === 0 && interval > 0)
        parts.push(t("meta.unitDay", { count: interval }));
      return parts.length
        ? t("meta.everyCustom", { parts: parts.join(" ") })
        : t("frequencies.custom");
    }
    default:
      return t(`frequencies.${frequency}`, { defaultValue: frequency });
  }
}
