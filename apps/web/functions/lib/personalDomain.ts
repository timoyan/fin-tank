/**
 * Personal domain read helpers (101).
 *
 * Rows are field-for-field what the `/api/sync` personal pull emits for the
 * same table (minus `user_id` on GET routes), so arrays are drop-in for the
 * client store. Soft-deleted rows are returned with `is_deleted: 1`.
 */

export type DomainInstrument = {
  id: string;
  symbol: string;
  name: string;
  currency: string;
  asset_class: string;
  last_price: number;
  last_price_at: number;
  data_source_provider: string | null;
  data_source_code: string | null;
  last_synced_nav_date: string | null;
  updated_at: number;
  is_deleted: 0 | 1;
};

export type DomainPosition = {
  id: string;
  instrument_id: string;
  quantity: number;
  cost_basis: number;
  updated_at: number;
  is_deleted: 0 | 1;
};

export type DomainLoan = {
  id: string;
  name: string;
  kind: string;
  currency: string;
  original_principal: number;
  balance: number;
  payment_amount: number;
  term_months: number | null;
  payment_day: number;
  debit_funding_id: string;
  interest_category_id: string;
  principal_category_id: string;
  fee_category_id: string | null;
  start_date: string;
  end_date: string;
  grace_end_date: string | null;
  debit_from_date: string;
  status: string;
  note: string | null;
  updated_at: number;
  is_deleted: 0 | 1;
};

export type DomainLoanRatePeriod = {
  id: string;
  loan_id: string;
  effective_from: string;
  annual_rate_pct: number;
  updated_at: number;
  is_deleted: 0 | 1;
};

export type DomainSchedule = Record<string, unknown> & {
  id: string;
  name: string;
  updated_at: number;
  is_deleted: 0 | 1;
};

export type DomainBankBillPayment = {
  id: string;
  bank_id: string;
  bill_year_month: string;
  amount: number;
  currency: "TWD";
  debit_funding_id: string;
  paid_at: number;
  note?: string;
  updated_at: number;
  is_deleted: 0 | 1;
};

export type DomainLoansPayload = {
  loans: DomainLoan[];
  loanRatePeriods: DomainLoanRatePeriod[];
};

export type DomainRetirementPlan = {
  id: string;
  birth_year: number;
  target_retirement_age: number;
  life_expectancy_age: number;
  pre_retire_monthly_contribution: number;
  post_retire_monthly_expense: number;
  inflation_rate_pct: number;
  cash_return_pct: number;
  invest_pre_return_pct: number;
  invest_post_return_pct: number;
  display_mode: string;
  target_mode: string;
  swr_pct: number;
  deduct_pensions_from_target: boolean;
  target_monthly_passive_income_twd: number;
  target_final_asset_twd: number;
  final_asset_checkpoint: string;
  linked_funding_ids: string[];
  linked_instrument_ids: string[];
  linked_book_ids: string[];
  labor_insurance: Record<string, unknown>;
  labor_pension: Record<string, unknown>;
  national_pension: Record<string, unknown>;
  updated_at: number;
  is_deleted: 0 | 1;
};

export type DomainRetirementExternalAsset = {
  id: string;
  name: string;
  category: string;
  current_value_twd: number;
  expected_return_pct: number;
  note: string | null;
  updated_at: number;
  is_deleted: 0 | 1;
};

export type DomainRetirementCashflowEvent = {
  id: string;
  name: string;
  category: string;
  direction: string;
  frequency: string;
  amount_twd: number;
  start_age: number;
  end_age: number | null;
  adjust_for_inflation: boolean;
  updated_at: number;
  is_deleted: 0 | 1;
};

export type DomainRetirementPayload = {
  retirementPlans: DomainRetirementPlan[];
  retirementExternalAssets: DomainRetirementExternalAsset[];
  retirementCashflowEvents: DomainRetirementCashflowEvent[];
};

type Row = Record<string, unknown>;

function text(value: unknown): string {
  return value == null ? "" : String(value);
}

function nullableText(value: unknown): string | null {
  if (value == null) return null;
  const s = String(value);
  return s === "" ? null : s;
}

