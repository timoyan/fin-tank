/**
 * Read-only retirement summary aggregator for chat reads
 * (parity with apps/web/src/features/retirement-plan).
 */
import currency from "currency.js";
import { listFundingLocations } from "#fn/mcp/catalog";
import {
  currentTaipeiMonth,
  type ExchangeRatesMap,
  loadExchangeRates,
  toTwd,
} from "#fn/mcp/projections";
import {
  type DomainLoan,
  type DomainRetirementCashflowEvent,
  listInstruments,
  listLoansWithRates,
  listPositions,
  listRetirementDomain,
} from "#fn/personalDomain";
import {
  isClosedBookStatus,
  type SharedBookRow,
  type SharedCapitalEvent,
  sharedMemberEquityTwd,
} from "#fn/sharedEquity";
import {
  clamp,
  isMissingRate,
  numOr,
  roundMoney,
  roundOneDecimal,
} from "./shared";

interface LaborInsuranceCfg {
  enabled: boolean;
  accumulatedYears: number;
  futureContributeYears: number;
  avgMonthlySalary: number;
  claimAge: number;
  haircutPct: number;
  manualMonthlyOverride: number | null;
}

interface LaborPensionCfg {
  enabled: boolean;
  currentBalance: number;
  monthlySalary: number;
  employerRatePct: number;
  voluntaryRatePct: number;
  futureContributeYears: number;
  expectedReturnPct: number;
  payoutMode: "monthly" | "lump_sum";
  claimAge: number;
  annuityYears: number;
  manualMonthlyOverride: number | null;
}

interface NationalPensionCfg {
  enabled: boolean;
  accumulatedYears: number;
  futureContributeYears: number;
  monthlyInsuredBase: number;
  formulaMode: "auto" | "A" | "B";
  formulaASupplement: number;
  claimAge: number;
  manualMonthlyOverride: number | null;
}

function parseLaborInsurance(raw: Record<string, unknown>): LaborInsuranceCfg {
  const ov = raw.manualMonthlyOverride;
  return {
    enabled: Boolean(raw.enabled),
    accumulatedYears: numOr(raw.accumulatedYears, 0),
    futureContributeYears: numOr(raw.futureContributeYears, 0),
    avgMonthlySalary: numOr(raw.avgMonthlySalary, 0),
    claimAge: numOr(raw.claimAge, 65),
    haircutPct: raw.haircutPct === undefined ? 100 : numOr(raw.haircutPct, 100),
    manualMonthlyOverride:
      typeof ov === "number" && Number.isFinite(ov) ? ov : null,
  };
}

function parseLaborPension(raw: Record<string, unknown>): LaborPensionCfg {
  const ov = raw.manualMonthlyOverride;
  return {
    enabled: Boolean(raw.enabled),
    currentBalance: numOr(raw.currentBalance, 0),
    monthlySalary: numOr(raw.monthlySalary, 0),
    employerRatePct: numOr(raw.employerRatePct, 0),
    voluntaryRatePct: numOr(raw.voluntaryRatePct, 0),
    futureContributeYears: numOr(raw.futureContributeYears, 0),
    expectedReturnPct: numOr(raw.expectedReturnPct, 0),
    payoutMode: raw.payoutMode === "lump_sum" ? "lump_sum" : "monthly",
    claimAge: numOr(raw.claimAge, 60),
    annuityYears: numOr(raw.annuityYears, 20),
    manualMonthlyOverride:
      typeof ov === "number" && Number.isFinite(ov) ? ov : null,
  };
}

function parseNationalPension(
  raw: Record<string, unknown>,
): NationalPensionCfg {
  const ov = raw.manualMonthlyOverride;
  const fm = raw.formulaMode;
  return {
    enabled: Boolean(raw.enabled),
    accumulatedYears: numOr(raw.accumulatedYears, 0),
    futureContributeYears: numOr(raw.futureContributeYears, 0),
    monthlyInsuredBase: numOr(raw.monthlyInsuredBase, 0),
    formulaMode: fm === "A" || fm === "B" ? fm : "auto",
    formulaASupplement: numOr(raw.formulaASupplement, 0),
    claimAge: numOr(raw.claimAge, 65),
    manualMonthlyOverride:
      typeof ov === "number" && Number.isFinite(ov) ? ov : null,
  };
}

