// @vitest-environment jsdom
import { act, render as rtlRender, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { describe, expect, it, vi } from "vitest";
import { i18n } from "@/shared/i18n";
import { useFinanceStore } from "@/shared/model/finance/store";
import { createQueryClientWrapper } from "@/test/withQueryClient";
import PersonalPortfolioPanel from "./PersonalPortfolioPanel";
import { PortfolioAddInstrumentForm } from "./PortfolioAddInstrumentForm";

const render = (ui: ReactElement) =>
  rtlRender(ui, { wrapper: createQueryClientWrapper() });

describe("PersonalPortfolio i18n", () => {
  it("renders PersonalPortfolioPanel in en and zh-TW with live switching and verbatim instrument name", async () => {
    useFinanceStore.setState({
      instruments: [
        {
          id: "inst-tsmc",
          symbol: "2330",
          name: "台積電 Custom",
          currency: "TWD",
          asset_class: "stock",
          last_price: 900,
          last_price_at: 1700000000000,
          updated_at: 1700000000000,
          is_deleted: 0,
        },
      ],
      positions: [
        {
          id: "pos-tsmc",
          instrument_id: "inst-tsmc",
          quantity: 100,
          cost_basis: 80000,
          updated_at: 1700000000000,
          is_deleted: 0,
        },
      ],
    });

    await i18n.changeLanguage("en");
    render(<PersonalPortfolioPanel />);

    expect(screen.getByRole("heading", { name: "Portfolio" })).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Add Instrument" }),
    ).toBeVisible();
    expect(screen.getByRole("button", { name: "Buy" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Stock" })).toBeVisible();
    expect(screen.getByText(/台積電 Custom/)).toBeVisible();
    expect(screen.getByText(/Qty 100/)).toBeVisible();

    await act(async () => {
      await i18n.changeLanguage("zh-TW");
    });

    expect(screen.getByRole("heading", { name: "投資" })).toBeVisible();
    expect(screen.getByRole("button", { name: "新增標的" })).toBeVisible();
    expect(screen.getByRole("button", { name: "股票" })).toBeVisible();
    expect(screen.getByText(/台積電 Custom/)).toBeVisible();
    expect(screen.getByText(/數量 100/)).toBeVisible();
  });

  it("renders PortfolioAddInstrumentForm labels in en and zh-TW", async () => {
    const onSubmit = vi.fn();
    const onCancel = vi.fn();
    await i18n.changeLanguage("en");
    render(
      <PortfolioAddInstrumentForm onSubmit={onSubmit} onCancel={onCancel} />,
    );

    expect(
      screen.getByRole("heading", { name: "Add Instrument" }),
    ).toBeVisible();
    expect(screen.getByText("Symbol")).toBeVisible();
    expect(screen.getByText("Initial Price (editable later)")).toBeVisible();

    await act(async () => {
      await i18n.changeLanguage("zh-TW");
    });

    expect(screen.getByRole("heading", { name: "新增標的" })).toBeVisible();
    expect(screen.getByText("代號")).toBeVisible();
    expect(screen.getByText("初始市價（可後改）")).toBeVisible();
  });
});