function num(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function flag(value: unknown): 0 | 1 {
  return value ? 1 : 0;
}

function nullableInt(value: unknown): number | null {
  if (value == null) return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  return Math.trunc(n);
}

export function toDomainInstrument(row: Row): DomainInstrument {
  return {
    id: text(row.id),
    symbol: text(row.symbol),
    name: text(row.name),
    currency: text(row.currency) || "TWD",
    asset_class: text(row.asset_class) || "stock",
    last_price: num(row.last_price),
    last_price_at: num(row.last_price_at),
    data_source_provider: nullableText(row.data_source_provider),
    data_source_code: nullableText(row.data_source_code),
    last_synced_nav_date: nullableText(row.last_synced_nav_date),
    updated_at: num(row.updated_at),
    is_deleted: flag(row.is_deleted),
  };
}

export function toDomainPosition(row: Row): DomainPosition {
  return {
    id: text(row.id),
    instrument_id: text(row.instrument_id),
    quantity: num(row.quantity),
    cost_basis: num(row.cost_basis),
    updated_at: num(row.updated_at),
    is_deleted: flag(row.is_deleted),
  };
}

export function toDomainLoan(row: Row): DomainLoan {
  return {
    id: text(row.id),
    name: text(row.name),
    kind: text(row.kind) || "other",
    currency: text(row.currency) || "TWD",
    original_principal: num(row.original_principal),
    balance: num(row.balance),
    payment_amount: num(row.payment_amount),
    term_months: nullableInt(row.term_months),
    payment_day: num(row.payment_day) || 1,
    debit_funding_id: text(row.debit_funding_id),
    interest_category_id: text(row.interest_category_id),
    principal_category_id: text(row.principal_category_id),
    fee_category_id: nullableText(row.fee_category_id),
    start_date: text(row.start_date),
    end_date: text(row.end_date),
    grace_end_date: nullableText(row.grace_end_date),
    debit_from_date: text(row.debit_from_date),
    status: text(row.status) || "open",
    note: nullableText(row.note),
    updated_at: num(row.updated_at),
    is_deleted: flag(row.is_deleted),
  };
}

export function toDomainLoanRatePeriod(row: Row): DomainLoanRatePeriod {
  return {
    id: text(row.id),
    loan_id: text(row.loan_id),
    effective_from: text(row.effective_from),
    annual_rate_pct: num(row.annual_rate_pct),
    updated_at: num(row.updated_at),
    is_deleted: flag(row.is_deleted),
  };
}

/** Sync pull passes schedule rows as D1 snake_case without renaming. */
export function toDomainSchedule(row: Row): DomainSchedule {
  return {
    id: text(row.id),
    name: text(row.name),
    kind: text(row.kind) || "cash",
    amount: num(row.amount),
    category_id: nullableText(row.category_id),
    source_funding_id: text(row.source_funding_id),
    dest_funding_id: nullableText(row.dest_funding_id),
    currency: text(row.currency) || "TWD",
    frequency: text(row.frequency) || "monthly",
    interval: num(row.interval) || 1,
    interval_years: num(row.interval_years),
    interval_months: num(row.interval_months),
    interval_weeks: num(row.interval_weeks),
    interval_days: num(row.interval_days),
    day_of_month: nullableInt(row.day_of_month),
    weekday: nullableInt(row.weekday),
    month_of_year: nullableInt(row.month_of_year),
    start_date: text(row.start_date),
    end_date: nullableText(row.end_date),
    timezone: text(row.timezone) || "UTC",
    instrument_id: nullableText(row.instrument_id),
    rule_model: text(row.rule_model) || "legacy",
    is_paused: flag(row.is_paused),
    legacy_status: nullableText(row.legacy_status),
    updated_at: num(row.updated_at),
    is_deleted: flag(row.is_deleted),
  };
}

/** Matches sync.ts bank_bill_payments mapper (without user_id). */
export function toDomainBankBillPayment(row: Row): DomainBankBillPayment {
  const note = row.note;
  return {
    id: text(row.id),
    bank_id: text(row.bank_id),
    bill_year_month: text(row.bill_year_month),
    amount: num(row.amount),
    currency: "TWD",
    debit_funding_id: text(row.debit_funding_id),
    paid_at: num(row.paid_at),
    note: note == null || note === "" ? undefined : String(note),
    updated_at: num(row.updated_at),
    is_deleted: flag(row.is_deleted),
  };
}

const INSTRUMENTS_SQL = `SELECT id, symbol, name, currency, asset_class, last_price, last_price_at,
       data_source_provider, data_source_code, last_synced_nav_date, updated_at, is_deleted
   FROM instruments
   WHERE user_id = ?
   ORDER BY symbol COLLATE NOCASE, id`;

const POSITIONS_SQL = `SELECT id, instrument_id, quantity, cost_basis, updated_at, is_deleted
   FROM positions
   WHERE user_id = ?
   ORDER BY instrument_id, id`;

const LOANS_SQL = `SELECT id, name, kind, currency, original_principal, balance, payment_amount,
       term_months, payment_day, debit_funding_id, interest_category_id, principal_category_id,
       fee_category_id, start_date, end_date, grace_end_date, debit_from_date, status, note,
       updated_at, is_deleted
   FROM loans
   WHERE user_id = ?
   ORDER BY name COLLATE NOCASE, id`;

const LOAN_RATE_PERIODS_SQL = `SELECT id, loan_id, effective_from, annual_rate_pct, updated_at, is_deleted
   FROM loan_rate_periods
   WHERE user_id = ?
   ORDER BY loan_id, effective_from, id`;

const SCHEDULES_SQL = `SELECT id, name, kind, amount, category_id, source_funding_id, dest_funding_id,
       currency, frequency, interval, interval_years, interval_months, interval_weeks, interval_days,
       day_of_month, weekday, month_of_year, start_date, end_date, timezone, instrument_id,
       rule_model, is_paused, legacy_status, updated_at, is_deleted
   FROM schedules
   WHERE user_id = ?
   ORDER BY name COLLATE NOCASE, id`;

const BANK_BILL_PAYMENTS_SQL = `SELECT id, bank_id, bill_year_month, amount, currency, debit_funding_id,
       paid_at, note, updated_at, is_deleted
   FROM bank_bill_payments
   WHERE user_id = ?
   ORDER BY paid_at DESC, id`;

export async function listInstruments(
  db: D1Database,
  userId: string,
): Promise<DomainInstrument[]> {
  const { results } = await db.prepare(INSTRUMENTS_SQL).bind(userId).all<Row>();
  return (results || []).map(toDomainInstrument);
}

export async function listPositions(
  db: D1Database,
  userId: string,
): Promise<DomainPosition[]> {
  const { results } = await db.prepare(POSITIONS_SQL).bind(userId).all<Row>();
  return (results || []).map(toDomainPosition);
}

export async function listLoansWithRates(
  db: D1Database,
  userId: string,
): Promise<DomainLoansPayload> {
  const [loanRows, periodRows] = await Promise.all([
    db.prepare(LOANS_SQL).bind(userId).all<Row>(),
    db.prepare(LOAN_RATE_PERIODS_SQL).bind(userId).all<Row>(),
  ]);
  return {
    loans: (loanRows.results || []).map(toDomainLoan),
    loanRatePeriods: (periodRows.results || []).map(toDomainLoanRatePeriod),
  };
}

export async function listSchedules(
  db: D1Database,
  userId: string,
): Promise<DomainSchedule[]> {
  const { results } = await db.prepare(SCHEDULES_SQL).bind(userId).all<Row>();
  return (results || []).map(toDomainSchedule);
}

export async function listBankBillPayments(
  db: D1Database,
  userId: string,
): Promise<DomainBankBillPayment[]> {
  const { results } = await db
    .prepare(BANK_BILL_PAYMENTS_SQL)
    .bind(userId)
    .all<Row>();
  return (results || []).map(toDomainBankBillPayment);
}

function parseJsonStringArray(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.filter((item): item is string => typeof item === "string");
  }
  if (typeof raw !== "string" || !raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

function parseJsonObject(raw: unknown): Record<string, unknown> {
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    return raw as Record<string, unknown>;
  }
  if (typeof raw !== "string" || !raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function clampNum(
  value: unknown,
  min: number,
  max: number,
  fallback: number,
): number {
  if (value == null) return fallback;
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export function toDomainRetirementPlan(row: Row): DomainRetirementPlan {
  return {
    id: text(row.id) || "default",
    birth_year: clampNum(row.birth_year, 1900, 2100, 1990),
    target_retirement_age: clampNum(row.target_retirement_age, 18, 100, 60),
    life_expectancy_age: clampNum(row.life_expectancy_age, 20, 120, 90),
    pre_retire_monthly_contribution: Math.max(
      0,
      num(row.pre_retire_monthly_contribution),
    ),
    post_retire_monthly_expense:
      row.post_retire_monthly_expense == null
        ? 40000
        : Math.max(0, num(row.post_retire_monthly_expense)),
    inflation_rate_pct: clampNum(row.inflation_rate_pct, -50, 100, 2.0),
    cash_return_pct: clampNum(row.cash_return_pct, -50, 100, 1.5),
    invest_pre_return_pct: clampNum(row.invest_pre_return_pct, -50, 100, 6.5),
    invest_post_return_pct: clampNum(row.invest_post_return_pct, -50, 100, 4.5),
    display_mode: text(row.display_mode) === "nominal" ? "nominal" : "real",
    target_mode: (() => {
      const m = text(row.target_mode);
      return m === "passive_income" || m === "final_asset"
        ? m
        : "living_expense";
    })(),
    swr_pct: clampNum(row.swr_pct, 0.5, 20, 4.0),
    deduct_pensions_from_target: flag(row.deduct_pensions_from_target) === 1,
    target_monthly_passive_income_twd:
      row.target_monthly_passive_income_twd == null
        ? 60000
        : Math.max(0, num(row.target_monthly_passive_income_twd)),
    target_final_asset_twd:
      row.target_final_asset_twd == null
        ? 10000000
        : Math.max(0, num(row.target_final_asset_twd)),
    final_asset_checkpoint:
      text(row.final_asset_checkpoint) === "retirement_age"
        ? "retirement_age"
        : "life_expectancy",
    linked_funding_ids: parseJsonStringArray(row.linked_funding_ids_json),
    linked_instrument_ids: parseJsonStringArray(row.linked_instrument_ids_json),
    linked_book_ids: parseJsonStringArray(row.linked_book_ids_json),
    labor_insurance: parseJsonObject(row.labor_insurance_json),
    labor_pension: parseJsonObject(row.labor_pension_json),
    national_pension: parseJsonObject(row.national_pension_json),
    updated_at: num(row.updated_at),
    is_deleted: flag(row.is_deleted),
  };
}

export function toDomainRetirementExternalAsset(
  row: Row,
): DomainRetirementExternalAsset {
  return {
    id: text(row.id),
    name: text(row.name),
    category: text(row.category) || "insurance",
    current_value_twd: Math.max(0, num(row.current_value_twd)),
    expected_return_pct:
      row.expected_return_pct == null ? 2.5 : num(row.expected_return_pct),
    note: nullableText(row.note),
    updated_at: num(row.updated_at),
    is_deleted: flag(row.is_deleted),
  };
}

export function toDomainRetirementCashflowEvent(
  row: Row,
): DomainRetirementCashflowEvent {
  return {
    id: text(row.id),
    name: text(row.name),
    category: text(row.category) || "milestone",
    direction: text(row.direction) === "inflow" ? "inflow" : "outflow",
    frequency: text(row.frequency) || "one_time",
    amount_twd: Math.max(0, num(row.amount_twd)),
    start_age: clampNum(row.start_age, 0, 120, 30),
    end_age: (() => {
      const v = nullableInt(row.end_age);
      return v == null ? null : Math.min(120, Math.max(0, v));
    })(),
    adjust_for_inflation: flag(row.adjust_for_inflation) === 1,
    updated_at: num(row.updated_at),
    is_deleted: flag(row.is_deleted),
  };
}

const RETIREMENT_PLANS_SQL = `SELECT id, birth_year, target_retirement_age, life_expectancy_age,
       pre_retire_monthly_contribution, post_retire_monthly_expense,
       inflation_rate_pct, cash_return_pct, invest_pre_return_pct, invest_post_return_pct,
       display_mode, target_mode, swr_pct, deduct_pensions_from_target,
       target_monthly_passive_income_twd, target_final_asset_twd, final_asset_checkpoint,
       linked_funding_ids_json, linked_instrument_ids_json, linked_book_ids_json,
       labor_insurance_json, labor_pension_json, national_pension_json, updated_at, is_deleted
   FROM retirement_plans
   WHERE user_id = ?
   ORDER BY id`;

const RETIREMENT_EXTERNAL_ASSETS_SQL = `SELECT id, name, category, current_value_twd, expected_return_pct, note, updated_at, is_deleted
   FROM retirement_external_assets
   WHERE user_id = ?
   ORDER BY updated_at DESC, id`;

const RETIREMENT_CASHFLOW_EVENTS_SQL = `SELECT id, name, category, direction, frequency, amount_twd, start_age, end_age,
       adjust_for_inflation, updated_at, is_deleted
   FROM retirement_cashflow_events
   WHERE user_id = ?
   ORDER BY start_age ASC, id`;

export async function listRetirementDomain(
  db: D1Database,
  userId: string,
): Promise<DomainRetirementPayload> {
  const [planRows, assetRows, eventRows] = await Promise.all([
    db.prepare(RETIREMENT_PLANS_SQL).bind(userId).all<Row>(),
    db.prepare(RETIREMENT_EXTERNAL_ASSETS_SQL).bind(userId).all<Row>(),
    db.prepare(RETIREMENT_CASHFLOW_EVENTS_SQL).bind(userId).all<Row>(),
  ]);
  return {
    retirementPlans: (planRows.results || []).map(toDomainRetirementPlan),
    retirementExternalAssets: (assetRows.results || []).map(
      toDomainRetirementExternalAsset,
    ),
    retirementCashflowEvents: (eventRows.results || []).map(
      toDomainRetirementCashflowEvent,
    ),
  };
}
