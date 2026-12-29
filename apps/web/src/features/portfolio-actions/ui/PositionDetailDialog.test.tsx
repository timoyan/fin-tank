import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PositionDetailDialog } from "@/features/portfolio-actions/ui/PositionDetailDialog";
import { setPersonalReadsReady } from "@/shared/lib/personalReadsGate";
import { useFinanceStore } from "@/shared/model/finance/financeStore";
import { DEFAULT_STATE } from "@/shared/model/finance/persistMerge";
import { getPositionViews } from "@/shared/model/finance/portfolio";
import type { SystemState } from "@/shared/model/finance/types";
import { createQueryClientWrapper } from "@/test/withQueryClient";

const get = vi.fn();

vi.mock("@/shared/api/apiClient", () => ({
  api: {
    get: (...args: unknown[]) => get(...args),
  },
}));

function jsonChain<T>(data: T) {
  return { json: vi.fn().mockResolvedValue(data) };
}

const renderDialog = (ui: ReactElement) =>
  render(ui, { wrapper: createQueryClientWrapper() });

const BASE_STATE: Partial<SystemState> = {
  instruments: [
    {
      id: "inst1",
      symbol: "2330",
      name: "台積電",
      currency: "TWD",
      asset_class: "stock",
      last_price: 600,
      last_price_at: 1,
      updated_at: 1,
      is_deleted: 0,
    },
  ],
  positions: [
    {
      id: "pos1",
      instrument_id: "inst1",
      quantity: 10,
      cost_basis: 5000,
      updated_at: 1,
      is_deleted: 0,
    },
  ],
  fundingLocations: [
    {
      id: "cash",
      name: "現金",
      kind: "cash",
      bank_id: null,
      currency: "TWD",
      balance: 10000,
      card_last4: null,
      can_pay: 1,
      updated_at: 1,
      is_deleted: 0,
    },
  ],
  categories: [
    {
      id: "cat_realized",
      group_id: "g1",
      name: "投資損益",
      type: "income",
      updated_at: 1,
      is_deleted: 0,
    },
  ],
};

function currentView() {
  const state = useFinanceStore.getState();
  const views = getPositionViews(state);
  const v = views.find((v) => v.id === "pos1");
  if (!v) throw new Error("expected pos1 view");
  return v;
}

