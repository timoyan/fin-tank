/** @vitest-environment jsdom */
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { buildLoanCashflowSchedule } from "@/features/retirement-plan/lib/loanCashflow";
import { runRetirementProjection } from "@/features/retirement-plan/lib/projectionEngine";
import { createDefaultRetirementPlan } from "@/shared/model/finance/types";
import RetirementLayout from "./RetirementLayout";

const plan = {
  ...createDefaultRetirementPlan(1),
  birth_year: 1990,
  target_retirement_age: 60,
  life_expectancy_age: 90,
  post_retire_monthly_expense: 40000,
  pre_retire_monthly_contribution: 15000,
};

const assetPool = {
  tanks: [],
  instruments: [],
  sharedBooks: [],
  externalAssets: [],
  selectedTanksTwd: 0,
  selectedInstrumentsTwd: 2_000_000,
  selectedBooksTwd: 0,
  externalAssetsTwd: 0,
  liquidPoolTwd: 2_000_000,
  missingRateCurrencies: [],
};

const loanSchedule = buildLoanCashflowSchedule({
  loans: [],
  rates: { TWD: 1 },
  birthYear: 1990,
  currentYear: 2026,
  maxYear: 2080,
});

const projection = runRetirementProjection({
  plan,
  assetPool,
  loanSchedule,
  events: [],
  currentYear: 2026,
});

vi.mock("@/features/retirement-plan", async () => {
  const actual = await vi.importActual<
    typeof import("@/features/retirement-plan")
  >("@/features/retirement-plan");
  return {
    ...actual,
    useRetirementWorkspace: () => ({
      plan,
      assetPool,
      loanSchedule,
      events: [],
      projection,
      dividendCoverage: {
        year: 2026,
        annualTotalTwd: 120000,
        annualizedMonthlyTwd: 10000,
        ytdMonthCount: 12,
        ytdMonthlyTwd: 10000,
        peakMonth: null,
        actualExpense: null,
        retirementExpense: {
          monthlyExpenseTwd: 40000,
          ratioPercent: 25,
          barPercent: 25,
          activeMonthCount: null,
        },
      },
      dividendLoading: false,
      loading: false,
      error: null,
      computeSuggestedExpense: () => ({
        monthlyAverageTwd: 38500,
        monthCount: 4,
        excludedLoanTotalTwd: 0,
      }),
      updatePlan: vi.fn(),
      setDisplayMode: vi.fn(),
      toggleLinkedId: vi.fn(),
      saveExternalAsset: vi.fn(),
      deleteExternalAsset: vi.fn(),
      saveCashflowEvent: vi.fn(),
      deleteCashflowEvent: vi.fn(),
    }),
  };
});

describe("RetirementLayout single-page flow", () => {
  it("renders verdict, core 4 inputs, and 4 default-collapsed advanced sections without 3 sub-tabs", () => {
    render(<RetirementLayout />);

    // No legacy sub-nav tabs
    expect(
      screen.queryByRole("navigation", { name: "退休規劃設定分頁" }),
    ).toBeNull();

    // Top-level sections visible immediately
    expect(
      screen.getByRole("region", { name: "退休試算一句話結論" }),
    ).toBeTruthy();
    expect(screen.getByRole("region", { name: "核心 4 項設定" })).toBeTruthy();
    expect(screen.getByText("目前退休池總值")).toBeTruthy();

    // All 4 advanced sections default to collapsed with summaries
    const assumptionsBtn = screen.getByRole("button", {
      name: /目標策略與計算假設/,
    });
    const poolBtn = screen.getByRole("button", { name: /資產池與外部資產/ });
    const eventsBtn = screen.getByRole("button", { name: /現金流事件/ });
    const pensionsBtn = screen.getByRole("button", { name: /台灣退休年金/ });

    expect(assumptionsBtn.getAttribute("aria-expanded")).toBe("false");
    expect(poolBtn.getAttribute("aria-expanded")).toBe("false");
    expect(eventsBtn.getAttribute("aria-expanded")).toBe("false");
    expect(pensionsBtn.getAttribute("aria-expanded")).toBe("false");

    // Taiwan optional badge visible
    expect(screen.getByText("選填（台灣制度）")).toBeTruthy();

    // Expand assumptions & verify target mode selector appears
    fireEvent.click(assumptionsBtn);
    expect(assumptionsBtn.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("button", { name: "每月被動收入" })).toBeTruthy();

    // Expand pool & verify external asset button appears
    fireEvent.click(poolBtn);
    expect(poolBtn.getAttribute("aria-expanded")).toBe("true");
    expect(
      screen.getByRole("button", { name: "＋ 新增外部資產" }),
    ).toBeTruthy();
  });
});
