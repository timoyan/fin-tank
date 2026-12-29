import type { ScheduleFrequency } from "@/entities/schedule";
import { FREQ_LABEL, WEEKDAY_LABEL } from "./schedulerLabels";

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
      return interval > 1 ? `每 ${interval} 天` : "每日";
    case "weekly": {
      const w =
        weekday != null && weekday >= 0 && weekday <= 6
          ? WEEKDAY_LABEL[weekday]
          : "?";
      return interval > 1 ? `每 ${interval} 週・週${w}` : `每週${w}`;
    }
    case "monthly":
      return interval > 1
        ? `每 ${interval} 月・${dayOfMonth ?? "?"} 號`
        : `每月 ${dayOfMonth ?? "?"} 號`;
    case "yearly":
      return `每年 ${monthOfYear ?? "?"} 月 ${dayOfMonth ?? "?"} 日`;
    case "custom": {
      const parts: string[] = [];
      if (intervalYears > 0) parts.push(`${intervalYears} 年`);
      if (intervalMonths > 0) parts.push(`${intervalMonths} 月`);
      if (intervalWeeks > 0) parts.push(`${intervalWeeks} 週`);
      if (intervalDays > 0) parts.push(`${intervalDays} 天`);
      if (parts.length === 0 && interval > 0) parts.push(`${interval} 天`);
      return parts.length ? `每 ${parts.join(" ")}` : "自訂";
    }
    default:
      return FREQ_LABEL[frequency] || frequency;
  }
}
