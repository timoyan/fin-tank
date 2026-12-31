import type { ChangeRow, SyncPushContext } from "#fn/syncPush/types";

const RETIREMENT_JSON_MAX_CHARS = 65536;

function isValidRetirementRow(row: ChangeRow): boolean {
  return (
    typeof row.id === "string" &&
    row.id !== "" &&
    typeof row.updated_at === "number" &&
    Number.isFinite(row.updated_at)
  );
}

function clampInt(
  raw: unknown,
  min: number,
  max: number,
  fallback: number,
): number {
  const n = raw == null ? Number.NaN : Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(n)));
}

function clampRate(raw: unknown, fallback: number): number {
  const n = raw == null ? Number.NaN : Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(100, Math.max(-50, n));
}

function nonNegNum(raw: unknown, fallback: number): number {
  if (raw == null) return fallback;
  const n = Number(raw);
  return Number.isFinite(n) ? Math.max(0, n) : fallback;
}

function pickEnum<T extends string>(
  raw: unknown,
  allowed: readonly T[],
  fallback: T,
): T {
  return typeof raw === "string" && (allowed as readonly string[]).includes(raw)
    ? (raw as T)
    : fallback;
}

function toJsonText(raw: unknown, fallback: string): string {
  if (raw === undefined || raw === null) return fallback;
  let text: string;
  if (typeof raw === "string") {
    if (!raw) return fallback;
    text = raw;
  } else {
    try {
      text = JSON.stringify(raw);
    } catch {
      return fallback;
    }
  }
  if (typeof text !== "string" || text.length > RETIREMENT_JSON_MAX_CHARS) {
    return fallback;
  }
  try {
    JSON.parse(text);
  } catch {
    return fallback;
  }
  return text;
}

function resolveRetirementPlanCoreParams(row: ChangeRow): unknown[] {
  return [
    clampInt(row.birth_year ?? row.birthYear, 1900, 2100, 1990),
    clampInt(row.target_retirement_age ?? row.targetRetirementAge, 18, 100, 60),
    clampInt(row.life_expectancy_age ?? row.lifeExpectancyAge, 20, 120, 90),
    nonNegNum(
      row.pre_retire_monthly_contribution ?? row.preRetireMonthlyContribution,
      0,
    ),
    nonNegNum(
      row.post_retire_monthly_expense ?? row.postRetireMonthlyExpense,
      40000,
    ),
    clampRate(row.inflation_rate_pct ?? row.inflationRatePct, 2.0),
    clampRate(row.cash_return_pct ?? row.cashReturnPct, 1.5),
    clampRate(row.invest_pre_return_pct ?? row.investPreReturnPct, 6.5),
    clampRate(row.invest_post_return_pct ?? row.investPostReturnPct, 4.5),
  ];
}

function resolveRetirementPlanTargetParams(row: ChangeRow): unknown[] {
  const mode = row.target_mode ?? row.targetMode;
  const swrNum = Number(row.swr_pct ?? row.swrPct);
  const deduct =
    row.deduct_pensions_from_target === true ||
    row.deduct_pensions_from_target === 1 ||
    row.deductPensionsFromTarget === true ||
    row.deductPensionsFromTarget === 1
      ? 1
      : 0;
  return [
    (row.display_mode ?? row.displayMode) === "nominal" ? "nominal" : "real",
    mode === "passive_income" || mode === "final_asset"
      ? mode
      : "living_expense",
    Number.isFinite(swrNum) ? Math.min(20, Math.max(0.5, swrNum)) : 4.0,
    deduct,
    nonNegNum(
      row.target_monthly_passive_income_twd ??
        row.targetMonthlyPassiveIncomeTwd,
      60000,
    ),
    nonNegNum(row.target_final_asset_twd ?? row.targetFinalAssetTwd, 10000000),
    (row.final_asset_checkpoint ?? row.finalAssetCheckpoint) ===
    "retirement_age"
      ? "retirement_age"
      : "life_expectancy",
  ];
}

function resolveRetirementPlanJsonParams(row: ChangeRow): unknown[] {
  return [
    toJsonText(
      row.linked_funding_ids_json ??
        row.linked_funding_ids ??
        row.linkedFundingIds,
      "[]",
    ),
    toJsonText(
      row.linked_instrument_ids_json ??
        row.linked_instrument_ids ??
        row.linkedInstrumentIds,
      "[]",
    ),
    toJsonText(
      row.linked_book_ids_json ?? row.linked_book_ids ?? row.linkedBookIds,
      "[]",
    ),
    toJsonText(
      row.labor_insurance_json ?? row.labor_insurance ?? row.laborInsurance,
      "{}",
    ),
    toJsonText(
      row.labor_pension_json ?? row.labor_pension ?? row.laborPension,
      "{}",
    ),
    toJsonText(
      row.national_pension_json ?? row.national_pension ?? row.nationalPension,
      "{}",
    ),
  ];
}