function calcLaborInsuranceMonthly(cfg: LaborInsuranceCfg): number {
  if (!cfg.enabled) return 0;
  const effectiveYears = Math.max(
    0,
    cfg.accumulatedYears + cfg.futureContributeYears,
  );
  const deltaYears = clamp((cfg.claimAge || 65) - 65, -5, 5);
  const adjustmentFactor = 1 + deltaYears * 0.04;
  const haircutFactor = clamp(cfg.haircutPct / 100, 0, 1);
  const formulaMonthly = Math.round(
    Math.max(0, cfg.avgMonthlySalary) *
      effectiveYears *
      0.0155 *
      adjustmentFactor *
      haircutFactor,
  );
  return cfg.manualMonthlyOverride !== null
    ? Math.max(0, Math.round(cfg.manualMonthlyOverride))
    : formulaMonthly;
}

function calcLaborPension(
  cfg: LaborPensionCfg,
  currentAge: number,
): { monthlyAmount: number; lumpSumAmount: number; claimAge: number } {
  if (!cfg.enabled) {
    return { monthlyAmount: 0, lumpSumAmount: 0, claimAge: cfg.claimAge };
  }
  const claimAge = Math.max(60, Math.round(cfg.claimAge || 60));
  const yearsUntilClaim = Math.max(0, claimAge - Math.round(currentAge));
  const r = cfg.expectedReturnPct / 100;
  const contribRate = clamp(
    (cfg.employerRatePct + cfg.voluntaryRatePct) / 100,
    0,
    1,
  );
  const annualContrib = Math.max(0, cfg.monthlySalary) * contribRate * 12;

  let balance = Math.max(0, cfg.currentBalance);
  for (let i = 0; i < yearsUntilClaim; i += 1) {
    const contrib = i < cfg.futureContributeYears ? annualContrib : 0;
    balance = (balance + contrib) * (1 + r);
  }
  const projectedBalance = Math.max(0, Math.round(balance));

  if (cfg.payoutMode === "lump_sum") {
    return {
      monthlyAmount: 0,
      lumpSumAmount:
        cfg.manualMonthlyOverride !== null
          ? Math.max(0, Math.round(cfg.manualMonthlyOverride))
          : projectedBalance,
      claimAge,
    };
  }

  const annuityYears = Math.max(1, cfg.annuityYears || 20);
  const formulaMonthly = Math.round(projectedBalance / (annuityYears * 12));
  return {
    monthlyAmount:
      cfg.manualMonthlyOverride !== null
        ? Math.max(0, Math.round(cfg.manualMonthlyOverride))
        : formulaMonthly,
    lumpSumAmount: 0,
    claimAge,
  };
}

function calcNationalPension(
  cfg: NationalPensionCfg,
  laborCfg: LaborInsuranceCfg,
): {
  monthlyAmount: number;
  combined15YearEligibleHint: boolean;
  formulaLockedToBByLaborInsurance: boolean;
} {
  if (!cfg.enabled) {
    return {
      monthlyAmount: 0,
      combined15YearEligibleHint: false,
      formulaLockedToBByLaborInsurance: false,
    };
  }
  const effectiveYears = Math.max(
    0,
    cfg.accumulatedYears + cfg.futureContributeYears,
  );
  const insuredBase = Math.max(0, cfg.monthlyInsuredBase);
  const supplement = Math.max(0, cfg.formulaASupplement);

  const formulaAMonthly = Math.round(
    insuredBase * effectiveYears * 0.0065 + supplement,
  );
  const formulaBMonthly = Math.round(insuredBase * effectiveYears * 0.013);

  const laborEnabled = Boolean(laborCfg.enabled);
  const laborYears = laborEnabled
    ? Math.max(0, laborCfg.accumulatedYears + laborCfg.futureContributeYears)
    : 0;
  const combinedYears = laborYears + effectiveYears;
  const combined15YearEligibleHint =
    effectiveYears > 0 &&
    laborEnabled &&
    laborYears < 15 &&
    combinedYears >= 15;

  let effectiveFormula: "A" | "B";
  if (laborEnabled) {
    effectiveFormula = "B";
  } else if (cfg.formulaMode === "A") {
    effectiveFormula = "A";
  } else if (cfg.formulaMode === "B") {
    effectiveFormula = "B";
  } else {
    effectiveFormula = formulaAMonthly >= formulaBMonthly ? "A" : "B";
  }

  const formulaResult =
    effectiveFormula === "B" ? formulaBMonthly : formulaAMonthly;
  return {
    monthlyAmount:
      cfg.manualMonthlyOverride !== null
        ? Math.max(0, Math.round(cfg.manualMonthlyOverride))
        : formulaResult,
    combined15YearEligibleHint,
    formulaLockedToBByLaborInsurance: laborEnabled,
  };
}