describe("PositionDetailDialog trade detail list", () => {
  beforeEach(() => {
    setPersonalReadsReady(false);
    get.mockReset();
    get.mockImplementation(() => jsonChain({ items: [] }));
  });

  afterEach(() => {
    cleanup();
  });

  it("renders all kinds present for a position, newest-first order", () => {
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      ...BASE_STATE,
      transactions: [
        {
          id: "buy1",
          date: "2026-01-01",
          category_id: "system-buy",
          amount: -5000,
          source_funding_id: "cash",
          dest_funding_id: null,
          description: null,
          currency: "TWD",
          exchange_rate: 1,
          updated_at: 1,
          is_deleted: 0,
          kind: "buy",
          position_id: "pos1",
          quantity: 10,
        },
        {
          id: "div1",
          date: "2026-02-01",
          category_id: "cat_realized",
          amount: 100,
          source_funding_id: "cash",
          dest_funding_id: null,
          description: null,
          currency: "TWD",
          exchange_rate: 1,
          updated_at: 1,
          is_deleted: 0,
          kind: "dividend",
          position_id: "pos1",
          quantity: null,
        },
        {
          id: "fee1",
          date: "2026-02-02",
          category_id: "cat_realized",
          amount: -20,
          source_funding_id: "cash",
          dest_funding_id: null,
          description: null,
          currency: "TWD",
          exchange_rate: 1,
          updated_at: 1,
          is_deleted: 0,
          kind: "fee",
          position_id: "pos1",
          quantity: null,
        },
        {
          id: "sell-pos1-3",
          date: "2026-03-01",
          category_id: "system-sell",
          amount: 600,
          source_funding_id: "cash",
          dest_funding_id: null,
          description: null,
          currency: "TWD",
          exchange_rate: 1,
          updated_at: 1,
          is_deleted: 0,
          kind: "sell",
          position_id: "pos1",
          quantity: 1,
        },
        {
          id: "realized-pos1-3",
          date: "2026-03-01",
          category_id: "cat_realized",
          amount: 100,
          source_funding_id: "cash",
          dest_funding_id: null,
          description: null,
          currency: "TWD",
          exchange_rate: 1,
          updated_at: 1,
          is_deleted: 0,
          kind: "realized",
          position_id: "pos1",
          quantity: 1,
        },
      ],
    });

    renderDialog(
      <PositionDetailDialog view={currentView()} onClose={() => {}} />,
    );

    expect(screen.getByText("買入")).toBeTruthy();
    expect(screen.getByText("賣出")).toBeTruthy();
    expect(screen.getByText("配息")).toBeTruthy();
    expect(screen.getByText("手續費")).toBeTruthy();
    expect(screen.getByText("已實現損益")).toBeTruthy();

    // newest-first: 2026-03-01 rows appear before 2026-01-01 買入 row in DOM order
    const dates = screen
      .getAllByText(/2026-0\d-0\d/)
      .map((el) => el.textContent);
    const buyIdx = dates.findIndex((d) => d?.includes("2026-01-01"));
    const sellIdx = dates.findIndex((d) => d?.includes("2026-03-01"));
    expect(sellIdx).toBeGreaterThanOrEqual(0);
    expect(buyIdx).toBeGreaterThan(sellIdx);
  });

  it("shows an empty-state message when the position has no transactions", () => {
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      ...BASE_STATE,
      transactions: [],
    });
    renderDialog(
      <PositionDetailDialog view={currentView()} onClose={() => {}} />,
    );
    expect(screen.getByText("此持倉尚無任何交易明細。")).toBeTruthy();
  });

  it("shows trade history from dedicated GET when store is empty (SC-003)", async () => {
    setPersonalReadsReady(true);
    get.mockImplementation((path: unknown) => {
      const p = String(path);
      if (p.includes("position_id=")) {
        return jsonChain({
          items: [
            {
              id: "buy-remote",
              date: "2026-04-01",
              amount: -3000,
              currency: "TWD",
              exchange_rate: 1,
              category_id: "system-buy",
              source_funding_id: "cash",
              dest_funding_id: null,
              description: null,
              kind: "buy",
              updated_at: 2,
              position_id: "pos1",
              quantity: 5,
              is_deleted: 0,
            },
          ],
        });
      }
      if (p.includes("instruments")) {
        return jsonChain({ instruments: BASE_STATE.instruments });
      }
      if (p.includes("positions")) {
        return jsonChain({ positions: BASE_STATE.positions });
      }
      if (p.includes("banks")) return jsonChain({ banks: [] });
      if (p.includes("funding")) {
        return jsonChain({ fundingLocations: BASE_STATE.fundingLocations });
      }
      if (p.includes("categories")) {
        return jsonChain({
          categories: BASE_STATE.categories,
          groups: [],
        });
      }
      return jsonChain({});
    });

    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      ...BASE_STATE,
      transactions: [],
    });

    renderDialog(
      <PositionDetailDialog view={currentView()} onClose={() => undefined} />,
    );

    await waitFor(() => {
      expect(screen.getByText("買入")).toBeTruthy();
      expect(screen.getByText(/2026-04-01/)).toBeTruthy();
    });
  });
});

