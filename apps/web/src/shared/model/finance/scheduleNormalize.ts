import {
  coerceToLocalYmd,
  getBrowserTimeZone,
  todayLocalYmd,
} from "@/shared/model/finance/scheduleTime";
import type {
  ScheduleFrequency,
  ScheduleKind,
  ScheduleLegacyStatus,
  ScheduleRule,
  ScheduleRuleModel,
} from "@/shared/model/finance/types";

function asKind(raw: unknown): ScheduleKind {
  if (raw === "transfer" || raw === "invest_buy" || raw === "cash") return raw;
  return "cash";
}

function asFrequency(raw: unknown): ScheduleFrequency {
  if (
    raw === "daily" ||
    raw === "weekly" ||
    raw === "monthly" ||
    raw === "yearly" ||
    raw === "custom"
  ) {
    return raw;
  }
  return "monthly";
}

function asRuleModel(raw: unknown): ScheduleRuleModel {
  if (raw === "v2") return "v2";
  return "legacy";
}

function asLegacyStatus(raw: unknown): ScheduleLegacyStatus | null {
  if (raw === "pending" || raw === "rebuilt" || raw === "dismissed") return raw;
  return null;
}

function nonNegInt(raw: unknown, fallback: number): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return Math.floor(n);
}

/** 正規化排程（localStorage / D1 snake_case / UTC ISO → 本地日） */
export function normalizeSchedule(raw: unknown): ScheduleRule {
  const s = (raw || {}) as Record<string, unknown>;
  const timezone =
    typeof s.timezone === "string" && s.timezone
      ? s.timezone
      : getBrowserTimeZone();

  const dayOfMonth =
    s.dayOfMonth != null
      ? Number(s.dayOfMonth)
      : s.day_of_month != null
        ? Number(s.day_of_month)
        : null;
  const weekday =
    s.weekday != null
      ? Number(s.weekday)
      : s.day_of_week != null
        ? Number(s.day_of_week)
        : null;
  const monthOfYear =
    s.monthOfYear != null
      ? Number(s.monthOfYear)
      : s.month_of_year != null
        ? Number(s.month_of_year)
        : null;

  const startRaw =
    typeof s.startDate === "string"
      ? s.startDate
      : typeof s.start_date === "string"
        ? s.start_date
        : todayLocalYmd();
  const endRaw =
    s.endDate === null || s.end_date === null
      ? null
      : typeof s.endDate === "string"
        ? s.endDate
        : typeof s.end_date === "string"
          ? s.end_date
          : null;

  const startDate = coerceToLocalYmd(startRaw, timezone) || todayLocalYmd();
  const endDate = coerceToLocalYmd(endRaw, timezone);

  const intervalRaw = s.interval != null ? Number(s.interval) : 1;
  const interval =
    Number.isFinite(intervalRaw) && intervalRaw > 0 ? intervalRaw : 1;

  const intervalYears = nonNegInt(s.intervalYears ?? s.interval_years, 0);
  const intervalMonths = nonNegInt(s.intervalMonths ?? s.interval_months, 0);
  const intervalWeeks = nonNegInt(s.intervalWeeks ?? s.interval_weeks, 0);
  let intervalDays = nonNegInt(s.intervalDays ?? s.interval_days, 0);

  // 舊版 custom 只存 interval（天）
  if (
    asFrequency(s.frequency) === "custom" &&
    intervalYears === 0 &&
    intervalMonths === 0 &&
    intervalWeeks === 0 &&
    intervalDays === 0
  ) {
    intervalDays = interval;
  }

  const rule_model = asRuleModel(s.rule_model);
  const pausedRaw = s.is_paused ?? s.isPaused;
  const is_paused =
    pausedRaw === true || pausedRaw === 1 || pausedRaw === "1" ? 1 : 0;
  let legacy_status = asLegacyStatus(s.legacy_status ?? s.legacyStatus);
  if (rule_model === "legacy" && legacy_status == null) {
    legacy_status = "pending";
  }
  if (rule_model === "v2") {
    legacy_status = null;
  }

  return {
    id: String(s.id || ""),
    name: String(s.name || ""),
    kind: asKind(s.kind ?? s.action_type),
    amount: Number(s.amount) || 0,
    currency: s.currency === "USD" ? "USD" : "TWD",
    frequency: asFrequency(s.frequency),
    interval,
    intervalYears,
    intervalMonths,
    intervalWeeks,
    intervalDays,
    dayOfMonth:
      dayOfMonth != null && Number.isFinite(dayOfMonth) ? dayOfMonth : null,
    weekday: weekday != null && Number.isFinite(weekday) ? weekday : null,
    monthOfYear:
      monthOfYear != null && Number.isFinite(monthOfYear) ? monthOfYear : null,
    startDate,
    endDate,
    timezone,
    source_funding_id: String(s.source_funding_id || s.source_tank_id || ""),
    dest_funding_id: (() => {
      const raw =
        s.dest_funding_id !== undefined ? s.dest_funding_id : s.dest_tank_id;
      if (raw === undefined || raw === null) return null;
      return String(raw);
    })(),
    category_id:
      s.category_id === undefined || s.category_id === null
        ? null
        : String(s.category_id),
    instrument_id:
      s.instrument_id === undefined || s.instrument_id === null
        ? null
        : String(s.instrument_id),
    rule_model,
    is_paused,
    legacy_status,
    updated_at: Number(s.updated_at) || Date.now(),
    is_deleted: Number(s.is_deleted) || 0,
  };
}

export function normalizeSchedules(list: unknown): ScheduleRule[] {
  if (!Array.isArray(list)) return [];
  return list.map(normalizeSchedule);
}
