import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { DualSavingsBreakdown } from "../report.types";
import { SavingsBreakdownDetails } from "./SavingsBreakdownDetails";

const BASE_BREAKDOWN: DualSavingsBreakdown = {
  cashRetentionTwd: 20_000,
  investNetTwd: 15_000,
  mortgagePrincipalTwd: 18_000,
  voluntaryPensionTwd: 6_000,
  voluntaryPensionSource: "transaction",
  liquiditySavingsTwd: 35_000,
  broadSavingsTwd: 59_000,
  liquidityIncomeTwd: 100_000,
  broadIncomeTwd: 106_000,
};

describe("SavingsBreakdownDetails", () => {
  it("renders all 4 savings components and totals", () => {
    render(
      <SavingsBreakdownDetails
        breakdown={BASE_BREAKDOWN}
        title="2026 年儲蓄拆解"
        dataTestId="test-breakdown"
      />,
    );

    const root = screen.getByTestId("test-breakdown");
    expect(root).toBeTruthy();
    expect(screen.getByText("2026 年儲蓄拆解")).toBeTruthy();
    expect(screen.getByText("現金留存")).toBeTruthy();
    expect(screen.getByText("股票／基金淨投入")).toBeTruthy();
    expect(screen.getByText("房貸本金")).toBeTruthy();
    expect(screen.getByText("勞退自提")).toBeTruthy();
    expect(screen.getByText(/廣義收入基準/)).toBeTruthy();
    expect(screen.queryByText("(退休設定估算)")).toBeNull();
  });

  it("shows retirement plan estimate badge when voluntaryPensionSource is retirement_plan", () => {
    render(
      <SavingsBreakdownDetails
        breakdown={{
          ...BASE_BREAKDOWN,
          voluntaryPensionSource: "retirement_plan",
        }}
      />,
    );

    expect(screen.getByText("(退休設定估算)")).toBeTruthy();
  });

  it("omits broad income base when equal to liquidity income", () => {
    render(
      <SavingsBreakdownDetails
        breakdown={{
          ...BASE_BREAKDOWN,
          voluntaryPensionTwd: 0,
          voluntaryPensionSource: "none",
          broadIncomeTwd: 100_000,
        }}
      />,
    );

    expect(screen.queryByText(/廣義收入基準/)).toBeNull();
  });
});