describe("PositionDetailDialog edit buy/sell", () => {
  beforeEach(() => {
    setPersonalReadsReady(false);
    get.mockReset();
    get.mockImplementation(() => jsonChain({ items: [] }));
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      ...BASE_STATE,
      transactions: [
        {
          id: "buy1",
          date: "2026-01-01",
          category_id: "system-buy",
          amount: -5000,
          source_funding_id: "cash",
          dest_funding_id: null,
          description: null,
          currency: "TWD",
          exchange_rate: 1,
          updated_at: 1,
          is_deleted: 0,
          kind: "buy",
          position_id: "pos1",
          quantity: 10,
        },
        {
          id: "sell-pos1-3",
          date: "2026-03-01",
          category_id: "system-sell",
          amount: 600,
          source_funding_id: "cash",
          dest_funding_id: null,
          description: null,
          currency: "TWD",
          exchange_rate: 1,
          updated_at: 1,
          is_deleted: 0,
          kind: "sell",
          position_id: "pos1",
          quantity: 1,
        },
        {
          id: "realized-pos1-3",
          date: "2026-03-01",
          category_id: "cat_realized",
          amount: 100,
          source_funding_id: "cash",
          dest_funding_id: null,
          description: null,
          currency: "TWD",
          exchange_rate: 1,
          updated_at: 1,
          is_deleted: 0,
          kind: "realized",
          position_id: "pos1",
          quantity: 1,
        },
        {
          id: "div1",
          date: "2026-02-01",
          category_id: "cat_realized",
          amount: 100,
          source_funding_id: "cash",
          dest_funding_id: null,
          description: null,
          currency: "TWD",
          exchange_rate: 1,
          updated_at: 1,
          is_deleted: 0,
          kind: "dividend",
          position_id: "pos1",
          quantity: null,
        },
      ],
    });
  });

  afterEach(() => {
    cleanup();
  });

  it("editing a buy updates the row and summary cost", async () => {
    const user = userEvent.setup();
    renderDialog(
      <PositionDetailDialog view={currentView()} onClose={() => {}} />,
    );
    await user.click(screen.getByText("買入"));
    const amountInput = screen.getByLabelText("成交金額");
    await user.clear(amountInput);
    await user.type(amountInput, "6000");
    await user.click(screen.getByRole("button", { name: "儲存" }));

    expect(screen.queryByRole("button", { name: "儲存" })).toBeNull();
    // 全程重放：買入成本改為 6000 後，賣出 1 股釋放 10% 成本 → 剩餘成本 5400
    const dl = screen.getByText("成本").closest("div");
    expect(within(dl as HTMLElement).getByText(/5,?400/)).toBeTruthy();
  });

  it("editing a sell updates its realized figure", async () => {
    const user = userEvent.setup();
    renderDialog(
      <PositionDetailDialog view={currentView()} onClose={() => {}} />,
    );
    await user.click(screen.getByText("賣出"));
    const amountInput = screen.getByLabelText("成交金額");
    await user.clear(amountInput);
    await user.type(amountInput, "1000");
    await user.click(screen.getByRole("button", { name: "儲存" }));

    expect(screen.queryByRole("button", { name: "儲存" })).toBeNull();
    // costReleased = 5000*1/10=500, realized = 1000-500=500
    const realizedTx = useFinanceStore
      .getState()
      .transactions.find((t) => t.id === "realized-pos1-3");
    expect(realizedTx?.amount).toBe(500);
  });

  it("shows an inline error and leaves data unchanged on an oversell-triggering edit", async () => {
    const user = userEvent.setup();
    renderDialog(
      <PositionDetailDialog view={currentView()} onClose={() => {}} />,
    );
    await user.click(screen.getByText("賣出"));
    const qtyInput = screen.getByLabelText("數量");
    await user.clear(qtyInput);
    await user.type(qtyInput, "999");
    await user.click(screen.getByRole("button", { name: "儲存" }));

    expect(screen.getByRole("alert")).toBeTruthy();
    // form stays open with the entered (unsaved) value preserved
    expect(screen.getByLabelText("數量")).toHaveValue(999);
    const sellTx = useFinanceStore
      .getState()
      .transactions.find((t) => t.id === "sell-pos1-3");
    expect(sellTx?.quantity).toBe(1);
  });

  it("does not offer an edit affordance for dividend/fee/realized rows", async () => {
    renderDialog(
      <PositionDetailDialog view={currentView()} onClose={() => {}} />,
    );
    const dividendLabel = screen.getByText("配息");
    const clickableRows = screen.getAllByRole("button");
    expect(clickableRows.some((row) => row.contains(dividendLabel))).toBe(
      false,
    );
    expect(screen.getByRole("button", { name: "取消買入" })).toBeTruthy();
  });

  it("cancels a buy after confirm, keeps dividends, and restores the tank", async () => {
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      ...BASE_STATE,
      transactions: [
        {
          id: "buy1",
          date: "2026-01-01",
          category_id: "system-buy",
          amount: -5000,
          source_funding_id: "cash",
          dest_funding_id: null,
          description: null,
          currency: "TWD",
          exchange_rate: 1,
          updated_at: 1,
          is_deleted: 0,
          kind: "buy",
          position_id: "pos1",
          quantity: 10,
        },
        {
          id: "div1",
          date: "2026-02-01",
          category_id: "cat_realized",
          amount: 100,
          source_funding_id: "cash",
          dest_funding_id: null,
          description: null,
          currency: "TWD",
          exchange_rate: 1,
          updated_at: 1,
          is_deleted: 0,
          kind: "dividend",
          position_id: "pos1",
          quantity: null,
        },
      ],
    });
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    const user = userEvent.setup();
    renderDialog(
      <PositionDetailDialog view={currentView()} onClose={() => {}} />,
    );
    await user.click(screen.getByRole("button", { name: "取消買入" }));
    confirm.mockRestore();

    expect(screen.queryByText("買入")).toBeNull();
    expect(screen.getByText("配息")).toBeTruthy();
    const state = useFinanceStore.getState();
    expect(state.transactions.find((t) => t.id === "buy1")?.is_deleted).toBe(1);
    expect(state.positions.find((p) => p.id === "pos1")?.quantity).toBe(0);
    expect(state.positions.find((p) => p.id === "pos1")?.cost_basis).toBe(0);
    expect(state.fundingLocations.find((f) => f.id === "cash")?.balance).toBe(
      15000,
    );
  });

  it("leaves the buy in place when confirm is dismissed", async () => {
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      ...BASE_STATE,
      transactions: [
        {
          id: "buy1",
          date: "2026-01-01",
          category_id: "system-buy",
          amount: -5000,
          source_funding_id: "cash",
          dest_funding_id: null,
          description: null,
          currency: "TWD",
          exchange_rate: 1,
          updated_at: 1,
          is_deleted: 0,
          kind: "buy",
          position_id: "pos1",
          quantity: 10,
        },
      ],
    });
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const user = userEvent.setup();
    renderDialog(
      <PositionDetailDialog view={currentView()} onClose={() => {}} />,
    );
    await user.click(screen.getByRole("button", { name: "取消買入" }));
    confirm.mockRestore();

    expect(screen.getByText("買入")).toBeTruthy();
    expect(
      useFinanceStore.getState().transactions.find((t) => t.id === "buy1")
        ?.is_deleted,
    ).toBe(0);
    expect(
      useFinanceStore.getState().fundingLocations.find((f) => f.id === "cash")
        ?.balance,
    ).toBe(10000);
  });

  it("shows an error and keeps the buy when cancel would oversell", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    const user = userEvent.setup();
    renderDialog(
      <PositionDetailDialog view={currentView()} onClose={() => {}} />,
    );
    await user.click(screen.getByRole("button", { name: "取消買入" }));
    confirm.mockRestore();

    expect(screen.getByRole("alert").textContent).toContain("賣超");
    expect(
      useFinanceStore.getState().transactions.find((t) => t.id === "buy1")
        ?.is_deleted,
    ).toBe(0);
    expect(
      useFinanceStore.getState().fundingLocations.find((f) => f.id === "cash")
        ?.balance,
    ).toBe(10000);
  });
});

