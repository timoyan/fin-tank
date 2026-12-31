import type { ChangeRow, SyncPushContext } from "#fn/syncPush/types";

function resolveScheduleIntervalParams(s: ChangeRow): unknown[] {
  return [
    s.interval != null ? s.interval : 1,
    s.intervalYears ?? s.interval_years ?? 0,
    s.intervalMonths ?? s.interval_months ?? 0,
    s.intervalWeeks ?? s.interval_weeks ?? 0,
    s.intervalDays ?? s.interval_days ?? 0,
    s.dayOfMonth ?? s.day_of_month ?? null,
    s.weekday ?? s.day_of_week ?? null,
    s.monthOfYear ?? s.month_of_year ?? null,
  ];
}

function resolveScheduleMetaParams(s: ChangeRow): unknown[] {
  return [
    s.start_date || s.startDate || "1970-01-01T00:00:00.000Z",
    s.end_date ?? s.endDate ?? null,
    s.timezone || "UTC",
    s.instrument_id || null,
    s.rule_model === "v2" ? "v2" : "legacy",
    s.is_paused === true || s.is_paused === 1 || s.is_paused === "1" ? 1 : 0,
    s.legacy_status ?? s.legacyStatus ?? null,
    s.updated_at,
    s.is_deleted || 0,
  ];
}

export function pushSchedules(ctx: SyncPushContext, rows: ChangeRow[]): void {
  for (const s of rows) {
    ctx.statements.push(
      ctx.db
        .prepare(
          `INSERT INTO schedules (
            user_id, id, name, kind, amount, category_id, source_funding_id, dest_funding_id, currency,
            frequency, interval, interval_years, interval_months, interval_weeks, interval_days,
            day_of_month, weekday, month_of_year, start_date, end_date, timezone,
            instrument_id, rule_model, is_paused, legacy_status, updated_at, is_deleted
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(user_id, id) DO UPDATE SET
            name = excluded.name, kind = excluded.kind, amount = excluded.amount,
            category_id = excluded.category_id, source_funding_id = excluded.source_funding_id,
            dest_funding_id = excluded.dest_funding_id, currency = excluded.currency,
            frequency = excluded.frequency, interval = excluded.interval,
            interval_years = excluded.interval_years, interval_months = excluded.interval_months,
            interval_weeks = excluded.interval_weeks, interval_days = excluded.interval_days,
            day_of_month = excluded.day_of_month, weekday = excluded.weekday,
            month_of_year = excluded.month_of_year, start_date = excluded.start_date,
            end_date = excluded.end_date, timezone = excluded.timezone,
            instrument_id = excluded.instrument_id, rule_model = excluded.rule_model,
            is_paused = excluded.is_paused, legacy_status = excluded.legacy_status,
            updated_at = excluded.updated_at, is_deleted = excluded.is_deleted
          WHERE excluded.updated_at > schedules.updated_at`,
        )
        .bind(
          ctx.userId,
          s.id,
          s.name,
          s.kind || s.action_type || "cash",
          s.amount,
          s.category_id ?? null,
          s.source_funding_id,
          s.dest_funding_id || null,
          s.currency || "TWD",
          s.frequency || "monthly",
          ...resolveScheduleIntervalParams(s),
          ...resolveScheduleMetaParams(s),
        ),
    );
    ctx.processedCount++;
  }
}

function resolveLoanScheduleParams(row: ChangeRow): unknown[] {
  return [
    row.debit_funding_id || "",
    row.interest_category_id || "",
    row.principal_category_id || "",
    row.fee_category_id || null,
    row.start_date || "",
    row.end_date || "",
    row.grace_end_date || null,
    row.debit_from_date || row.start_date || "",
    row.status === "paid_off" ? "paid_off" : "open",
    row.note ?? null,
    row.updated_at,
    row.is_deleted || 0,
  ];
}

