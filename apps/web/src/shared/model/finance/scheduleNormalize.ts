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

function readNullableFiniteNumber(
  primary: unknown,
  fallback: unknown,
): number | null {
  const raw = primary != null ? primary : fallback;
  if (raw == null) return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

function normalizeOptionalStringId(raw: unknown): string | null {
  if (raw === undefined || raw === null) return null;
  return String(raw);
}

function normalizeScheduleDates(
  s: Record<string, unknown>,
  timezone: string,
): { startDate: string; endDate: string | null } {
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

  return {
    startDate: coerceToLocalYmd(startRaw, timezone) || todayLocalYmd(),
    endDate: coerceToLocalYmd(endRaw, timezone),
  };
}

function normalizeScheduleIntervals(
  s: Record<string, unknown>,
  frequency: ScheduleFrequency,
): {
  interval: number;
  intervalYears: number;
  intervalMonths: number;
  intervalWeeks: number;
  intervalDays: number;
} {
  const intervalRaw = s.interval != null ? Number(s.interval) : 1;
  const interval =
    Number.isFinite(intervalRaw) && intervalRaw > 0 ? intervalRaw : 1;

  const intervalYears = nonNegInt(s.intervalYears ?? s.interval_years, 0);
  const intervalMonths = nonNegInt(s.intervalMonths ?? s.interval_months, 0);
  const intervalWeeks = nonNegInt(s.intervalWeeks ?? s.interval_weeks, 0);
  let intervalDays = nonNegInt(s.intervalDays ?? s.interval_days, 0);

  // 舊版 custom 只存 interval（天）
  if (
    frequency === "custom" &&
    intervalYears === 0 &&
    intervalMonths === 0 &&
    intervalWeeks === 0 &&
    intervalDays === 0
  ) {
    intervalDays = interval;
  }

  return {
    interval,
    intervalYears,
    intervalMonths,
    intervalWeeks,
    intervalDays,
  };
}

function normalizeRuleMeta(s: Record<string, unknown>): {
  rule_model: ScheduleRuleModel;
  is_paused: 0 | 1;
  legacy_status: ScheduleLegacyStatus | null;
} {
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
  return { rule_model, is_paused, legacy_status };
}

/** 正規化排程（localStorage / D1 snake_case / UTC ISO → 本地日） */
export function normalizeSchedule(raw: unknown): ScheduleRule {
  const s = (raw || {}) as Record<string, unknown>;
  const timezone =
    typeof s.timezone === "string" && s.timezone
      ? s.timezone
      : getBrowserTimeZone();
  const frequency = asFrequency(s.frequency);
  const dates = normalizeScheduleDates(s, timezone);
  const intervals = normalizeScheduleIntervals(s, frequency);
  const meta = normalizeRuleMeta(s);

  return {
    id: String(s.id || ""),
    name: String(s.name || ""),
    kind: asKind(s.kind ?? s.action_type),
    amount: Number(s.amount) || 0,
    currency: s.currency === "USD" ? "USD" : "TWD",
    frequency,
    ...intervals,
    dayOfMonth: readNullableFiniteNumber(s.dayOfMonth, s.day_of_month),
    weekday: readNullableFiniteNumber(s.weekday, s.day_of_week),
    monthOfYear: readNullableFiniteNumber(s.monthOfYear, s.month_of_year),
    ...dates,
    timezone,
    source_funding_id: String(s.source_funding_id || s.source_tank_id || ""),
    dest_funding_id: normalizeOptionalStringId(
      s.dest_funding_id !== undefined ? s.dest_funding_id : s.dest_tank_id,
    ),
    category_id: normalizeOptionalStringId(s.category_id),
    instrument_id: normalizeOptionalStringId(s.instrument_id),
    ...meta,
    updated_at: Number(s.updated_at) || Date.now(),
    is_deleted: Number(s.is_deleted) || 0,
  };
}

export function normalizeSchedules(list: unknown): ScheduleRule[] {
  if (!Array.isArray(list)) return [];
  return list.map(normalizeSchedule);
}