describe("PositionDetailDialog fund NAV freshness row (013-fund-nav-sync T028)", () => {
  beforeEach(() => {
    setPersonalReadsReady(false);
  });

  afterEach(() => {
    cleanup();
  });

  it("shows no freshness row for an unlinked instrument", () => {
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      ...BASE_STATE,
      transactions: [],
    });
    renderDialog(
      <PositionDetailDialog view={currentView()} onClose={() => {}} />,
    );
    expect(screen.queryByText("淨值資料來源")).toBeNull();
  });

  it("shows 尚未同步 for a linked-but-unsynced fund", () => {
    const baseInstrument = BASE_STATE.instruments?.[0];
    if (!baseInstrument) throw new Error("BASE_STATE.instruments[0] missing");
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      ...BASE_STATE,
      instruments: [
        {
          ...baseInstrument,
          asset_class: "fund",
          data_source_provider: "sitca_fund",
          data_source_code: "DIOB2",
          last_synced_nav_date: null,
        },
      ],
      transactions: [],
    });
    renderDialog(
      <PositionDetailDialog view={currentView()} onClose={() => {}} />,
    );
    expect(screen.getByText("淨值資料來源")).toBeTruthy();
    expect(screen.getByText("尚未同步")).toBeTruthy();
  });

  it("shows the NAV date and provider label for a linked-and-synced fund", () => {
    const baseInstrument = BASE_STATE.instruments?.[0];
    if (!baseInstrument) throw new Error("BASE_STATE.instruments[0] missing");
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      ...BASE_STATE,
      instruments: [
        {
          ...baseInstrument,
          asset_class: "fund",
          data_source_provider: "sitca_fund",
          data_source_code: "DIOB2",
          last_synced_nav_date: "2026-08-06",
        },
      ],
      transactions: [],
    });
    renderDialog(
      <PositionDetailDialog view={currentView()} onClose={() => {}} />,
    );
    expect(screen.getByText("淨值資料來源")).toBeTruthy();
    expect(
      screen.getByText("2026-08-06 · 投信投顧公會（境內基金）"),
    ).toBeTruthy();
  });

  it("shows 收盤價資料來源 and provider label for a linked-and-synced TWD ETF", () => {
    const baseInstrument = BASE_STATE.instruments?.[0];
    if (!baseInstrument) throw new Error("BASE_STATE.instruments[0] missing");
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      ...BASE_STATE,
      instruments: [
        {
          ...baseInstrument,
          symbol: "0050",
          currency: "TWD",
          asset_class: "etf",
          data_source_provider: "tw_stock",
          data_source_code: "0050",
          last_synced_nav_date: "2026-12-15",
        },
      ],
      transactions: [],
    });
    renderDialog(
      <PositionDetailDialog view={currentView()} onClose={() => {}} />,
    );
    expect(screen.getByText("收盤價資料來源")).toBeTruthy();
    expect(screen.getByText("2026-12-15 · 台灣證交所／櫃買")).toBeTruthy();
  });

  it("shows closing price source label for linked us_stock instrument", () => {
    const baseInstrument = BASE_STATE.instruments?.[0];
    if (!baseInstrument) throw new Error("BASE_STATE.instruments[0] missing");
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      ...BASE_STATE,
      instruments: [
        {
          ...baseInstrument,
          symbol: "VOO",
          currency: "USD",
          asset_class: "etf",
          data_source_provider: "us_stock",
          data_source_code: "VOO",
          last_synced_nav_date: "2026-12-15",
        },
      ],
      transactions: [],
    });
    renderDialog(
      <PositionDetailDialog view={currentView()} onClose={() => {}} />,
    );
    expect(screen.getByText("收盤價資料來源")).toBeTruthy();
    expect(screen.getByText("2026-12-15 · Finnhub（美股）")).toBeTruthy();
  });
});