function parseYearMonth(
  ymd: string | null | undefined,
): { year: number; month: number } | null {
  if (!ymd || typeof ymd !== "string") return null;
  const match = /^(\d{4})-(\d{2})/.exec(ymd.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    month < 1 ||
    month > 12
  ) {
    return null;
  }
  return { year, month };
}

function buildYearlyLoanPayments(
  loans: ReadonlyArray<DomainLoan>,
  rates: ExchangeRatesMap,
  currentYear: number,
  currentMonth: number,
  maxYear: number,
): Record<number, number> {
  const startMonth = clamp(Math.round(currentMonth), 1, 12);
  const yearly: Record<number, number> = {};

  for (const loan of loans) {
    if (loan.is_deleted === 1) continue;
    if (loan.status === "paid_off" || loan.balance <= 0) continue;

    const ccy = loan.currency || "TWD";
    const monthlyPaymentTwd = toTwd(loan.payment_amount || 0, ccy, rates);
    const balanceTwd = toTwd(loan.balance || 0, ccy, rates);
    if (!(monthlyPaymentTwd > 0)) continue;

    let parsedEnd = parseYearMonth(loan.end_date);
    if (!parsedEnd && balanceTwd > 0) {
      const estMonths = Math.max(1, Math.ceil(balanceTwd / monthlyPaymentTwd));
      const totalMonths = currentYear * 12 + (startMonth - 1) + estMonths - 1;
      parsedEnd = {
        year: Math.floor(totalMonths / 12),
        month: (totalMonths % 12) + 1,
      };
    }
    if (!parsedEnd) continue;
    if (
      parsedEnd.year < currentYear ||
      (parsedEnd.year === currentYear && parsedEnd.month < startMonth)
    ) {
      continue;
    }

    const endLoopYear = Math.min(maxYear, parsedEnd.year);
    for (let y = currentYear; y <= endLoopYear; y += 1) {
      const fromM = y === currentYear ? startMonth : 1;
      const toM = y === parsedEnd.year ? parsedEnd.month : 12;
      const monthsPaid = Math.max(0, toM - fromM + 1);
      if (monthsPaid > 0) {
        yearly[y] = (yearly[y] || 0) + monthsPaid * monthlyPaymentTwd;
      }
    }
  }
  return yearly;
}

function eventAnnualAmountNominal(
  ev: DomainRetirementCashflowEvent,
  age: number,
  deflator: number,
): number {
  if (ev.is_deleted === 1 || !(ev.amount_twd > 0)) return 0;
  if (ev.frequency === "one_time") {
    if (age !== ev.start_age) return 0;
  } else {
    if (age < ev.start_age) return 0;
    if (ev.end_age !== null && age > ev.end_age) return 0;
  }
  const baseAnnual =
    ev.frequency === "monthly" ? ev.amount_twd * 12 : ev.amount_twd;
  const indexed = ev.adjust_for_inflation ? baseAnnual * deflator : baseAnnual;
  return ev.direction === "inflow" ? indexed : -indexed;
}

