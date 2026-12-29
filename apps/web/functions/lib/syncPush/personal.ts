import {
  normalizeSitcaFundCode,
  normalizeTdccFundCode,
} from "#fn/officialFundNav";
import type { ChangeRow, SyncPushContext } from "#fn/syncPush/types";
import { normalizeTwStockCode } from "#fn/twStockQuote";
import { normalizeUsStockCode } from "#fn/usStockQuote";

/** Personal entities that run before ledger writes (preserves original statement order). */
export function applyPersonalCoreSyncPush(
  ctx: SyncPushContext,
  changes: Record<string, unknown>,
): void {
  // 008: ignore legacy `tanks` push (table may be dropped); funding_locations is truth.

  if (Array.isArray(changes.banks)) {
    for (const b of changes.banks as ChangeRow[]) {
      ctx.statements.push(
        ctx.db
          .prepare(
            `INSERT INTO banks (user_id, id, name, typical_statement_day, updated_at, is_deleted)
           VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT(user_id, id) DO UPDATE SET
             name = excluded.name,
             typical_statement_day = excluded.typical_statement_day,
             updated_at = excluded.updated_at,
             is_deleted = excluded.is_deleted
           WHERE excluded.updated_at > banks.updated_at`,
          )
          .bind(
            ctx.userId,
            b.id,
            b.name || "未命名銀行",
            b.typical_statement_day != null &&
              Number.isFinite(Number(b.typical_statement_day))
              ? Math.floor(Number(b.typical_statement_day))
              : null,
            b.updated_at,
            b.is_deleted || 0,
          ),
      );
      ctx.processedCount++;
    }
  }

  if (Array.isArray(changes.fundingLocations)) {
    for (const f of changes.fundingLocations as ChangeRow[]) {
      ctx.statements.push(
        ctx.db
          .prepare(
            `INSERT INTO funding_locations (
            user_id, id, name, kind, bank_id, currency, balance, card_last4, can_pay, updated_at, is_deleted
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(user_id, id) DO UPDATE SET
             name = excluded.name, kind = excluded.kind, bank_id = excluded.bank_id,
             currency = excluded.currency, balance = excluded.balance,
             card_last4 = excluded.card_last4, can_pay = excluded.can_pay,
             updated_at = excluded.updated_at, is_deleted = excluded.is_deleted
           WHERE excluded.updated_at > funding_locations.updated_at`,
          )
          .bind(
            ctx.userId,
            f.id,
            f.name || f.id,
            f.kind || "other",
            f.bank_id ?? null,
            f.currency || "TWD",
            f.balance || 0,
            f.card_last4 != null && String(f.card_last4).trim() !== ""
              ? String(f.card_last4).replace(/\D/g, "").slice(-4) || null
              : null,
            f.can_pay ? 1 : 0,
            f.updated_at,
            f.is_deleted || 0,
          ),
      );
      ctx.processedCount++;
    }
  }

  if (Array.isArray(changes.tankTypes)) {
    for (const d of changes.tankTypes as ChangeRow[]) {
      ctx.statements.push(
        ctx.db
          .prepare(
            `INSERT INTO tank_types
           (user_id, id, name, classification, can_payoff, can_use_for_investment, updated_at, is_deleted)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(user_id, id) DO UPDATE SET
             name = excluded.name, classification = excluded.classification,
             can_payoff = excluded.can_payoff, can_use_for_investment = excluded.can_use_for_investment,
             updated_at = excluded.updated_at, is_deleted = excluded.is_deleted
           WHERE excluded.updated_at > tank_types.updated_at`,
          )
          .bind(
            ctx.userId,
            d.id,
            d.name,
            d.classification || "asset",
            d.can_payoff ? 1 : 0,
            d.can_use_for_investment ? 1 : 0,
            d.updated_at,
            d.is_deleted || 0,
          ),
      );
      ctx.processedCount++;
    }
  }

  if (Array.isArray(changes.groups)) {
    for (const g of changes.groups as ChangeRow[]) {
      ctx.statements.push(
        ctx.db
          .prepare(
            `INSERT INTO category_groups (user_id, id, name, updated_at, is_deleted)
           VALUES (?, ?, ?, ?, ?)
           ON CONFLICT(user_id, id) DO UPDATE SET
             name = excluded.name, updated_at = excluded.updated_at, is_deleted = excluded.is_deleted
           WHERE excluded.updated_at > category_groups.updated_at`,
          )
          .bind(ctx.userId, g.id, g.name, g.updated_at, g.is_deleted || 0),
      );
      ctx.processedCount++;
    }
  }

  if (Array.isArray(changes.categories)) {
    for (const c of changes.categories as ChangeRow[]) {
      ctx.statements.push(
        ctx.db
          .prepare(
            `INSERT INTO categories (user_id, id, group_id, name, type, updated_at, is_deleted)
           VALUES (?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(user_id, id) DO UPDATE SET
             group_id = excluded.group_id, name = excluded.name, type = excluded.type,
             updated_at = excluded.updated_at, is_deleted = excluded.is_deleted
           WHERE excluded.updated_at > categories.updated_at`,
          )
          .bind(
            ctx.userId,
            c.id,
            c.group_id,
            c.name,
            c.type || "expense",
            c.updated_at,
            c.is_deleted || 0,
          ),
      );
      ctx.processedCount++;
    }
  }

  if (Array.isArray(changes.ledgerCategoryTemplates)) {
    for (const t of changes.ledgerCategoryTemplates as ChangeRow[]) {
      const namesJson = Array.isArray(t.names)
        ? JSON.stringify(t.names)
        : typeof t.names_json === "string"
          ? t.names_json
          : "[]";
      ctx.statements.push(
        ctx.db
          .prepare(
            `INSERT INTO ledger_category_templates
           (user_id, id, name, names_json, updated_at, is_deleted)
           VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT(user_id, id) DO UPDATE SET
             name = excluded.name,
             names_json = excluded.names_json,
             updated_at = excluded.updated_at,
             is_deleted = excluded.is_deleted
           WHERE excluded.updated_at > ledger_category_templates.updated_at`,
          )
          .bind(
            ctx.userId,
            t.id,
            t.name || "未命名範本",
            namesJson,
            t.updated_at,
            t.is_deleted || 0,
          ),
      );
      ctx.processedCount++;
    }
  }

  if (Array.isArray(changes.transactions)) {
    for (const tx of changes.transactions as ChangeRow[]) {
      ctx.statements.push(
        ctx.db
          .prepare(
            `INSERT INTO transactions
           (user_id, id, date, category_id, amount, source_funding_id, dest_funding_id, description,
            currency, exchange_rate, updated_at, is_deleted, kind, position_id, quantity)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(user_id, id) DO UPDATE SET
             date = excluded.date, category_id = excluded.category_id, amount = excluded.amount,
             source_funding_id = excluded.source_funding_id, dest_funding_id = excluded.dest_funding_id,
             description = excluded.description, currency = excluded.currency,
             exchange_rate = excluded.exchange_rate, updated_at = excluded.updated_at,
             is_deleted = excluded.is_deleted, kind = excluded.kind,
             position_id = excluded.position_id, quantity = excluded.quantity
           WHERE excluded.updated_at > transactions.updated_at`,
          )
          .bind(
            ctx.userId,
            tx.id,
            tx.date,
            tx.category_id,
            tx.amount,
            tx.source_funding_id,
            tx.dest_funding_id || null,
            tx.description || null,
            tx.currency || "TWD",
            tx.exchange_rate || 1.0,
            tx.updated_at,
            tx.is_deleted || 0,
            tx.kind || "cash",
            tx.position_id || null,
            tx.quantity ?? null,
          ),
      );
      ctx.processedCount++;
    }
  }
}

