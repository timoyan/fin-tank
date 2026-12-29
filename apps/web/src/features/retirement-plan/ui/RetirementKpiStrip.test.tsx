/** @vitest-environment jsdom */
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { createDefaultRetirementPlan } from "@/shared/model/finance/types";
import { buildLoanCashflowSchedule } from "../lib/loanCashflow";
import { runRetirementProjection } from "../lib/projectionEngine";
import { RetirementKpiStrip } from "./RetirementKpiStrip";
import { RetirementTrajectoryChart } from "./RetirementTrajectoryChart";
import { RetirementYearTable } from "./RetirementYearTable";

describe("RetirementKpiStrip, chart, and table", () => {
  const plan = {
    ...createDefaultRetirementPlan(1),
    birth_year: 1990,
    target_retirement_age: 60,
    life_expectancy_age: 70,
    post_retire_monthly_expense: 40000,
  };

  const projection = runRetirementProjection({
    plan,
    assetPool: {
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
    },
    loanSchedule: buildLoanCashflowSchedule({
      loans: [],
      rates: { TWD: 1 },
      birthYear: 1990,
      currentYear: 2026,
      maxYear: 2060,
    }),
    events: [],
    currentYear: 2026,
  });

  it("renders KPIs and toggles real vs nominal display mode", () => {
    const onChangeDisplayMode = vi.fn();
    const onUpdatePlan = vi.fn();
    render(
      <RetirementKpiStrip
        projection={projection}
        displayMode="real"
        onChangeDisplayMode={onChangeDisplayMode}
        plan={plan}
        onUpdatePlan={onUpdatePlan}
      />,
    );

    expect(screen.getByText("目前退休池總值")).toBeTruthy();
    expect(screen.getByText("FIRE 目標金額與達成率")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "名目金額" }));
    expect(onChangeDisplayMode).toHaveBeenCalledWith("nominal");

    fireEvent.click(screen.getByRole("button", { name: "3%" }));
    expect(onUpdatePlan).toHaveBeenCalledWith({ swr_pct: 3 });

    fireEvent.click(screen.getByRole("button", { name: "每月被動收入" }));
    expect(onUpdatePlan).toHaveBeenCalledWith({
      target_mode: "passive_income",
    });
  });

  it("displays passive_income and final_asset target KPI breakdowns", () => {
    const passivePlan = {
      ...plan,
      target_mode: "passive_income" as const,
      target_monthly_passive_income_twd: 80000,
    };
    const passiveProj = runRetirementProjection({
      plan: passivePlan,
      assetPool: {
        tanks: [],
        instruments: [],
        sharedBooks: [],
        externalAssets: [],
        selectedTanksTwd: 0,
        selectedInstrumentsTwd: 6_000_000,
        selectedBooksTwd: 0,
        externalAssetsTwd: 0,
        liquidPoolTwd: 6_000_000,
        missingRateCurrencies: [],
      },
      loanSchedule: buildLoanCashflowSchedule({
        loans: [],
        rates: { TWD: 1 },
        birthYear: 1990,
        currentYear: 2026,
        maxYear: 2060,
      }),
      events: [],
      currentYear: 2026,
    });

    const { rerender } = render(
      <RetirementKpiStrip
        projection={passiveProj}
        displayMode="real"
        onChangeDisplayMode={vi.fn()}
        plan={passivePlan}
        onUpdatePlan={vi.fn()}
      />,
    );
    expect(screen.getByText("被動收入目標本金與達成率")).toBeTruthy();
    expect(screen.getByText(/目前資產約月領 NT\$ 20,000/)).toBeTruthy();

    const finalPlan = {
      ...plan,
      target_mode: "final_asset" as const,
      target_final_asset_twd: 10_000_000,
      final_asset_checkpoint: "life_expectancy" as const,
    };
    const finalProj = runRetirementProjection({
      plan: finalPlan,
      assetPool: {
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
      },
      loanSchedule: buildLoanCashflowSchedule({
        loans: [],
        rates: { TWD: 1 },
        birthYear: 1990,
        currentYear: 2026,
        maxYear: 2060,
      }),
      events: [],
      currentYear: 2026,
    });

    rerender(
      <RetirementKpiStrip
        projection={finalProj}
        displayMode="real"
        onChangeDisplayMode={vi.fn()}
        plan={finalPlan}
        onUpdatePlan={vi.fn()}
      />,
    );
    expect(screen.getByText("最終資產目標與達成率")).toBeTruthy();
    expect(screen.getByText(/壽命終點目標 NT\$ 10,000,000/)).toBeTruthy();
  });

  it("renders SVG trajectory chart and collapsible yearly table", () => {
    render(
      <>
        <RetirementTrajectoryChart
          rows={projection.rows}
          fireTargetTwd={projection.fireTargetTwd}
          displayMode="real"
        />
        <RetirementYearTable rows={projection.rows} displayMode="real" />
      </>,
    );

    expect(
      screen.getByRole("img", { name: "退休資產隨年齡變化折線圖" }),
    ).toBeTruthy();
    expect(screen.queryByText("期初資產")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "展開明細表" }));
    expect(screen.getByText("期初資產")).toBeTruthy();
  });
});