export type RetirementSummaryDigest =
  | { configured: false; message: string }
  | {
      configured: true;
      current_age: number;
      target_retirement_age: number;
      life_expectancy_age: number;
      target_mode: string;
      swr_pct: number;
      deduct_pensions_from_target: boolean;
      liquid_pool_twd: number;
      current_pool_twd: number;
      pool_breakdown_twd: {
        selected_tanks_twd: number;
        selected_instruments_twd: number;
        selected_books_twd: number;
        external_assets_twd: number;
        labor_pension_balance_twd: number;
      };
      fire_target_twd: number;
      fire_progress_pct: number;
      pre_retire_monthly_contribution_twd: number;
      post_retire_monthly_expense_twd: number;
      total_monthly_pension_twd: number;
      pension_breakdown_twd: {
        labor_insurance_monthly_twd: number;
        labor_pension_monthly_twd: number;
        national_pension_monthly_twd: number;
      };
      external_asset_count: number;
      cashflow_event_count: number;
      missing_rate_currencies?: string[];
    };

type RetirementPlanRow = Awaited<
  ReturnType<typeof listRetirementDomain>
>["retirementPlans"][number];
type ExternalAssetRow = Awaited<
  ReturnType<typeof listRetirementDomain>
>["retirementExternalAssets"][number];
type FundingLocationRow = Awaited<
  ReturnType<typeof listFundingLocations>
>[number];
type InstrumentRow = Awaited<ReturnType<typeof listInstruments>>[number];
type PositionRow = Awaited<ReturnType<typeof listPositions>>[number];

function sumSelectedTanksTwd(
  tanks: ReadonlyArray<FundingLocationRow>,
  tankIdSet: ReadonlySet<string>,
  rates: ExchangeRatesMap,
  missingSet: Set<string>,
): ReturnType<typeof currency> {
  let total = currency(0);
  for (const t of tanks) {
    if (t.kind === "credit_card") continue;
    if (!tankIdSet.has(t.id)) continue;
    if (isMissingRate(t.currency, rates)) missingSet.add(t.currency);
    total = total.add(toTwd(t.balance_native, t.currency, rates));
  }
  return total;
}

function sumSelectedInstrumentsTwd(
  instruments: ReadonlyArray<InstrumentRow>,
  positions: ReadonlyArray<PositionRow>,
  instIdSet: ReadonlySet<string>,
  rates: ExchangeRatesMap,
  missingSet: Set<string>,
): ReturnType<typeof currency> {
  const instMap = new Map<string, InstrumentRow>();
  for (const inst of instruments) {
    if (inst.is_deleted === 1) continue;
    instMap.set(inst.id, inst);
  }
  const instMarketNative = new Map<string, number>();
  for (const pos of positions) {
    if (pos.is_deleted === 1) continue;
    const inst = instMap.get(pos.instrument_id);
    if (!inst) continue;
    const native = currency(pos.quantity).multiply(inst.last_price).value;
    if (pos.quantity <= 0 && native === 0) continue;
    instMarketNative.set(
      inst.id,
      currency(instMarketNative.get(inst.id) ?? 0).add(native).value,
    );
  }
  let total = currency(0);
  for (const [instId, native] of instMarketNative) {
    if (!instIdSet.has(instId)) continue;
    const inst = instMap.get(instId);
    if (!inst) continue;
    const ccy = inst.currency || "TWD";
    if (isMissingRate(ccy, rates)) missingSet.add(ccy);
    total = total.add(toTwd(native, ccy, rates));
  }
  return total;
}

function sumSelectedBooksTwd(
  bookRows: ReadonlyArray<SharedBookRow>,
  capEvents: ReadonlyArray<SharedCapitalEvent>,
  bookIdSet: ReadonlySet<string>,
  userId: string,
  rates: ExchangeRatesMap,
  missingSet: Set<string>,
): ReturnType<typeof currency> {
  let total = currency(0);
  for (const book of bookRows) {
    if (book.is_deleted === 1 || isClosedBookStatus(book.status)) continue;
    if (!bookIdSet.has(book.id)) continue;
    const ccy = book.currency || "TWD";
    if (isMissingRate(ccy, rates)) missingSet.add(ccy);
    const equity = sharedMemberEquityTwd(
      [book],
      new Set([book.id]),
      capEvents,
      userId,
      rates,
    );
    total = total.add(equity);
  }
  return total;
}