/** Personal entities that run after ledger writes (preserves original statement order). */
export function applyPersonalExtendedSyncPush(
  ctx: SyncPushContext,
  changes: Record<string, unknown>,
): void {
  if (Array.isArray(changes.schedules)) {
    for (const s of changes.schedules as ChangeRow[]) {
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
            s.interval != null ? s.interval : 1,
            s.intervalYears ?? s.interval_years ?? 0,
            s.intervalMonths ?? s.interval_months ?? 0,
            s.intervalWeeks ?? s.interval_weeks ?? 0,
            s.intervalDays ?? s.interval_days ?? 0,
            s.dayOfMonth ?? s.day_of_month ?? null,
            s.weekday ?? s.day_of_week ?? null,
            s.monthOfYear ?? s.month_of_year ?? null,
            s.start_date || s.startDate || "1970-01-01T00:00:00.000Z",
            s.end_date ?? s.endDate ?? null,
            s.timezone || "UTC",
            s.instrument_id || null,
            s.rule_model === "v2" ? "v2" : "legacy",
            s.is_paused === true || s.is_paused === 1 || s.is_paused === "1"
              ? 1
              : 0,
            s.legacy_status ?? s.legacyStatus ?? null,
            s.updated_at,
            s.is_deleted || 0,
          ),
      );
      ctx.processedCount++;
    }
  }

  if (Array.isArray(changes.loans)) {
    for (const row of changes.loans as ChangeRow[]) {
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
          ),
      );
      ctx.processedCount++;
    }
  }

  if (Array.isArray(changes.instruments)) {
    for (const row of changes.instruments as ChangeRow[]) {
      const assetClass =
        row.asset_class === "etf" || row.asset_class === "fund"
          ? row.asset_class
          : "stock";
      const dataSourceProvider =
        row.data_source_provider === "sitca_fund" ||
        row.data_source_provider === "tdcc_fund" ||
        row.data_source_provider === "tw_stock" ||
        row.data_source_provider === "us_stock"
          ? row.data_source_provider
          : null;
      const rawCode =
        typeof row.data_source_code === "string" && row.data_source_code.trim()
          ? row.data_source_code
          : null;
      const normalizedCode =
        dataSourceProvider && rawCode
          ? dataSourceProvider === "tw_stock"
            ? normalizeTwStockCode(rawCode)
            : dataSourceProvider === "us_stock"
              ? normalizeUsStockCode(rawCode)
              : dataSourceProvider === "tdcc_fund"
                ? normalizeTdccFundCode(rawCode)
                : normalizeSitcaFundCode(rawCode)
          : null;
      const dataSourceCode = normalizedCode || null;
      const linked = dataSourceProvider !== null && dataSourceCode !== null;
      const lastSyncedNavDate =
        linked &&
        typeof row.last_synced_nav_date === "string" &&
        row.last_synced_nav_date
          ? row.last_synced_nav_date
          : null;
      ctx.statements.push(
        ctx.db
          .prepare(
            `INSERT INTO instruments (
            user_id, id, symbol, name, currency, asset_class,
            last_price, last_price_at,
            data_source_provider, data_source_code, last_synced_nav_date,
            updated_at, is_deleted
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(user_id, id) DO UPDATE SET
            symbol = excluded.symbol, name = excluded.name,
            currency = excluded.currency, asset_class = excluded.asset_class,
            last_price = excluded.last_price, last_price_at = excluded.last_price_at,
            data_source_provider = excluded.data_source_provider,
            data_source_code = excluded.data_source_code,
            last_synced_nav_date = excluded.last_synced_nav_date,
            updated_at = excluded.updated_at, is_deleted = excluded.is_deleted
          WHERE excluded.updated_at > instruments.updated_at`,
          )
          .bind(
            ctx.userId,
            row.id,
            row.symbol || "",
            row.name || "",
            row.currency || "TWD",
            assetClass,
            Number(row.last_price) || 0,
            Number(row.last_price_at) || 0,
            linked ? dataSourceProvider : null,
            linked ? dataSourceCode : null,
            lastSyncedNavDate,
            row.updated_at,
            row.is_deleted || 0,
          ),
      );
      ctx.processedCount++;
    }
  }

  if (Array.isArray(changes.positions)) {
    for (const row of changes.positions as ChangeRow[]) {
      ctx.statements.push(
        ctx.db
          .prepare(
            `INSERT INTO positions (
            user_id, id, instrument_id, quantity, cost_basis, updated_at, is_deleted
          ) VALUES (?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(user_id, id) DO UPDATE SET
            instrument_id = excluded.instrument_id,
            quantity = excluded.quantity, cost_basis = excluded.cost_basis,
            updated_at = excluded.updated_at, is_deleted = excluded.is_deleted
          WHERE excluded.updated_at > positions.updated_at`,
          )
          .bind(
            ctx.userId,
            row.id,
            row.instrument_id || "",
            Number(row.quantity) || 0,
            Number(row.cost_basis) || 0,
            row.updated_at,
            row.is_deleted || 0,
          ),
      );
      ctx.processedCount++;
    }
  }

  if (Array.isArray(changes.loanRatePeriods)) {
    for (const row of changes.loanRatePeriods as ChangeRow[]) {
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

  if (Array.isArray(changes.bankBillPayments)) {
    for (const row of changes.bankBillPayments as ChangeRow[]) {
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

  const toJsonText = (raw: unknown, fallback: string): string => {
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
  };

  if (Array.isArray(changes.retirementPlans)) {
    for (const row of changes.retirementPlans as ChangeRow[]) {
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
            clampInt(row.birth_year ?? row.birthYear, 1900, 2100, 1990),
            clampInt(
              row.target_retirement_age ?? row.targetRetirementAge,
              18,
              100,
              60,
            ),
            clampInt(
              row.life_expectancy_age ?? row.lifeExpectancyAge,
              20,
              120,
              90,
            ),
            nonNegNum(
              row.pre_retire_monthly_contribution ??
                row.preRetireMonthlyContribution,
              0,
            ),
            nonNegNum(
              row.post_retire_monthly_expense ?? row.postRetireMonthlyExpense,
              40000,
            ),
            clampRate(row.inflation_rate_pct ?? row.inflationRatePct, 2.0),
            clampRate(row.cash_return_pct ?? row.cashReturnPct, 1.5),
            clampRate(row.invest_pre_return_pct ?? row.investPreReturnPct, 6.5),
            clampRate(
              row.invest_post_return_pct ?? row.investPostReturnPct,
              4.5,
            ),
            (row.display_mode ?? row.displayMode) === "nominal"
              ? "nominal"
              : "real",
            (() => {
              const mode = row.target_mode ?? row.targetMode;
              return mode === "passive_income" || mode === "final_asset"
                ? mode
                : "living_expense";
            })(),
            (() => {
              const n = Number(row.swr_pct ?? row.swrPct);
              return Number.isFinite(n) ? Math.min(20, Math.max(0.5, n)) : 4.0;
            })(),
            row.deduct_pensions_from_target === true ||
              row.deduct_pensions_from_target === 1 ||
              row.deductPensionsFromTarget === true ||
              row.deductPensionsFromTarget === 1
              ? 1
              : 0,
            nonNegNum(
              row.target_monthly_passive_income_twd ??
                row.targetMonthlyPassiveIncomeTwd,
              60000,
            ),
            nonNegNum(
              row.target_final_asset_twd ?? row.targetFinalAssetTwd,
              10000000,
            ),
            (row.final_asset_checkpoint ?? row.finalAssetCheckpoint) ===
              "retirement_age"
              ? "retirement_age"
              : "life_expectancy",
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
              row.linked_book_ids_json ??
                row.linked_book_ids ??
                row.linkedBookIds,
              "[]",
            ),
            toJsonText(
              row.labor_insurance_json ??
                row.labor_insurance ??
                row.laborInsurance,
              "{}",
            ),
            toJsonText(
              row.labor_pension_json ?? row.labor_pension ?? row.laborPension,
              "{}",
            ),
            toJsonText(
              row.national_pension_json ??
                row.national_pension ??
                row.nationalPension,
              "{}",
            ),
            row.updated_at,
            row.is_deleted ? 1 : 0,
          ),
      );
      ctx.processedCount++;
    }
  }

  if (Array.isArray(changes.retirementExternalAssets)) {
    for (const row of changes.retirementExternalAssets as ChangeRow[]) {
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

  if (Array.isArray(changes.retirementCashflowEvents)) {
    for (const row of changes.retirementCashflowEvents as ChangeRow[]) {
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
}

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