describe("PositionDetailDialog dividend summary, description, and deletion (137-personal-dividend-record)", () => {
  beforeEach(() => {
    setPersonalReadsReady(false);
  });

  afterEach(() => {
    cleanup();
  });

  function etfView(
    overrides?: Partial<NonNullable<SystemState["instruments"]>[number]>,
  ) {
    const baseInstrument = BASE_STATE.instruments?.[0];
    if (!baseInstrument) throw new Error("BASE_STATE.instruments[0] missing");
    return getPositionViews({
      instruments: [
        {
          ...baseInstrument,
          symbol: "0056",
          name: "元大高股息",
          asset_class: "etf",
          ...overrides,
        },
      ],
      positions: BASE_STATE.positions ?? [],
    })[0];
  }

  it("shows 累計配息 summary (excluding deleted), custom description, and respects amountsVisible=false", () => {
    const view = etfView();
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      ...BASE_STATE,
      instruments: [view.instrument],
      transactions: [
        {
          id: "div-pos1-1",
          date: "2026-01-15",
          category_id: "cat_realized",
          amount: 300,
          source_funding_id: "cash",
          dest_funding_id: null,
          description: "Q1季配",
          currency: "TWD",
          exchange_rate: 1,
          updated_at: 1,
          is_deleted: 0,
          kind: "dividend",
          position_id: "pos1",
          quantity: null,
        },
        {
          id: "div-pos1-2",
          date: "2026-02-15",
          category_id: "cat_realized",
          amount: 200,
          source_funding_id: "cash",
          dest_funding_id: null,
          description: "配息",
          currency: "TWD",
          exchange_rate: 1,
          updated_at: 2,
          is_deleted: 0,
          kind: "dividend",
          position_id: "pos1",
          quantity: null,
        },
        {
          id: "div-pos1-del",
          date: "2026-03-15",
          category_id: "cat_realized",
          amount: 999,
          source_funding_id: "cash",
          dest_funding_id: null,
          description: "已刪除",
          currency: "TWD",
          exchange_rate: 1,
          updated_at: 3,
          is_deleted: 1,
          kind: "dividend",
          position_id: "pos1",
          quantity: null,
        },
      ],
    });

    const { rerender } = renderDialog(
      <PositionDetailDialog view={view} amountsVisible onClose={() => {}} />,
    );
    expect(screen.getByText("累計配息")).toBeTruthy();
    expect(screen.getByText("NT$ 500")).toBeTruthy();
    expect(screen.getByText(/Q1季配/)).toBeTruthy();

    rerender(
      <PositionDetailDialog
        view={view}
        amountsVisible={false}
        onClose={() => {}}
      />,
    );
    expect(screen.queryByText("NT$ 500")).toBeNull();
    expect(screen.queryByText("NT$ +300")).toBeNull();
  });

  it("deletes cash dividend after confirm and restores funding balance", async () => {
    const view = etfView();
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      ...BASE_STATE,
      instruments: [view.instrument],
      transactions: [
        {
          id: "div-pos1-1",
          date: "2026-01-15",
          category_id: "cat_realized",
          amount: 400,
          source_funding_id: "cash",
          dest_funding_id: null,
          description: "配息",
          currency: "TWD",
          exchange_rate: 1,
          updated_at: 1,
          is_deleted: 0,
          kind: "dividend",
          position_id: "pos1",
          quantity: null,
        },
      ],
    });

    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    const user = userEvent.setup();
    renderDialog(<PositionDetailDialog view={view} onClose={() => {}} />);

    await user.click(screen.getByRole("button", { name: "刪除配息" }));
    confirm.mockRestore();

    expect(screen.queryByText("刪除配息")).toBeNull();
    const state = useFinanceStore.getState();
    expect(
      state.transactions.find((t) => t.id === "div-pos1-1")?.is_deleted,
    ).toBe(1);
    expect(state.fundingLocations.find((f) => f.id === "cash")?.balance).toBe(
      9600,
    );
  });

  it("deletes DRIP dividend atomically after confirm and blocks oversell with alert", async () => {
    const view = etfView();
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      ...BASE_STATE,
      instruments: [view.instrument],
      positions: [
        {
          id: "pos1",
          instrument_id: "inst1",
          quantity: 12,
          cost_basis: 5200,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      transactions: [
        {
          id: "buy-pos1-1",
          date: "2026-01-01",
          category_id: "system-buy",
          amount: -5000,
          source_funding_id: "cash",
          dest_funding_id: null,
          description: "買入",
          currency: "TWD",
          exchange_rate: 1,
          updated_at: 1,
          is_deleted: 0,
          kind: "buy",
          position_id: "pos1",
          quantity: 10,
        },
        {
          id: "div-pos1-2",
          date: "2026-01-10",
          category_id: "cat_realized",
          amount: 200,
          source_funding_id: "cash",
          dest_funding_id: null,
          description: "配息",
          currency: "TWD",
          exchange_rate: 1,
          updated_at: 2,
          is_deleted: 0,
          kind: "dividend",
          position_id: "pos1",
          quantity: null,
        },
        {
          id: "drip-pos1-2",
          date: "2026-01-10",
          category_id: "system-buy",
          amount: -200,
          source_funding_id: "cash",
          dest_funding_id: null,
          description: "配息再投資",
          currency: "TWD",
          exchange_rate: 1,
          updated_at: 2,
          is_deleted: 0,
          kind: "buy",
          position_id: "pos1",
          quantity: 2,
        },
      ],
    });

    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    const user = userEvent.setup();
    renderDialog(<PositionDetailDialog view={view} onClose={() => {}} />);

    await user.click(screen.getByRole("button", { name: "刪除配息" }));
    confirm.mockRestore();

    const state = useFinanceStore.getState();
    expect(
      state.transactions.find((t) => t.id === "div-pos1-2")?.is_deleted,
    ).toBe(1);
    expect(
      state.transactions.find((t) => t.id === "drip-pos1-2")?.is_deleted,
    ).toBe(1);
    expect(state.positions[0].quantity).toBe(10);
    expect(state.positions[0].cost_basis).toBe(5000);
    expect(state.fundingLocations.find((f) => f.id === "cash")?.balance).toBe(
      10000,
    );

    // Oversell guard test
    cleanup();
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      ...BASE_STATE,
      instruments: [view.instrument],
      positions: [
        {
          id: "pos1",
          instrument_id: "inst1",
          quantity: 1,
          cost_basis: 500,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      transactions: [
        {
          id: "buy-pos1-1",
          date: "2026-01-01",
          category_id: "system-buy",
          amount: -5000,
          source_funding_id: "cash",
          dest_funding_id: null,
          description: "買入",
          currency: "TWD",
          exchange_rate: 1,
          updated_at: 1,
          is_deleted: 0,
          kind: "buy",
          position_id: "pos1",
          quantity: 10,
        },
        {
          id: "div-pos1-2",
          date: "2026-01-10",
          category_id: "cat_realized",
          amount: 200,
          source_funding_id: "cash",
          dest_funding_id: null,
          description: "配息",
          currency: "TWD",
          exchange_rate: 1,
          updated_at: 2,
          is_deleted: 0,
          kind: "dividend",
          position_id: "pos1",
          quantity: null,
        },
        {
          id: "drip-pos1-2",
          date: "2026-01-10",
          category_id: "system-buy",
          amount: -200,
          source_funding_id: "cash",
          dest_funding_id: null,
          description: "配息再投資",
          currency: "TWD",
          exchange_rate: 1,
          updated_at: 2,
          is_deleted: 0,
          kind: "buy",
          position_id: "pos1",
          quantity: 2,
        },
        {
          id: "sell-pos1-3",
          date: "2026-01-20",
          category_id: "system-sell",
          amount: 5500,
          source_funding_id: "cash",
          dest_funding_id: null,
          description: "賣出",
          currency: "TWD",
          exchange_rate: 1,
          updated_at: 3,
          is_deleted: 0,
          kind: "sell",
          position_id: "pos1",
          quantity: 11,
        },
      ],
    });

    const confirmOversell = vi.spyOn(window, "confirm").mockReturnValue(true);
    renderDialog(<PositionDetailDialog view={view} onClose={() => {}} />);
    await user.click(screen.getByRole("button", { name: "刪除配息" }));
    confirmOversell.mockRestore();

    expect(screen.getByRole("alert").textContent).toContain("賣超");
    expect(
      useFinanceStore.getState().transactions.find((t) => t.id === "div-pos1-2")
        ?.is_deleted,
    ).toBe(0);
  });

  it("does not show 取消買入 button on drip-* rows", () => {
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      ...BASE_STATE,
      positions: [
        {
          id: "pos1",
          instrument_id: "inst1",
          quantity: 12,
          cost_basis: 5200,
          updated_at: 2,
          is_deleted: 0,
        },
      ],
      transactions: [
        {
          id: "buy-pos1-1",
          date: "2026-01-01",
          category_id: "system-buy",
          amount: -5000,
          source_funding_id: "cash",
          dest_funding_id: null,
          description: "買入",
          currency: "TWD",
          exchange_rate: 1,
          updated_at: 1,
          is_deleted: 0,
          kind: "buy",
          position_id: "pos1",
          quantity: 10,
        },
        {
          id: "div-pos1-2",
          date: "2026-01-10",
          category_id: "cat_realized",
          amount: 200,
          source_funding_id: "cash",
          dest_funding_id: null,
          description: "配息",
          currency: "TWD",
          exchange_rate: 1,
          updated_at: 2,
          is_deleted: 0,
          kind: "dividend",
          position_id: "pos1",
          quantity: null,
        },
        {
          id: "drip-pos1-2",
          date: "2026-01-10",
          category_id: "system-buy",
          amount: -200,
          source_funding_id: "cash",
          dest_funding_id: null,
          description: "配息再投資",
          currency: "TWD",
          exchange_rate: 1,
          updated_at: 2,
          is_deleted: 0,
          kind: "buy",
          position_id: "pos1",
          quantity: 2,
        },
      ],
    });

    const view = currentView();
    renderDialog(<PositionDetailDialog view={view} onClose={() => {}} />);

    // Only the regular buy-pos1-1 row should have 取消買入; drip-pos1-2 must not.
    const cancelBuyButtons = screen.getAllByRole("button", {
      name: "取消買入",
    });
    expect(cancelBuyButtons).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: "刪除配息" })).toHaveLength(1);

    // Regular buy row is editable (rendered as a button), whereas drip-* row is not editable.
    expect(screen.getByRole("button", { name: /數量 10/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /數量 2/ })).toBeNull();
  });
});