function computeFireTarget(
  plan: RetirementPlanRow,
  totalMonthlyPensionTwd: number,
): {
  targetMode: "final_asset" | "passive_income" | "living_expense";
  swrPct: number;
  deductPensionsFromTarget: boolean;
  fireTargetTwd: number;
  pensionFullyCoversTarget: boolean;
} {
  const targetMode =
    plan.target_mode === "passive_income" || plan.target_mode === "final_asset"
      ? plan.target_mode
      : "living_expense";
  const swrPct = clamp(numOr(plan.swr_pct, 4.0), 0.5, 20);
  const deductPensionsFromTarget = Boolean(plan.deduct_pensions_from_target);

  if (targetMode === "final_asset") {
    return {
      targetMode,
      swrPct,
      deductPensionsFromTarget,
      fireTargetTwd: Math.max(0, Math.round(plan.target_final_asset_twd || 0)),
      pensionFullyCoversTarget: false,
    };
  }
  const basis =
    targetMode === "passive_income"
      ? Math.max(0, plan.target_monthly_passive_income_twd || 0)
      : Math.max(0, plan.post_retire_monthly_expense || 0);
  const gap = deductPensionsFromTarget
    ? Math.max(0, basis - totalMonthlyPensionTwd)
    : basis;
  const pensionFullyCoversTarget =
    deductPensionsFromTarget && basis > 0 && gap === 0;
  return {
    targetMode,
    swrPct,
    deductPensionsFromTarget,
    fireTargetTwd: Math.max(0, Math.round(gap * 12 * (100 / swrPct))),
    pensionFullyCoversTarget,
  };
}

interface ProjectionBuckets {
  cashBucket: number;
  investBucket: number;
  externalBuckets: Array<{ value: number; rate: number }>;
  deficit: number;
}

function withdrawFromBuckets(buckets: ProjectionBuckets, amount: number): void {
  let remaining = amount;
  if (buckets.cashBucket > 0) {
    const take = Math.min(buckets.cashBucket, remaining);
    buckets.cashBucket -= take;
    remaining -= take;
  }
  if (remaining > 0 && buckets.investBucket > 0) {
    const take = Math.min(buckets.investBucket, remaining);
    buckets.investBucket -= take;
    remaining -= take;
  }
  if (remaining > 0) {
    for (const ext of buckets.externalBuckets) {
      if (ext.value > 0 && remaining > 0) {
        const take = Math.min(ext.value, remaining);
        ext.value -= take;
        remaining -= take;
      }
    }
  }
  if (remaining > 0) buckets.deficit += remaining;
}

