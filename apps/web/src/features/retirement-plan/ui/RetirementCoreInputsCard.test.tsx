/** @vitest-environment jsdom */
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { createDefaultRetirementPlan } from "@/shared/model/finance/types";
import { RetirementCoreInputsCard } from "./RetirementCoreInputsCard";
import { RetirementVerdictBanner } from "./RetirementVerdictBanner";

describe("RetirementVerdictBanner & RetirementCoreInputsCard", () => {
  it("renders verdict text and 3-step quick-start guide when flagged", () => {
    render(
      <RetirementVerdictBanner
        verdict={{
          tone: "warning",
          variant: "living_depletes",
          params: {
            retireAge: 60,
            lifeExpectancyAge: 90,
            depletionAge: 74,
          },
          showQuickStartGuide: true,
        }}
      />,
    );

    expect(screen.getByText("需要留意")).toBeTruthy();
    expect(screen.getByText(/74 歲耗盡/)).toBeTruthy();
    expect(screen.getByText("3 步快速開始")).toBeTruthy();
  });

  it("hides quick-start guide when assets or contributions exist", () => {
    render(
      <RetirementVerdictBanner
        verdict={{
          tone: "positive",
          variant: "living_on_track",
          params: {
            retireAge: 60,
            lifeExpectancyAge: 90,
            achievableAge: 56,
            endingTwd: 8_500_000,
          },
          showQuickStartGuide: false,
        }}
      />,
    );

    expect(screen.getByText("進度良好")).toBeTruthy();
    expect(screen.getByText(/56 歲達成退休目標/)).toBeTruthy();
    expect(screen.queryByText("3 步快速開始")).toBeNull();
  });

  it("updates valid core 4 inputs live, validates invalid inputs, and applies expense suggestion", () => {
    const plan = {
      ...createDefaultRetirementPlan(1),
      birth_year: 1990,
      target_retirement_age: 60,
      life_expectancy_age: 90,
      post_retire_monthly_expense: 40000,
      pre_retire_monthly_contribution: 15000,
    };
    const onUpdatePlan = vi.fn();

    render(
      <RetirementCoreInputsCard
        plan={plan}
        currentAge={36}
        currentYear={2026}
        onUpdatePlan={onUpdatePlan}
        onComputeSuggestedExpense={() => ({
          monthlyAverageTwd: 38500,
          monthCount: 4,
          excludedLoanTotalTwd: 60000,
        })}
      />,
    );

    expect(screen.getByText("推算目前約 36 歲")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("預定退休年齡"), {
      target: { value: "62" },
    });
    expect(onUpdatePlan).toHaveBeenCalledWith({ target_retirement_age: 62 });

    fireEvent.change(screen.getByLabelText("退休前每月投資投入（TWD）"), {
      target: { value: "25000" },
    });
    expect(onUpdatePlan).toHaveBeenCalledWith({
      pre_retire_monthly_contribution: 25000,
    });

    fireEvent.change(screen.getByLabelText("出生西元年"), {
      target: { value: "1800" },
    });
    expect(screen.getByRole("alert").textContent).toContain(
      "請輸入有效的出生西元年",
    );

    fireEvent.click(
      screen.getByRole("button", { name: "從近期日常支出帶入參考值" }),
    );
    expect(onUpdatePlan).toHaveBeenCalledWith({
      post_retire_monthly_expense: 38500,
    });
    expect(screen.getByText(/已從最近 4 個月日常支出/)).toBeTruthy();
  });
});
