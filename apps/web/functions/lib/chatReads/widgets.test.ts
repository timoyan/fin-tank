/** @vitest-environment node */
import { describe, expect, it } from "vitest";
import type { PortfolioHoldingsDigest } from "#fn/chatReads/domains/portfolio";
import type { McpFundingLocation } from "#fn/mcp/catalog";
import {
  buildMonthCashflowWidget,
  buildNetWorthSnapshotWidget,
  buildPortfolioHoldingsWidget,
  buildRetirementProgressWidget,
  deriveRetirementProgressStatus,
  type MonthCashflowSummaryWidget,
  mergeChatReadWidgets,
  type NetWorthSnapshotWidget,
} from "./widgets";

describe("mergeChatReadWidgets", () => {
  it("deduplicates by kind keeping latest and caps at 2", () => {
    const a: MonthCashflowSummaryWidget = {
      kind: "month_cashflow_summary",
      month: "2026-01",
      income_twd: 1,
      expense_twd: 2,
      net_twd: -1,
      top_categories: [],
    };
    const b: NetWorthSnapshotWidget = {
      kind: "net_worth_snapshot",
      net_worth_twd: 10,
      tanks_twd: 8,
      investments_twd: 2,
      top_tanks: [],
      remaining_tank_count: 0,
    };
    const a2 = { ...a, income_twd: 99 };
    const merged = mergeChatReadWidgets([a, b, a2]);
    expect(merged).toHaveLength(2);
    expect(merged[0]).toMatchObject({
      kind: "month_cashflow_summary",
      income_twd: 99,
    });
    expect(merged[1]).toMatchObject({ kind: "net_worth_snapshot" });
  });
});

describe("buildMonthCashflowWidget", () => {
  it("builds top expense categories with share_pct", () => {
    const widget = buildMonthCashflowWidget({
      month: "2026-01",
      income_twd: 100_000,
      expense_twd: 40_000,
      net_twd: 60_000,
      investment_pnl_twd: 0,
      by_category: [
        { category_id: "a", category_name: "餐飲", amount_twd: -25_000 },
        { category_id: "b", category_name: "交通", amount_twd: -15_000 },
        { category_id: "c", category_name: "薪水", amount_twd: 50_000 },
      ],
    });
    expect(widget.top_categories).toHaveLength(2);
    expect(widget.top_categories[0]).toMatchObject({
      name: "餐飲",
      amount_twd: 25_000,
      share_pct: 62.5,
    });
  });
});

describe("buildNetWorthSnapshotWidget", () => {
  it("uses tanks_twd + investments_twd excluding shared books", () => {
    const tanks: McpFundingLocation[] = [
      {
        id: "1",
        name: "活期",
        currency: "TWD",
        balance_native: 100,
        balance_twd: 100,
        kind: "bank",
        can_payoff: 1,
        can_use_for_investment: 1,
        bank_name: "中信",
        classification: "asset",
      },
      {
        id: "2",
        name: "卡",
        currency: "TWD",
        balance_native: -50,
        balance_twd: -50,
        kind: "credit_card",
        can_payoff: 0,
        can_use_for_investment: 0,
        bank_name: null,
        classification: "liability",
      },
    ];
    const widget = buildNetWorthSnapshotWidget(tanks, 200);
    expect(widget.tanks_twd).toBe(100);
    expect(widget.investments_twd).toBe(200);
    expect(widget.net_worth_twd).toBe(300);
    expect(widget.top_tanks).toHaveLength(1);
    expect(widget.top_tanks[0]?.bank_name).toBe("中信");
  });
});

describe("buildPortfolioHoldingsWidget", () => {
  it("caps holdings at 5 and sets remaining_count", () => {
    const digest: PortfolioHoldingsDigest = {
      total_market_twd: 1000,
      total_cost_twd: 800,
      total_unrealized_pnl_twd: 200,
      total_return_pct: 25,
      shared_books_equity_twd: 0,
      holding_count: 7,
      truncated: false,
      holdings: Array.from({ length: 7 }, (_, i) => ({
        symbol: `S${i}`,
        name: `Name ${i}`,
        asset_class: "stock",
        currency: "TWD",
        quantity: 1,
        last_price: 100,
        market_value_twd: 100 - i,
        cost_twd: 50,
        unrealized_pnl_twd: 50 - i,
        return_pct: 10,
      })),
    };
    const widget = buildPortfolioHoldingsWidget(digest);
    expect(widget.holdings).toHaveLength(5);
    expect(widget.remaining_count).toBe(2);
  });
});

describe("retirement status", () => {
  it("derives statuses deterministically", () => {
    expect(
      deriveRetirementProgressStatus({ configured: false, message: "x" }),
    ).toBe("unconfigured");
    const empty = buildRetirementProgressWidget({
      configured: true,
      current_age: 40,
      target_retirement_age: 60,
      life_expectancy_age: 90,
      target_mode: "liquid",
      swr_pct: 4,
      deduct_pensions_from_target: false,
      liquid_pool_twd: 0,
      current_pool_twd: 0,
      pool_breakdown_twd: {
        selected_tanks_twd: 0,
        selected_instruments_twd: 0,
        selected_books_twd: 0,
        external_assets_twd: 0,
        labor_pension_balance_twd: 0,
      },
      fire_target_twd: 1,
      fire_progress_pct: 0,
      pre_retire_monthly_contribution_twd: 0,
      post_retire_monthly_expense_twd: 0,
      total_monthly_pension_twd: 0,
      pension_breakdown_twd: {
        labor_insurance_monthly_twd: 0,
        labor_pension_monthly_twd: 0,
        national_pension_monthly_twd: 0,
      },
      external_asset_count: 0,
      cashflow_event_count: 0,
    });
    expect(empty.status).toBe("empty");
  });
});