function applyAnnualCashflow(
  buckets: ProjectionBuckets,
  params: {
    age: number;
    phase: "accumulation" | "retirement";
    deflatorStart: number;
    loanPayment: number;
    plan: RetirementPlanRow;
    laborCfg: LaborInsuranceCfg;
    laborMonthly: number;
    laborPensionCfg: LaborPensionCfg;
    laborPensionRes: {
      monthlyAmount: number;
      lumpSumAmount: number;
      claimAge: number;
    };
    nationalCfg: NationalPensionCfg;
    nationalMonthly: number;
    activeEvents: ReadonlyArray<DomainRetirementCashflowEvent>;
    cashRate: number;
    investRate: number;
  },
): number {
  const {
    age,
    phase,
    deflatorStart,
    loanPayment,
    plan,
    laborCfg,
    laborMonthly,
    laborPensionCfg,
    laborPensionRes,
    nationalCfg,
    nationalMonthly,
    activeEvents,
    cashRate,
    investRate,
  } = params;
  const contribution =
    phase === "accumulation" ? plan.pre_retire_monthly_contribution * 12 : 0;
  const livingExpense =
    phase === "retirement"
      ? plan.post_retire_monthly_expense * 12 * deflatorStart
      : 0;

  let pensionMonthlyAtAge = 0;
  if (laborCfg.enabled && age >= laborCfg.claimAge) {
    pensionMonthlyAtAge += laborMonthly;
  }
  if (
    laborPensionCfg.enabled &&
    laborPensionCfg.payoutMode === "monthly" &&
    age >= laborPensionRes.claimAge
  ) {
    pensionMonthlyAtAge += laborPensionRes.monthlyAmount;
  }
  if (nationalCfg.enabled && age >= nationalCfg.claimAge) {
    pensionMonthlyAtAge += nationalMonthly;
  }
  const pensionIncome = pensionMonthlyAtAge * 12;
  const lumpSumInflow =
    laborPensionCfg.enabled &&
    laborPensionCfg.payoutMode === "lump_sum" &&
    age === laborPensionRes.claimAge
      ? laborPensionRes.lumpSumAmount
      : 0;

  let milestoneNet = 0;
  for (const ev of activeEvents) {
    milestoneNet += eventAnnualAmountNominal(ev, age, deflatorStart);
  }

  buckets.investBucket += contribution + lumpSumInflow;
  const netFlow = pensionIncome + milestoneNet - livingExpense - loanPayment;
  if (netFlow >= 0) {
    if (buckets.deficit > 0) {
      const pay = Math.min(buckets.deficit, netFlow);
      buckets.deficit -= pay;
      buckets.investBucket += netFlow - pay;
    } else {
      buckets.investBucket += netFlow;
    }
  } else {
    withdrawFromBuckets(buckets, -netFlow);
  }

  const cashGain = buckets.cashBucket > 0 ? buckets.cashBucket * cashRate : 0;
  const investGain =
    buckets.investBucket > 0 ? buckets.investBucket * investRate : 0;
  for (const ext of buckets.externalBuckets) {
    if (ext.value > 0) ext.value += ext.value * ext.rate;
  }
  buckets.cashBucket += cashGain;
  buckets.investBucket += investGain;

  let extSum = 0;
  for (const ext of buckets.externalBuckets) extSum += ext.value;
  return buckets.cashBucket + buckets.investBucket + extSum - buckets.deficit;
}

function projectFinalAssetCheckpoint(params: {
  plan: RetirementPlanRow;
  loans: ReadonlyArray<DomainLoan>;
  rates: ExchangeRatesMap;
  currentYear: number;
  currentMonth: number;
  currentAge: number;
  endAge: number;
  initialCashBucket: number;
  initialInvestBucket: number;
  activeExternal: ReadonlyArray<ExternalAssetRow>;
  activeEvents: ReadonlyArray<DomainRetirementCashflowEvent>;
  laborCfg: LaborInsuranceCfg;
  laborMonthly: number;
  laborPensionCfg: LaborPensionCfg;
  laborPensionRes: {
    monthlyAmount: number;
    lumpSumAmount: number;
    claimAge: number;
  };
  nationalCfg: NationalPensionCfg;
  nationalMonthly: number;
}): number {
  const {
    plan,
    loans,
    rates,
    currentYear,
    currentMonth,
    currentAge,
    endAge,
    initialCashBucket,
    initialInvestBucket,
    activeExternal,
    activeEvents,
    laborCfg,
    laborMonthly,
    laborPensionCfg,
    laborPensionRes,
    nationalCfg,
    nationalMonthly,
  } = params;
  const inflationRate = (plan.inflation_rate_pct || 0) / 100;
  const cashRate = (plan.cash_return_pct || 0) / 100;
  const investPreRate = (plan.invest_pre_return_pct || 0) / 100;
  const investPostRate = (plan.invest_post_return_pct || 0) / 100;
  const maxYear = currentYear + (endAge - currentAge);
  const loanPayments = buildYearlyLoanPayments(
    loans,
    rates,
    currentYear,
    currentMonth,
    maxYear,
  );

  const buckets: ProjectionBuckets = {
    cashBucket: Math.max(0, initialCashBucket),
    investBucket: initialInvestBucket,
    externalBuckets: activeExternal.map((a) => ({
      value: a.current_value_twd || 0,
      rate: (a.expected_return_pct || 0) / 100,
    })),
    deficit: initialCashBucket < 0 ? -initialCashBucket : 0,
  };

  let retirementCheckpointValue: number | null = null;
  let lastValue = 0;
  let firstValue = 0;

  for (let age = currentAge; age <= endAge; age += 1) {
    const t = age - currentAge;
    const deflatorStart = (1 + inflationRate) ** t;
    const deflatorEnd = (1 + inflationRate) ** (t + 1);
    const phase =
      age < plan.target_retirement_age ? "accumulation" : "retirement";
    const endNominal = applyAnnualCashflow(buckets, {
      age,
      phase,
      deflatorStart,
      loanPayment: loanPayments[currentYear + t] || 0,
      plan,
      laborCfg,
      laborMonthly,
      laborPensionCfg,
      laborPensionRes,
      nationalCfg,
      nationalMonthly,
      activeEvents,
      cashRate,
      investRate: phase === "accumulation" ? investPreRate : investPostRate,
    });
    const metric =
      plan.display_mode === "real" ? endNominal / deflatorEnd : endNominal;
    if (age === currentAge) firstValue = metric;
    if (age === plan.target_retirement_age) retirementCheckpointValue = metric;
    lastValue = metric;
  }

  return Math.round(
    plan.final_asset_checkpoint === "retirement_age"
      ? (retirementCheckpointValue ?? firstValue)
      : lastValue,
  );
}

