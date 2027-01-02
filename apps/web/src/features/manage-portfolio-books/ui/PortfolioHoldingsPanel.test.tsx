import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_STATE } from "@/shared/model/finance/persistMerge";
import { useFinanceStore } from "@/shared/model/finance/store";
import PortfolioHoldingsPanel from "./PortfolioHoldingsPanel";

vi.mock("@/shared/lib/useSharedReadQuery", () => ({
  useSharedReadsEnabled: () => false,
  useMergedPortfolioHoldings: (opts: {
    bookId: string | null;
    storeInstruments: unknown[];
    storePositions: unknown[];
    storeTrades: unknown[];
  }) => ({
    value: {
      instruments: opts.storeInstruments,
      positions: opts.storePositions,
      trades: opts.storeTrades,
    },
    loading: false,
    error: null,
  }),
  useMergedBookCapitalEvents: (store: unknown[]) => ({
    value: store,
    loading: false,
    error: null,
  }),
}));

function renderPanel(canEdit = true) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <PortfolioHoldingsPanel
        bookId="book-1"
        bookCurrency="TWD"
        canEdit={canEdit}
        userId="u-1"
      />
    </QueryClientProvider>,
  );
}

describe("PortfolioHoldingsPanel", () => {
  beforeEach(() => {
    useFinanceStore.setState({
      ...DEFAULT_STATE,
      fundingLocations: [
        {
          id: "tank-1",
          name: "Cash",
          kind: "bank_account",
          bank_id: null,
          currency: "TWD",
          balance: 50000,
          card_last4: null,
          can_pay: 1,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      portfolioBooks: [
        {
          id: "book-1",
          name: "Family",
          currency: "TWD",
          status: "open",
          owner_user_id: "u-1",
          sharing_paused: 0,
          sharing_paused_at: null,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
    });
  });

  it("allows adding an instrument, filtering by asset class, and recording a buy without touching personal tanks", async () => {
    const user = userEvent.setup();
    renderPanel(true);

    expect(screen.getByText(/尚無投資標的|No holdings yet/i)).toBeTruthy();

    await user.click(
      screen.getByRole("button", { name: /新增標的|Add instrument/i }),
    );
    await user.type(screen.getByPlaceholderText(/0050/i), "2330");
    await user.type(
      screen.getByPlaceholderText(/元大台灣50|Yuanta Taiwan 50/i),
      "TSMC",
    );
    await user.click(screen.getByRole("button", { name: /儲存|Save/i }));

    await waitFor(() => {
      expect(screen.getByText("2330")).toBeTruthy();
    });

    // Record a buy trade
    await user.click(screen.getByRole("button", { name: /買入|Buy/i }));
    const inputs = screen.getAllByRole("spinbutton");
    await user.type(inputs[0], "10");
    await user.type(inputs[1], "1000");
    await user.click(screen.getByRole("button", { name: /儲存|Save/i }));

    await waitFor(() => {
      expect(useFinanceStore.getState().portfolioTrades).toHaveLength(1);
    });
    // Personal tank balance untouched
    expect(useFinanceStore.getState().fundingLocations[0]?.balance).toBe(50000);
    expect(useFinanceStore.getState().transactions).toHaveLength(0);
    expect(useFinanceStore.getState().portfolioCapitalEvents).toHaveLength(0);

    // Filter to Fund hides Stock 2330
    await user.click(screen.getByRole("button", { name: /^基金$|^Fund$/i }));
    expect(screen.queryByText("2330")).toBeNull();
    await user.click(screen.getByRole("button", { name: /^全部$|^All$/i }));
    expect(screen.getByText("2330")).toBeTruthy();
    // Summary amounts include book currency symbol (NT$)
    expect(screen.getAllByText(/NT\$/).length).toBeGreaterThanOrEqual(6);
  });

  it("hides mutating controls when read-only (canEdit=false)", () => {
    useFinanceStore.setState({
      portfolioInstruments: [
        {
          id: "pinstr-1",
          book_id: "book-1",
          symbol: "0050",
          name: "Yuanta Taiwan 50",
          currency: "TWD",
          asset_class: "etf",
          last_price: 200,
          last_price_at: 1,
          data_source_provider: null,
          data_source_code: null,
          last_synced_nav_date: null,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
    });
    renderPanel(false);
    expect(screen.getByText("0050")).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: /新增標的|Add instrument/i }),
    ).toBeNull();
    expect(screen.queryByRole("button", { name: /買入|Buy/i })).toBeNull();
    expect(screen.getByRole("button", { name: /明細|Details/i })).toBeTruthy();
  });
});
