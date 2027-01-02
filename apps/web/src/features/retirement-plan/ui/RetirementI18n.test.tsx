// @vitest-environment jsdom
import { act, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { i18n } from "@/shared/i18n";
import { createDefaultRetirementPlan } from "@/shared/model/finance/types";
import { RetirementCollapsibleSection } from "./RetirementCollapsibleSection";
import { RetirementCoreInputsCard } from "./RetirementCoreInputsCard";
import { RetirementTrajectoryChart } from "./RetirementTrajectoryChart";
import { RetirementVerdictBanner } from "./RetirementVerdictBanner";
import { RetirementYearTable } from "./RetirementYearTable";
import { TaiwanPensionsSection } from "./TaiwanPensionsSection";

describe("Retirement i18n", () => {
  it("renders verdict, core inputs, collapsible, pensions, chart, and table in en and zh-TW", async () => {
    const plan = createDefaultRetirementPlan(0);
    plan.labor_insurance.enabled = true;
    plan.national_pension.enabled = true;

    const sampleRows = [
      {
        age: 35,
        year: 2026,
        phase: "accumulation" as const,
        startTotalNominal: 1000000,
        startTotalReal: 1000000,
        contributionNominal: 360000,
        contributionReal: 360000,
        pensionIncomeNominal: 0,
        pensionIncomeReal: 0,
        lumpSumInflowNominal: 0,
        lumpSumInflowReal: 0,
        milestoneNetNominal: 0,
        milestoneNetReal: 0,
        livingExpenseNominal: 0,
        livingExpenseReal: 0,
        loanPaymentNominal: 0,
        loanPaymentReal: 0,
        investmentReturnNominal: 60000,
        investmentReturnReal: 60000,
        endTotalNominal: 1420000,
        endTotalReal: 1420000,
        isDepleted: false,
        markers: ["retire" as const],
      },
    ];

    const liResult = {
      enabled: true,
      effectiveYears: 30,
      adjustmentFactor: 1,
      formulaMonthly: 20000,
      monthlyAmount: 20000,
      isOverridden: false,
    };
    const lpResult = {
      enabled: true,
      projectedAccountBalanceAtClaim: 1920000,
      monthlyAmount: 8000,
      lumpSumAmount: 1920000,
      payoutMode: "monthly" as const,
      claimAge: 65,
      isOverridden: false,
    };
    const npResult = {
      enabled: true,
      effectiveYears: 10,
      formulaAMonthly: 5000,
      formulaBMonthly: 3500,
      effectiveFormula: "B" as const,
      formulaLockedToBByLaborInsurance: true,
      combined15YearEligibleHint: false,
      combinedYears: 20,
      monthlyAmount: 3500,
      isOverridden: false,
    };

    const verdict = {
      tone: "positive" as const,
      variant: "living_on_track" as const,
      params: {
        retireAge: 60,
        lifeExpectancyAge: 90,
        achievableAge: 55,
        endingTwd: 9000000,
      },
      showQuickStartGuide: true,
    };

    await i18n.changeLanguage("en");
    render(
      <>
        <RetirementVerdictBanner verdict={verdict} />
        <RetirementCoreInputsCard
          plan={plan}
          currentAge={36}
          currentYear={2026}
          onUpdatePlan={vi.fn()}
          onComputeSuggestedExpense={() => ({
            monthlyAverageTwd: 0,
            monthCount: 0,
            excludedLoanTotalTwd: 0,
          })}
        />
        <RetirementCollapsibleSection
          title="Taiwan Pensions"
          badge="Optional (Taiwan)"
          summary="2 enabled"
        >
          <div>inner</div>
        </RetirementCollapsibleSection>
        <TaiwanPensionsSection
          plan={plan}
          laborInsuranceResult={liResult}
          laborPensionResult={lpResult}
          nationalPensionResult={npResult}
          onUpdatePlan={vi.fn()}
        />
        <RetirementTrajectoryChart
          rows={sampleRows}
          fireTargetTwd={15000000}
          displayMode="real"
        />
        <RetirementYearTable rows={sampleRows} displayMode="real" />
      </>,
    );

    expect(screen.getByText("On Track")).toBeVisible();
    expect(screen.getByText("Core 4 Inputs")).toBeVisible();
    expect(screen.getByText("Optional (Taiwan)")).toBeVisible();
    expect(
      screen.getByText(
        "Labor Insurance Pension (Formula B: Salary × Years × 1.55%)",
      ),
    ).toBeVisible();
    expect(screen.getByText(/restricted to Formula B/)).toBeVisible();
    expect(
      screen.getByRole("heading", {
        name: /Projected Asset Trajectory \(Real/,
      }),
    ).toBeVisible();
    expect(screen.getByRole("button", { name: "Expand Table" })).toBeVisible();

    await act(async () => {
      await i18n.changeLanguage("zh-TW");
    });

    expect(screen.getByText("進度良好")).toBeVisible();
    expect(screen.getByText("核心 4 項設定")).toBeVisible();
    expect(
      screen.getByText("勞保老年年金（B 式：薪資 × 年資 × 1.55%）"),
    ).toBeVisible();
    expect(screen.getByText(/依法領取勞保年金者國保僅能採 B/)).toBeVisible();
    expect(
      screen.getByRole("heading", {
        name: "年度資產推估曲線（今日購買力）",
      }),
    ).toBeVisible();
    expect(screen.getByRole("button", { name: "展開明細表" })).toBeVisible();
  });
});
