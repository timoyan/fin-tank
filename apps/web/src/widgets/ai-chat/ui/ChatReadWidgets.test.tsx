import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ChatReadWidgetList } from "./readWidgets/ChatReadWidgetList";
import type { ChatReadWidget } from "./readWidgets/types";

afterEach(() => {
  cleanup();
});

const monthWidget: ChatReadWidget = {
  kind: "month_cashflow_summary",
  month: "2026-01",
  income_twd: 100_000,
  expense_twd: 40_000,
  net_twd: 60_000,
  top_categories: [{ name: "餐飲", amount_twd: 25_000, share_pct: 62.5 }],
};

const portfolioWithHoldings: ChatReadWidget = {
  kind: "portfolio_holdings_summary",
  total_market_twd: 500_000,
  total_cost_twd: 400_000,
  total_unrealized_pnl_twd: 100_000,
  total_return_pct: 25,
  holding_count: 2,
  remaining_count: 0,
  holdings: [
    {
      symbol: "2330",
      name: "台積電",
      asset_class: "stock",
      market_value_twd: 300_000,
      unrealized_pnl_twd: 50_000,
      return_pct: 20,
    },
    {
      symbol: "0050",
      name: "元大台灣50",
      asset_class: "etf",
      market_value_twd: 200_000,
      unrealized_pnl_twd: -10_000,
      return_pct: -5,
    },
  ],
};

const portfolioEmpty: ChatReadWidget = {
  kind: "portfolio_holdings_summary",
  total_market_twd: 0,
  total_cost_twd: 0,
  total_unrealized_pnl_twd: 0,
  total_return_pct: 0,
  holding_count: 0,
  remaining_count: 0,
  holdings: [],
};

const retirementConfigured: ChatReadWidget = {
  kind: "retirement_progress",
  configured: true,
  status: "near",
  current_age: 40,
  target_retirement_age: 60,
  liquid_pool_twd: 8_000_000,
  fire_target_twd: 10_000_000,
  progress_pct: 80,
  surplus_or_gap_twd: -2_000_000,
};

describe("ChatReadWidgetList", () => {
  it("renders month cashflow card and invokes onNavigate from shortcut", async () => {
    const user = userEvent.setup();
    const onNavigate = vi.fn();
    render(
      <MemoryRouter>
        <ChatReadWidgetList
          widgets={[monthWidget]}
          dock="phone"
          onNavigate={onNavigate}
        />
      </MemoryRouter>,
    );
    expect(
      screen.getByRole("region", { name: /收支|cashflow/i }),
    ).toBeInTheDocument();
    const link = screen.getByRole("link", { name: /總覽|dashboard/i });
    await user.click(link);
    expect(onNavigate).toHaveBeenCalled();
  });

  it("returns null for empty widgets", () => {
    const { container } = render(
      <MemoryRouter>
        <ChatReadWidgetList
          widgets={[]}
          dock="desk"
          onNavigate={() => undefined}
        />
      </MemoryRouter>,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("renders bank-qualified tank names and +N more footer", () => {
    render(
      <MemoryRouter>
        <ChatReadWidgetList
          widgets={[
            {
              kind: "net_worth_snapshot",
              net_worth_twd: 100,
              tanks_twd: 80,
              investments_twd: 20,
              top_tanks: [
                {
                  name: "活期",
                  bank_name: "中信",
                  currency: "TWD",
                  balance_native: 80,
                  balance_twd: 80,
                },
              ],
              remaining_tank_count: 3,
            },
          ]}
          dock="desk"
          onNavigate={() => undefined}
        />
      </MemoryRouter>,
    );
    expect(screen.getByText(/中信 · 活期/)).toBeInTheDocument();
    expect(screen.getByText(/3/)).toBeInTheDocument();
  });

  it("renders portfolio holdings with per-row unrealized P&L", () => {
    render(
      <MemoryRouter>
        <ChatReadWidgetList
          widgets={[portfolioWithHoldings]}
          dock="desk"
          onNavigate={() => undefined}
        />
      </MemoryRouter>,
    );
    expect(screen.getByText(/2330 · 台積電/)).toBeInTheDocument();
    expect(screen.getByText(/\+20%/)).toBeInTheDocument();
    expect(screen.getByText(/-5%/)).toBeInTheDocument();
  });

  it("renders portfolio empty state", () => {
    render(
      <MemoryRouter>
        <ChatReadWidgetList
          widgets={[portfolioEmpty]}
          dock="desk"
          onNavigate={() => undefined}
        />
      </MemoryRouter>,
    );
    expect(
      screen.getByText(/沒有作用中持倉|No active holdings/i),
    ).toBeInTheDocument();
  });

  it("renders retirement unconfigured setup copy", () => {
    render(
      <MemoryRouter>
        <ChatReadWidgetList
          widgets={[
            {
              kind: "retirement_progress",
              configured: false,
              status: "unconfigured",
              current_age: null,
              target_retirement_age: null,
              liquid_pool_twd: 0,
              fire_target_twd: 0,
              progress_pct: 0,
              surplus_or_gap_twd: 0,
            },
          ]}
          dock="desk"
          onNavigate={() => undefined}
        />
      </MemoryRouter>,
    );
    expect(
      screen.getByText(/尚未建立退休規劃|No retirement plan/i),
    ).toBeInTheDocument();
  });

  it("retirement shortcut on phone uses /more?tab=retirement and onNavigate", async () => {
    const user = userEvent.setup();
    const onNavigate = vi.fn();
    render(
      <MemoryRouter>
        <ChatReadWidgetList
          widgets={[retirementConfigured]}
          dock="phone"
          onNavigate={onNavigate}
        />
      </MemoryRouter>,
    );
    const link = screen.getByRole("link", {
      name: /退休|retirement/i,
    });
    expect(link).toHaveAttribute("href", "/more?tab=retirement");
    await user.click(link);
    expect(onNavigate).toHaveBeenCalled();
    expect(screen.getByText(/80%/)).toBeInTheDocument();
  });

  it("suppresses unknown widget kinds", () => {
    render(
      <MemoryRouter>
        <ChatReadWidgetList
          widgets={[{ kind: "not_a_real_kind" }] as unknown as ChatReadWidget[]}
          dock="desk"
          onNavigate={() => undefined}
        />
      </MemoryRouter>,
    );
    expect(screen.queryByRole("region")).not.toBeInTheDocument();
  });
});