export function pushRetirementPlans(
  ctx: SyncPushContext,
  rows: ChangeRow[],
): void {
  for (const row of rows) {
    if (!isValidRetirementRow(row)) continue;
    ctx.statements.push(
      ctx.db
        .prepare(
          `INSERT INTO retirement_plans (
            user_id, id, birth_year, target_retirement_age, life_expectancy_age,
            pre_retire_monthly_contribution, post_retire_monthly_expense,
            inflation_rate_pct, cash_return_pct, invest_pre_return_pct, invest_post_return_pct,
            display_mode, target_mode, swr_pct, deduct_pensions_from_target,
            target_monthly_passive_income_twd, target_final_asset_twd, final_asset_checkpoint,
            linked_funding_ids_json, linked_instrument_ids_json, linked_book_ids_json,
            labor_insurance_json, labor_pension_json, national_pension_json,
            updated_at, is_deleted
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(user_id, id) DO UPDATE SET
            birth_year = excluded.birth_year,
            target_retirement_age = excluded.target_retirement_age,
            life_expectancy_age = excluded.life_expectancy_age,
            pre_retire_monthly_contribution = excluded.pre_retire_monthly_contribution,
            post_retire_monthly_expense = excluded.post_retire_monthly_expense,
            inflation_rate_pct = excluded.inflation_rate_pct,
            cash_return_pct = excluded.cash_return_pct,
            invest_pre_return_pct = excluded.invest_pre_return_pct,
            invest_post_return_pct = excluded.invest_post_return_pct,
            display_mode = excluded.display_mode,
            target_mode = excluded.target_mode,
            swr_pct = excluded.swr_pct,
            deduct_pensions_from_target = excluded.deduct_pensions_from_target,
            target_monthly_passive_income_twd = excluded.target_monthly_passive_income_twd,
            target_final_asset_twd = excluded.target_final_asset_twd,
            final_asset_checkpoint = excluded.final_asset_checkpoint,
            linked_funding_ids_json = excluded.linked_funding_ids_json,
            linked_instrument_ids_json = excluded.linked_instrument_ids_json,
            linked_book_ids_json = excluded.linked_book_ids_json,
            labor_insurance_json = excluded.labor_insurance_json,
            labor_pension_json = excluded.labor_pension_json,
            national_pension_json = excluded.national_pension_json,
            updated_at = excluded.updated_at,
            is_deleted = excluded.is_deleted
          WHERE excluded.updated_at > retirement_plans.updated_at`,
        )
        .bind(
          ctx.userId,
          row.id,
          ...resolveRetirementPlanCoreParams(row),
          ...resolveRetirementPlanTargetParams(row),
          ...resolveRetirementPlanJsonParams(row),
          row.updated_at,
          row.is_deleted ? 1 : 0,
        ),
    );
    ctx.processedCount++;
  }
}

export function pushRetirementExternalAssets(
  ctx: SyncPushContext,
  rows: ChangeRow[],
): void {
  for (const row of rows) {
    if (!isValidRetirementRow(row)) continue;
    ctx.statements.push(
      ctx.db
        .prepare(
          `INSERT INTO retirement_external_assets (
            user_id, id, name, category, current_value_twd, expected_return_pct, note, updated_at, is_deleted
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(user_id, id) DO UPDATE SET
            name = excluded.name,
            category = excluded.category,
            current_value_twd = excluded.current_value_twd,
            expected_return_pct = excluded.expected_return_pct,
            note = excluded.note,
            updated_at = excluded.updated_at,
            is_deleted = excluded.is_deleted
          WHERE excluded.updated_at > retirement_external_assets.updated_at`,
        )
        .bind(
          ctx.userId,
          row.id,
          row.name || "",
          pickEnum(
            row.category,
            ["insurance", "pension_account", "other"],
            "insurance",
          ),
          nonNegNum(row.current_value_twd ?? row.currentValueTwd, 0),
          clampRate(row.expected_return_pct ?? row.expectedReturnPct, 2.5),
          row.note ?? null,
          row.updated_at,
          row.is_deleted ? 1 : 0,
        ),
    );
    ctx.processedCount++;
  }
}

export function pushRetirementCashflowEvents(
  ctx: SyncPushContext,
  rows: ChangeRow[],
): void {
  for (const row of rows) {
    if (!isValidRetirementRow(row)) continue;
    const adjRaw = row.adjust_for_inflation ?? row.adjustForInflation;
    const adjInt = adjRaw === false || adjRaw === 0 || adjRaw === "0" ? 0 : 1;
    ctx.statements.push(
      ctx.db
        .prepare(
          `INSERT INTO retirement_cashflow_events (
            user_id, id, name, category, direction, frequency, amount_twd, start_age, end_age,
            adjust_for_inflation, updated_at, is_deleted
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(user_id, id) DO UPDATE SET
            name = excluded.name,
            category = excluded.category,
            direction = excluded.direction,
            frequency = excluded.frequency,
            amount_twd = excluded.amount_twd,
            start_age = excluded.start_age,
            end_age = excluded.end_age,
            adjust_for_inflation = excluded.adjust_for_inflation,
            updated_at = excluded.updated_at,
            is_deleted = excluded.is_deleted
          WHERE excluded.updated_at > retirement_cashflow_events.updated_at`,
        )
        .bind(
          ctx.userId,
          row.id,
          row.name || "",
          pickEnum(
            row.category,
            ["education", "housing", "pension", "insurance", "milestone"],
            "milestone",
          ),
          row.direction === "inflow" ? "inflow" : "outflow",
          pickEnum(
            row.frequency,
            ["one_time", "monthly", "yearly"],
            "one_time",
          ),
          nonNegNum(row.amount_twd ?? row.amountTwd, 0),
          clampInt(row.start_age ?? row.startAge, 0, 120, 30),
          row.end_age == null && row.endAge == null
            ? null
            : clampInt(row.end_age ?? row.endAge, 0, 120, 120),
          adjInt,
          row.updated_at,
          row.is_deleted ? 1 : 0,
        ),
    );
    ctx.processedCount++;
  }
}
