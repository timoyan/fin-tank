import currency from "currency.js";
import type {
  CategoryItem,
  Loan,
  RetirementPlan,
} from "@/shared/model/finance/types";
import type {
  DualSavingsBreakdown,
  DualSavingsContext,
  GroupConfig,
  VoluntaryPensionSource,
} from "../report.types";
import { groupMonthTotal } from "./groupMonthTotal";
import type { PersonalInvestMonthRow } from "./personalInvestMonthStats";

export const INVESTMENT_REPORT_GROUP_NAME = "投資";
export const VOLUNTARY_PENSION_CATEGORY_KEYWORD = "勞退自提";

export const EMPTY_DUAL_SAVINGS_CONTEXT: DualSavingsContext = {
  mortgagePrincipalCategoryIds: new Set<string>(),
  voluntaryPensionCategoryIds: new Set<string>(),
  fallbackMonthlyVoluntaryPensionTwd: 0,
  investNetTwdByMonth: {},
};

export interface BuildDualSavingsContextInput {
  loans?: readonly Loan[];
  categories?: readonly CategoryItem[];
  retirementPlans?: readonly RetirementPlan[];
  investRows?: readonly PersonalInvestMonthRow[];
}

/**
 * Derive immutable dual-savings lookup context from existing personal loans,
 * categories, retirement plans, and personal invest-year rows.
 */
export function buildDualSavingsContext(
  input: BuildDualSavingsContextInput,
): DualSavingsContext {
  const mortgagePrincipalCategoryIds = new Set<string>();
  for (const loan of input.loans ?? []) {
    if (loan.is_deleted === 1) continue;
    if (loan.kind !== "mortgage") continue;
    const catId = loan.principal_category_id?.trim();
    if (catId) mortgagePrincipalCategoryIds.add(catId);
  }

  const voluntaryPensionCategoryIds = new Set<string>();
  for (const cat of input.categories ?? []) {
    if (cat.is_deleted === 1) continue;
    if (cat.name.trim().includes(VOLUNTARY_PENSION_CATEGORY_KEYWORD)) {
      voluntaryPensionCategoryIds.add(cat.id);
    }
  }

  let activePlan: RetirementPlan | null = null;
  for (const plan of input.retirementPlans ?? []) {
    if (plan.is_deleted === 1) continue;
    if (!activePlan || plan.updated_at > activePlan.updated_at) {
      activePlan = plan;
    }
  }

  let fallbackMonthlyVoluntaryPensionTwd = 0;
  if (
    activePlan?.labor_pension.enabled &&
    activePlan.labor_pension.voluntaryRatePct > 0 &&
    activePlan.labor_pension.monthlySalary > 0
  ) {
    fallbackMonthlyVoluntaryPensionTwd = currency(
      activePlan.labor_pension.monthlySalary,
    )
      .multiply(activePlan.labor_pension.voluntaryRatePct)
      .divide(100).value;
  }

  const investNetTwdByMonth: Record<string, number> = {};
  for (const row of input.investRows ?? []) {
    const monthNet = row.monthNet;
    if (!monthNet) continue;
    for (const [monthKey, val] of Object.entries(monthNet)) {
      if (typeof val !== "number" || !Number.isFinite(val)) continue;
      investNetTwdByMonth[monthKey] = currency(
        investNetTwdByMonth[monthKey] ?? 0,
      ).add(val).value;
    }
  }

  return {
    mortgagePrincipalCategoryIds,
    voluntaryPensionCategoryIds,
    fallbackMonthlyVoluntaryPensionTwd,
    investNetTwdByMonth,
  };
}

export interface ComputeDualSavingsMonthInput {
  groupsConfig: GroupConfig[];
  monthData: Record<string, number>;
  totalIncome: number;
  totalExpense: number;
  context?: DualSavingsContext;
  monthKey?: string;
}

export interface DualSavingsMonthResult {
  broadSavingsRate: number | null;
  liquiditySavingsRate: number | null;
  breakdown: DualSavingsBreakdown;
}

/**
 * Compute monthly dual savings rates and 4-component breakdown with denominator
 * calibration when voluntary labor pension is withheld from take-home salary.
 */
export function computeDualSavingsMonth(
  input: ComputeDualSavingsMonthInput,
): DualSavingsMonthResult {
  const ctx = input.context ?? EMPTY_DUAL_SAVINGS_CONTEXT;
  const liquiditySavingsTwd = currency(input.totalIncome).subtract(
    input.totalExpense,
  ).value;
  const investNetTwd = input.monthKey
    ? (ctx.investNetTwdByMonth[input.monthKey] ?? 0)
    : 0;
  const cashRetentionTwd =
    currency(liquiditySavingsTwd).subtract(investNetTwd).value;

  let mortgagePrincipalTwd = 0;
  let pensionDeductedFromIncome = 0;
  let pensionInExpense = 0;

  for (const group of input.groupsConfig) {
    if (group.groupName === INVESTMENT_REPORT_GROUP_NAME) continue;
    const groupTotal = groupMonthTotal(group, input.monthData);
    for (const sub of group.subGroups) {
      if (sub.isSummary) continue;
      const raw = input.monthData[sub.id] || 0;
      if (ctx.mortgagePrincipalCategoryIds.has(sub.id)) {
        mortgagePrincipalTwd = currency(mortgagePrincipalTwd).add(
          Math.max(0, -raw),
        ).value;
      }
      if (ctx.voluntaryPensionCategoryIds.has(sub.id)) {
        const amt = Math.max(0, -raw);
        if (groupTotal > 0) {
          pensionDeductedFromIncome = currency(pensionDeductedFromIncome).add(
            amt,
          ).value;
        } else {
          pensionInExpense = currency(pensionInExpense).add(amt).value;
        }
      }
    }
  }

  const txVoluntaryPension = currency(pensionDeductedFromIncome).add(
    pensionInExpense,
  ).value;

  let voluntaryPensionTwd = txVoluntaryPension;
  let voluntaryPensionSource: VoluntaryPensionSource =
    txVoluntaryPension > 0 ? "transaction" : "none";

  if (
    txVoluntaryPension === 0 &&
    input.totalIncome > 0 &&
    ctx.fallbackMonthlyVoluntaryPensionTwd > 0
  ) {
    voluntaryPensionTwd = ctx.fallbackMonthlyVoluntaryPensionTwd;
    pensionDeductedFromIncome = currency(pensionDeductedFromIncome).add(
      ctx.fallbackMonthlyVoluntaryPensionTwd,
    ).value;
    voluntaryPensionSource = "retirement_plan";
  }

  const broadSavingsTwd = currency(liquiditySavingsTwd)
    .add(mortgagePrincipalTwd)
    .add(voluntaryPensionTwd).value;

  const liquidityIncomeTwd = input.totalIncome;
  const broadIncomeTwd = currency(input.totalIncome).add(
    pensionDeductedFromIncome,
  ).value;

  const liquiditySavingsRate =
    liquidityIncomeTwd > 0
      ? (liquiditySavingsTwd / liquidityIncomeTwd) * 100
      : null;
  const broadSavingsRate =
    broadIncomeTwd > 0 ? (broadSavingsTwd / broadIncomeTwd) * 100 : null;

  return {
    broadSavingsRate,
    liquiditySavingsRate,
    breakdown: {
      liquiditySavingsTwd,
      cashRetentionTwd,
      investNetTwd,
      mortgagePrincipalTwd,
      voluntaryPensionTwd,
      voluntaryPensionSource,
      broadSavingsTwd,
      liquidityIncomeTwd,
      broadIncomeTwd,
    },
  };
}