export async function readRetirementSummary(
  db: D1Database,
  userId: string,
  nowMs: number = Date.now(),
): Promise<RetirementSummaryDigest> {
  const retirement = await listRetirementDomain(db, userId);
  const plan = retirement.retirementPlans.find((p) => p.is_deleted !== 1);
  if (!plan) {
    return {
      configured: false,
      message: "尚未建立個人退休規劃，可前往退休規劃頁面（/retirement）設定。",
    };
  }

  const rates = await loadExchangeRates(db);
  const [tanks, instruments, positions, loansPayload, booksRes, eventsRes] =
    await Promise.all([
      listFundingLocations(db, userId, rates),
      listInstruments(db, userId),
      listPositions(db, userId),
      listLoansWithRates(db, userId),
      db
        .prepare(
          `SELECT b.id, b.currency, b.is_deleted, b.status
           FROM portfolio_books b
           INNER JOIN portfolio_members m ON m.book_id = b.id AND m.user_id = ?
           WHERE b.is_deleted = 0`,
        )
        .bind(userId)
        .all<SharedBookRow>(),
      db
        .prepare(
          `SELECT book_id, member_user_id, kind, amount, is_deleted
           FROM portfolio_capital_events
           WHERE member_user_id = ? AND is_deleted = 0`,
        )
        .bind(userId)
        .all<SharedCapitalEvent>(),
    ]);

  const missingSet = new Set<string>();
  const selectedTanksTwd = sumSelectedTanksTwd(
    tanks,
    new Set(plan.linked_funding_ids),
    rates,
    missingSet,
  );
  const selectedInstrumentsTwd = sumSelectedInstrumentsTwd(
    instruments,
    positions,
    new Set(plan.linked_instrument_ids),
    rates,
    missingSet,
  );
  const selectedBooksTwd = sumSelectedBooksTwd(
    booksRes.results || [],
    eventsRes.results || [],
    new Set(plan.linked_book_ids),
    userId,
    rates,
    missingSet,
  );

  const activeExternal = retirement.retirementExternalAssets.filter(
    (a) => a.is_deleted !== 1,
  );
  let externalAssetsTwd = currency(0);
  for (const ext of activeExternal) {
    externalAssetsTwd = externalAssetsTwd.add(ext.current_value_twd || 0);
  }
  const activeEvents = retirement.retirementCashflowEvents.filter(
    (e) => e.is_deleted !== 1,
  );
  const liquidPoolTwd = selectedTanksTwd
    .add(selectedInstrumentsTwd)
    .add(selectedBooksTwd)
    .add(externalAssetsTwd).value;

  const currentYm = currentTaipeiMonth(nowMs);
  const currentYear = Number(currentYm.slice(0, 4));
  const currentMonth = Number(currentYm.slice(5, 7));
  const currentAge = Math.max(0, currentYear - plan.birth_year);
  const endAge = Math.max(currentAge, plan.life_expectancy_age);

  const laborCfg = parseLaborInsurance(plan.labor_insurance);
  const laborPensionCfg = parseLaborPension(plan.labor_pension);
  const nationalCfg = parseNationalPension(plan.national_pension);
  const laborMonthly = calcLaborInsuranceMonthly(laborCfg);
  const laborPensionRes = calcLaborPension(laborPensionCfg, currentAge);
  const nationalRes = calcNationalPension(nationalCfg, laborCfg);

  const laborPensionMonthly =
    laborPensionCfg.payoutMode === "monthly"
      ? laborPensionRes.monthlyAmount
      : 0;
  const totalMonthlyPensionTwd =
    laborMonthly + laborPensionMonthly + nationalRes.monthlyAmount;
  const laborPensionBalanceTwd = laborPensionCfg.enabled
    ? Math.max(0, laborPensionCfg.currentBalance)
    : 0;
  const currentPoolTwd = currency(liquidPoolTwd).add(
    laborPensionBalanceTwd,
  ).value;

  const {
    targetMode,
    swrPct,
    deductPensionsFromTarget,
    fireTargetTwd,
    pensionFullyCoversTarget,
  } = computeFireTarget(plan, totalMonthlyPensionTwd);

  let fireProgressPct = 100;
  if (targetMode === "final_asset" && fireTargetTwd > 0) {
    const checkpointProjected = projectFinalAssetCheckpoint({
      plan,
      loans: loansPayload.loans,
      rates,
      currentYear,
      currentMonth,
      currentAge,
      endAge,
      initialCashBucket: selectedTanksTwd.value,
      initialInvestBucket: selectedInstrumentsTwd.add(selectedBooksTwd).value,
      activeExternal,
      activeEvents,
      laborCfg,
      laborMonthly,
      laborPensionCfg,
      laborPensionRes,
      nationalCfg,
      nationalMonthly: nationalRes.monthlyAmount,
    });
    fireProgressPct = Math.max(
      0,
      roundOneDecimal((checkpointProjected / fireTargetTwd) * 100),
    );
  } else if (
    targetMode !== "final_asset" &&
    fireTargetTwd > 0 &&
    !pensionFullyCoversTarget
  ) {
    fireProgressPct = Math.max(
      0,
      roundOneDecimal((liquidPoolTwd / fireTargetTwd) * 100),
    );
  }

  return {
    configured: true,
    current_age: currentAge,
    target_retirement_age: plan.target_retirement_age,
    life_expectancy_age: plan.life_expectancy_age,
    target_mode: targetMode,
    swr_pct: swrPct,
    deduct_pensions_from_target: deductPensionsFromTarget,
    liquid_pool_twd: roundMoney(liquidPoolTwd),
    current_pool_twd: roundMoney(currentPoolTwd),
    pool_breakdown_twd: {
      selected_tanks_twd: roundMoney(selectedTanksTwd.value),
      selected_instruments_twd: roundMoney(selectedInstrumentsTwd.value),
      selected_books_twd: roundMoney(selectedBooksTwd.value),
      external_assets_twd: roundMoney(externalAssetsTwd.value),
      labor_pension_balance_twd: roundMoney(laborPensionBalanceTwd),
    },
    fire_target_twd: fireTargetTwd,
    fire_progress_pct: fireProgressPct,
    pre_retire_monthly_contribution_twd: roundMoney(
      plan.pre_retire_monthly_contribution,
    ),
    post_retire_monthly_expense_twd: roundMoney(
      plan.post_retire_monthly_expense,
    ),
    total_monthly_pension_twd: roundMoney(totalMonthlyPensionTwd),
    pension_breakdown_twd: {
      labor_insurance_monthly_twd: roundMoney(laborMonthly),
      labor_pension_monthly_twd: roundMoney(laborPensionMonthly),
      national_pension_monthly_twd: roundMoney(nationalRes.monthlyAmount),
    },
    external_asset_count: activeExternal.length,
    cashflow_event_count: activeEvents.length,
    ...(missingSet.size > 0
      ? { missing_rate_currencies: [...missingSet].sort() }
      : {}),
  };
}
