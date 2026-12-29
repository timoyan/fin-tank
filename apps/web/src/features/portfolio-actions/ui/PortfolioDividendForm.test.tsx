import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PortfolioDividendForm } from "@/features/portfolio-actions/ui/PortfolioDividendForm";
import { setPersonalReadsReady } from "@/shared/lib/personalReadsGate";
import { DEFAULT_STATE } from "@/shared/model/finance/persistMerge";
import { AUTO_DIVIDEND_CATEGORY_VALUE } from "@/shared/model/finance/portfolio";
import { todayLocalYmd } from "@/shared/model/finance/scheduleTime";
import { useFinanceStore } from "@/shared/model/finance/store";
import type { PositionView } from "@/shared/model/finance/types";
import { createQueryClientWrapper } from "@/test/withQueryClient";

const renderWithClient = (ui: ReactElement) =>
  render(ui, { wrapper: createQueryClientWrapper() });

const SAMPLE_VIEW: PositionView = {
  id: "pos_etf",
  instrument_id: "inst_etf",
  quantity: 100,
  cost_basis: 10000,
  updated_at: 1,
  is_deleted: 0,
  instrument: {
    id: "inst_etf",
    symbol: "0056",
    name: "元大高股息",
    currency: "TWD",
    asset_class: "etf",
    last_price: 35,
    last_price_at: 1,
    updated_at: 1,
    is_deleted: 0,
  },
  market_value: 3500,
  unrealized_pnl: -6500,
};