export function pushLoans(ctx: SyncPushContext, rows: ChangeRow[]): void {
  for (const row of rows) {
    ctx.statements.push(
      ctx.db
        .prepare(
          `INSERT INTO loans (
            user_id, id, name, kind, currency, original_principal, balance,
            payment_amount, term_months, payment_day, debit_funding_id,
            interest_category_id, principal_category_id, fee_category_id,
            start_date, end_date, grace_end_date, debit_from_date, status, note,
            updated_at, is_deleted
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(user_id, id) DO UPDATE SET
            name = excluded.name, kind = excluded.kind, currency = excluded.currency,
            original_principal = excluded.original_principal, balance = excluded.balance,
            payment_amount = excluded.payment_amount, term_months = excluded.term_months,
            payment_day = excluded.payment_day, debit_funding_id = excluded.debit_funding_id,
            interest_category_id = excluded.interest_category_id,
            principal_category_id = excluded.principal_category_id,
            fee_category_id = excluded.fee_category_id,
            start_date = excluded.start_date, end_date = excluded.end_date,
            grace_end_date = excluded.grace_end_date,
            debit_from_date = excluded.debit_from_date, status = excluded.status,
            note = excluded.note, updated_at = excluded.updated_at,
            is_deleted = excluded.is_deleted
          WHERE excluded.updated_at > loans.updated_at`,
        )
        .bind(
          ctx.userId,
          row.id,
          row.name || "",
          row.kind === "mortgage" || row.kind === "personal_credit"
            ? row.kind
            : "other",
          row.currency || "TWD",
          Number(row.original_principal) || 0,
          Number(row.balance) || 0,
          Number(row.payment_amount) || 0,
          row.term_months == null ? null : Number(row.term_months) || null,
          Number(row.payment_day) || 1,
          ...resolveLoanScheduleParams(row),
        ),
    );
    ctx.processedCount++;
  }
}

export function pushLoanRatePeriods(
  ctx: SyncPushContext,
  rows: ChangeRow[],
): void {
  for (const row of rows) {
    ctx.statements.push(
      ctx.db
        .prepare(
          `INSERT INTO loan_rate_periods (
            user_id, id, loan_id, effective_from, annual_rate_pct, updated_at, is_deleted
          ) VALUES (?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(user_id, id) DO UPDATE SET
            loan_id = excluded.loan_id,
            effective_from = excluded.effective_from,
            annual_rate_pct = excluded.annual_rate_pct,
            updated_at = excluded.updated_at,
            is_deleted = excluded.is_deleted
          WHERE excluded.updated_at > loan_rate_periods.updated_at`,
        )
        .bind(
          ctx.userId,
          row.id,
          row.loan_id || "",
          row.effective_from || "",
          Number(row.annual_rate_pct) || 0,
          row.updated_at,
          row.is_deleted || 0,
        ),
    );
    ctx.processedCount++;
  }
}

export function pushBankBillPayments(
  ctx: SyncPushContext,
  rows: ChangeRow[],
): void {
  for (const row of rows) {
    ctx.statements.push(
      ctx.db
        .prepare(
          `INSERT INTO bank_bill_payments (
            user_id, id, bank_id, bill_year_month, amount, currency,
            debit_funding_id, paid_at, note, updated_at, is_deleted
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(user_id, id) DO UPDATE SET
            bank_id = excluded.bank_id,
            bill_year_month = excluded.bill_year_month,
            amount = excluded.amount,
            currency = excluded.currency,
            debit_funding_id = excluded.debit_funding_id,
            paid_at = excluded.paid_at,
            note = excluded.note,
            updated_at = excluded.updated_at,
            is_deleted = excluded.is_deleted
          WHERE excluded.updated_at > bank_bill_payments.updated_at`,
        )
        .bind(
          ctx.userId,
          row.id,
          row.bank_id || "",
          row.bill_year_month || "",
          Number(row.amount) || 0,
          "TWD",
          row.debit_funding_id || "",
          Number(row.paid_at) || 0,
          row.note ?? null,
          row.updated_at,
          row.is_deleted || 0,
        ),
    );
    ctx.processedCount++;
  }
}