describe("PortfolioDividendForm", () => {
  beforeEach(() => {
    setPersonalReadsReady(false);
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      groups: [{ id: "g_inv", name: "投資", updated_at: 1, is_deleted: 0 }],
      categories: [
        {
          id: "cat_div",
          group_id: "g_inv",
          name: "股息",
          type: "income",
          updated_at: 1,
          is_deleted: 0,
        },
      ],
    });
  });

  afterEach(() => {
    cleanup();
  });

  it("initializes defaults and submits cash dividend payload", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();

    renderWithClient(
      <PortfolioDividendForm
        activeView={SAMPLE_VIEW}
        cashTankOpts={[{ value: "tank1", label: "現金" }]}
        defaultCashTankId="tank1"
        defaultCategoryId="cat_div"
        onSubmit={onSubmit}
        onCancel={vi.fn()}
      />,
    );

    const dateInput = screen.getByLabelText("日期") as HTMLInputElement;
    expect(dateInput.value).toBe(todayLocalYmd());

    await user.type(screen.getByLabelText(/配息金額/), "500");
    await user.type(screen.getByLabelText(/備註/), "Q1配息");
    await user.click(screen.getByRole("button", { name: "確定" }));

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith({
      date: todayLocalYmd(),
      cashTankId: "tank1",
      amount: "500",
      categoryId: "cat_div",
      description: "Q1配息",
      reinvest: false,
      reinvestQuantity: "",
    });
  });

  it("blocks invalid amount (<= 0) and defaults missing category to auto-create value", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();

    renderWithClient(
      <PortfolioDividendForm
        activeView={SAMPLE_VIEW}
        cashTankOpts={[{ value: "tank1", label: "現金" }]}
        defaultCashTankId="tank1"
        defaultCategoryId=""
        onSubmit={onSubmit}
        onCancel={vi.fn()}
      />,
    );

    await user.type(screen.getByLabelText(/配息金額/), "0");
    await user.click(screen.getByRole("button", { name: "確定" }));
    expect(screen.getByRole("alert").textContent).toContain("大於 0");
    expect(onSubmit).not.toHaveBeenCalled();

    const amtInput = screen.getByLabelText(/配息金額/);
    await user.clear(amtInput);
    await user.type(amtInput, "200");
    await user.click(screen.getByRole("button", { name: "確定" }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith({
      date: todayLocalYmd(),
      cashTankId: "tank1",
      amount: "200",
      categoryId: AUTO_DIVIDEND_CATEGORY_VALUE,
      description: "",
      reinvest: false,
      reinvestQuantity: "",
    });
  });

  it("disables submit and warns when there are no investable cash tanks", () => {
    renderWithClient(
      <PortfolioDividendForm
        activeView={SAMPLE_VIEW}
        cashTankOpts={[]}
        defaultCashTankId=""
        defaultCategoryId="cat_div"
        onSubmit={vi.fn()}
        onCancel={vi.fn()}
      />,
    );

    expect(screen.getByText(/尚無可投資水箱/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "確定" })).toBeDisabled();
  });

  it("validates DRIP reinvest quantity and submits DRIP payload", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();

    renderWithClient(
      <PortfolioDividendForm
        activeView={SAMPLE_VIEW}
        cashTankOpts={[{ value: "tank1", label: "現金" }]}
        defaultCashTankId="tank1"
        defaultCategoryId="cat_div"
        onSubmit={onSubmit}
        onCancel={vi.fn()}
      />,
    );

    await user.type(screen.getByLabelText(/配息金額/), "350");
    await user.click(screen.getByRole("checkbox", { name: /配息再投資/ }));

    // Empty DRIP qty must fail validation
    await user.click(screen.getByRole("button", { name: "確定" }));
    expect(screen.getByRole("alert").textContent).toContain("再投資單位數");
    expect(onSubmit).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText("再投資單位數"), "10");
    await user.click(screen.getByRole("button", { name: "確定" }));

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith({
      date: todayLocalYmd(),
      cashTankId: "tank1",
      amount: "350",
      categoryId: "cat_div",
      description: "",
      reinvest: true,
      reinvestQuantity: "10",
    });
  });

  it("upgrades auto-create default to resolved defaultCategoryId on rerender without overwriting manual selection", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    const cashTankOpts = [
      { value: "tank1", label: "現金" },
      { value: "tank2", label: "銀行" },
    ];

    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      groups: [{ id: "g_inv", name: "投資", updated_at: 1, is_deleted: 0 }],
      categories: [
        {
          id: "cat_div",
          group_id: "g_inv",
          name: "配息",
          type: "income",
          updated_at: 1,
          is_deleted: 0,
        },
        {
          id: "cat_other",
          group_id: "g_inv",
          name: "其他收入",
          type: "income",
          updated_at: 1,
          is_deleted: 0,
        },
      ],
    });

    const { rerender } = renderWithClient(
      <PortfolioDividendForm
        activeView={SAMPLE_VIEW}
        cashTankOpts={cashTankOpts}
        defaultCashTankId=""
        defaultCategoryId=""
        onSubmit={onSubmit}
        onCancel={vi.fn()}
      />,
    );

    expect(
      screen.getByRole("combobox", { name: "收入科目" }),
    ).toHaveTextContent("投資 · 配息（送出時自動建立）");

    // User selects tank2 before async defaults arrive
    await user.click(screen.getByRole("combobox", { name: "入帳水箱" }));
    await user.click(screen.getByRole("option", { name: "銀行" }));

    rerender(
      <PortfolioDividendForm
        activeView={SAMPLE_VIEW}
        cashTankOpts={cashTankOpts}
        defaultCashTankId="tank1"
        defaultCategoryId="cat_div"
        onSubmit={onSubmit}
        onCancel={vi.fn()}
      />,
    );

    expect(
      screen.getByRole("combobox", { name: "收入科目" }),
    ).toHaveTextContent("配息 (收入)");

    await user.type(screen.getByLabelText(/配息金額/), "100");
    await user.click(screen.getByRole("button", { name: "確定" }));

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith({
      date: todayLocalYmd(),
      cashTankId: "tank2",
      amount: "100",
      categoryId: "cat_div",
      description: "",
      reinvest: false,
      reinvestQuantity: "",
    });

    // If user manually picked another real category first, rerender must not overwrite it.
    onSubmit.mockClear();
    const { rerender: rerender2 } = renderWithClient(
      <PortfolioDividendForm
        activeView={SAMPLE_VIEW}
        cashTankOpts={cashTankOpts}
        defaultCashTankId="tank1"
        defaultCategoryId=""
        onSubmit={onSubmit}
        onCancel={vi.fn()}
      />,
    );

    const catComboboxes = screen.getAllByRole("combobox", { name: "收入科目" });
    await user.click(catComboboxes[catComboboxes.length - 1]);
    await user.click(screen.getByRole("option", { name: "其他收入 (收入)" }));

    rerender2(
      <PortfolioDividendForm
        activeView={SAMPLE_VIEW}
        cashTankOpts={cashTankOpts}
        defaultCashTankId="tank1"
        defaultCategoryId="cat_div"
        onSubmit={onSubmit}
        onCancel={vi.fn()}
      />,
    );

    const amtInputs = screen.getAllByLabelText(/配息金額/);
    await user.type(amtInputs[amtInputs.length - 1], "150");
    const submitBtns = screen.getAllByRole("button", { name: "確定" });
    await user.click(submitBtns[submitBtns.length - 1]);

    expect(onSubmit).toHaveBeenCalledWith({
      date: todayLocalYmd(),
      cashTankId: "tank1",
      amount: "150",
      categoryId: "cat_other",
      description: "",
      reinvest: false,
      reinvestQuantity: "",
    });
  });
});
