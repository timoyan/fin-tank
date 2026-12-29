import {
  cleanup,
  render as rtlRender,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import PersonalPortfolioPanel from "@/features/portfolio-actions/ui/PersonalPortfolioPanel";
import { fetchFundNav, searchOfficialFunds } from "@/shared/api/fundNav";
import { useFinanceStore } from "@/shared/model/finance/financeStore";
import { DEFAULT_STATE } from "@/shared/model/finance/persistMerge";
import { utcInstantToLocalYmd } from "@/shared/model/finance/scheduleTime";
import { createQueryClientWrapper } from "@/test/withQueryClient";

/** Domain hooks need a QueryClient. */
const render = (ui: ReactElement) =>
  rtlRender(ui, { wrapper: createQueryClientWrapper() });

/** Section spinner clears once the catalog GET fails or settles. */
async function settle() {
  await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
}

vi.mock("@/shared/api/fundNav", () => ({
  fetchFundNav: vi.fn(),
  searchOfficialFunds: vi.fn(),
}));

const mockFetchFundNav = vi.mocked(fetchFundNav);
const mockSearchOfficialFunds = vi.mocked(searchOfficialFunds);

beforeEach(() => {
  mockFetchFundNav.mockReset();
  mockSearchOfficialFunds.mockReset();
  mockFetchFundNav.mockResolvedValue({
    ok: false,
    provider: "sitca_fund",
    code: "unused",
    error: "not stubbed",
  });
  mockSearchOfficialFunds.mockResolvedValue({
    ok: true,
    provider: "sitca_fund",
    results: [],
  });
});

describe("PersonalPortfolioPanel detail dialog", () => {
  beforeEach(() => {
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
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
    });
  });

  afterEach(() => {
    cleanup();
  });

  it("hides one holding and shows it from the hidden list", async () => {
    const user = userEvent.setup();
    const state = useFinanceStore.getState();
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      instruments: [
        ...state.instruments,
        {
          id: "inst2",
          symbol: "0050",
          name: "台灣50",
          currency: "TWD",
          asset_class: "etf",
          last_price: 100,
          last_price_at: 1,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      positions: [
        ...state.positions,
        {
          id: "pos2",
          instrument_id: "inst2",
          quantity: 1,
          cost_basis: 100,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      fundingLocations: state.fundingLocations,
    });
    render(<PersonalPortfolioPanel />);
    await settle();
    expect(screen.getByText("2330 台積電")).toBeTruthy();
    expect(screen.getByText("0050 台灣50")).toBeTruthy();
    await user.click(
      screen.getByRole("button", { name: "切換2330 台積電顯示" }),
    );
    expect(screen.queryByText("2330 台積電")).toBeNull();
    expect(screen.getByText("0050 台灣50")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "已隱藏列表" }));
    expect(screen.getByText("2330 台積電")).toBeTruthy();
    expect(screen.queryByText("0050 台灣50")).toBeNull();
    await user.click(
      screen.getByRole("button", { name: "切換2330 台積電顯示" }),
    );
    expect(screen.getByText("2330 台積電")).toBeTruthy();
    expect(screen.getByText("0050 台灣50")).toBeTruthy();
  });

  it("opens detail on row click without buy/sell/price dialog", async () => {
    const user = userEvent.setup();
    render(<PersonalPortfolioPanel />);
    expect(screen.getByText("2330 台積電")).toBeTruthy();
    await settle();
    await user.click(screen.getByText("2330 台積電"));
    const dialog = screen.getByRole("dialog", { name: /持倉詳情/ });
    expect(within(dialog).getByText("2330 台積電")).toBeTruthy();
    expect(within(dialog).queryByText("確定")).toBeNull();
    expect(screen.getByRole("button", { name: "加碼" })).toBeTruthy();
    await user.click(
      within(dialog).getAllByRole("button", { name: "關閉" })[0],
    );
    expect(screen.queryByRole("dialog", { name: /持倉詳情/ })).toBeNull();
  });

  it("closes detail when opening buy dialog from 加碼 (FR-008)", async () => {
    const user = userEvent.setup();
    render(<PersonalPortfolioPanel />);
    await settle();
    await user.click(screen.getByText("2330 台積電"));
    expect(screen.getByRole("dialog", { name: /持倉詳情/ })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "加碼" }));
    expect(screen.queryByRole("dialog", { name: /持倉詳情/ })).toBeNull();
    expect(screen.getByRole("heading", { name: "買入" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "確定" })).toBeTruthy();
  });
});

function fundState(
  overrides?: Partial<(typeof DEFAULT_STATE)["instruments"][number]>,
) {
  return {
    ...DEFAULT_STATE,
    instruments: [
      {
        id: "inst_fund",
        symbol: "ESI069",
        name: "瀚亞高科技基金",
        currency: "TWD" as const,
        asset_class: "fund" as const,
        last_price: 100,
        last_price_at: 1,
        data_source_provider: null,
        data_source_code: null,
        last_synced_nav_date: null,
        updated_at: 1,
        is_deleted: 0,
        ...overrides,
      },
    ],
    positions: [
      {
        id: "pos_fund",
        instrument_id: "inst_fund",
        quantity: 10,
        cost_basis: 1000,
        updated_at: 1,
        is_deleted: 0,
      },
    ],
    fundingLocations: [
      {
        id: "cash",
        name: "現金",
        kind: "cash" as const,
        bank_id: null,
        currency: "TWD" as const,
        balance: 10000,
        card_last4: null,
        can_pay: 1,
        updated_at: 1,
        is_deleted: 0,
      },
    ],
  };
}

describe("PersonalPortfolioPanel fund NAV data-source link (US1 T018)", () => {
  afterEach(() => {
    cleanup();
  });

  it("資料來源 entry renders for TWD and USD stock/etf and hides for unsupported currencies", () => {
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      instruments: [
        {
          id: "inst_usd_stock",
          symbol: "AAPL",
          name: "Apple",
          currency: "USD",
          asset_class: "stock",
          last_price: 200,
          last_price_at: 1,
          updated_at: 1,
          is_deleted: 0,
        },
        {
          id: "inst_tw_stock",
          symbol: "2330",
          name: "台積電",
          currency: "TWD",
          asset_class: "stock",
          last_price: 600,
          last_price_at: 1,
          updated_at: 1,
          is_deleted: 0,
        },
        {
          id: "inst_jpy_stock",
          symbol: "7203",
          name: "Toyota",
          currency: "JPY",
          asset_class: "stock",
          last_price: 2500,
          last_price_at: 1,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      positions: [
        {
          id: "pos_usd",
          instrument_id: "inst_usd_stock",
          quantity: 1,
          cost_basis: 200,
          updated_at: 1,
          is_deleted: 0,
        },
        {
          id: "pos_tw",
          instrument_id: "inst_tw_stock",
          quantity: 10,
          cost_basis: 5000,
          updated_at: 1,
          is_deleted: 0,
        },
        {
          id: "pos_jpy",
          instrument_id: "inst_jpy_stock",
          quantity: 10,
          cost_basis: 25000,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
    });
    render(<PersonalPortfolioPanel />);
    expect(screen.getAllByRole("button", { name: "資料來源" })).toHaveLength(2);
  });

  it("successful link shows the stored fund code and enables 立即同步/解除連結", async () => {
    const user = userEvent.setup();
    useFinanceStore.getState().importState(fundState());
    mockFetchFundNav.mockResolvedValue({
      ok: true,
      provider: "sitca_fund",
      code: "DIOB2",
      price: 153.83,
      currency: "TWD",
      asOfDate: "2026-08-06",
      fundName: "測試基金",
    });
    render(<PersonalPortfolioPanel />);
    await settle();
    await user.click(screen.getByRole("button", { name: "資料來源" }));
    expect(
      screen.getAllByText("投信投顧公會（境內基金）").length,
    ).toBeGreaterThan(0);
    expect(screen.queryByText("基富通")).toBeNull();
    await user.type(screen.getByPlaceholderText("例如 92003102"), "DIOB2");
    await user.click(screen.getByRole("button", { name: "儲存" }));

    await waitFor(() =>
      expect(useFinanceStore.getState().instruments[0].data_source_code).toBe(
        "DIOB2",
      ),
    );
    expect(useFinanceStore.getState().instruments[0].last_price).toBe(153.83);
    expect(useFinanceStore.getState().instruments[0].name).toBe(
      "瀚亞高科技基金",
    );
    expect(screen.getByRole("button", { name: "解除連結" })).toBeTruthy();
    expect(
      screen.getByRole("button", { name: /立即同步|請稍後再試/ }),
    ).toBeTruthy();
    expect(screen.getByText(/測試基金/)).toBeTruthy();
  });

  it("switches fund provider to tdcc_fund, searches, selects a result, and submits", async () => {
    const user = userEvent.setup();
    useFinanceStore.getState().importState(fundState());
    mockSearchOfficialFunds.mockResolvedValue({
      ok: true,
      provider: "tdcc_fund",
      results: [
        {
          code: "LU0096353940",
          name: "安聯收益成長基金(台幣)",
          currency: "TWD",
          price: 10.45,
          asOfDate: "2026-12-22",
        },
      ],
    });
    mockFetchFundNav.mockResolvedValue({
      ok: true,
      provider: "tdcc_fund",
      code: "LU0096353940",
      price: 10.45,
      currency: "TWD",
      asOfDate: "2026-12-22",
      fundName: "安聯收益成長基金(台幣)",
    });

    render(<PersonalPortfolioPanel />);
    await settle();
    await user.click(screen.getByRole("button", { name: "資料來源" }));

    // Switch AppSelect from sitca_fund to tdcc_fund.
    // Wait for close so Ark Select focus restore cannot drop the second
    // character of the search query under full-suite load.
    const providerSelect = screen.getByRole("combobox");
    await user.click(providerSelect);
    await user.click(
      await screen.findByRole("option", { name: "集保結算所（境外基金）" }),
    );
    await waitFor(() => {
      expect(providerSelect).toHaveAttribute("aria-expanded", "false");
      expect(screen.queryByRole("listbox")).toBeNull();
    });

    const searchInput = await screen.findByPlaceholderText(
      "例如 安聯收益成長 或 LU0096",
    );
    await user.click(searchInput);
    await user.paste("安聯");
    expect(searchInput).toHaveValue("安聯");
    await user.click(screen.getByRole("button", { name: "搜尋" }));

    await waitFor(() =>
      expect(mockSearchOfficialFunds).toHaveBeenCalledWith(
        "tdcc_fund",
        "安聯",
        "TWD",
      ),
    );
    const resultBtn = await screen.findByRole("button", {
      name: /安聯收益成長基金\(台幣\)/,
    });
    await user.click(resultBtn);
    await user.click(screen.getByRole("button", { name: "儲存" }));

    await waitFor(() =>
      expect(useFinanceStore.getState().instruments[0].data_source_code).toBe(
        "LU0096353940",
      ),
    );
    expect(useFinanceStore.getState().instruments[0].data_source_provider).toBe(
      "tdcc_fund",
    );
    expect(mockFetchFundNav).toHaveBeenCalledWith("tdcc_fund", "LU0096353940");
  });

  it("failed link validation does not store provider", async () => {
    const user = userEvent.setup();
    useFinanceStore.getState().importState(fundState());
    mockFetchFundNav.mockResolvedValue({
      ok: false,
      provider: "sitca_fund",
      code: "DIOB2",
      error: "查無此基金淨值資料",
    });
    render(<PersonalPortfolioPanel />);
    await settle();
    await user.click(screen.getByRole("button", { name: "資料來源" }));
    await user.type(screen.getByPlaceholderText("例如 92003102"), "DIOB2");
    await user.click(screen.getByRole("button", { name: "儲存" }));
    await screen.findByRole("alert");
    expect(
      useFinanceStore.getState().instruments[0].data_source_provider,
    ).toBeFalsy();
    expect(useFinanceStore.getState().instruments[0].last_price).toBe(100);
  });

  it("successful sync updates the displayed price and NAV date", async () => {
    const user = userEvent.setup();
    useFinanceStore.getState().importState(
      fundState({
        data_source_provider: "sitca_fund",
        data_source_code: "DIOB2",
      }),
    );
    mockFetchFundNav.mockResolvedValue({
      ok: true,
      provider: "sitca_fund",
      code: "DIOB2",
      price: 153.83,
      currency: "TWD",
      asOfDate: "2026-08-06",
    });
    render(<PersonalPortfolioPanel />);
    await settle();
    await user.click(screen.getByRole("button", { name: "資料來源" }));
    await user.click(screen.getByRole("button", { name: "立即同步" }));

    await waitFor(() =>
      expect(
        useFinanceStore.getState().instruments[0].last_synced_nav_date,
      ).toBe("2026-08-06"),
    );
    expect(useFinanceStore.getState().instruments[0].last_price).toBe(153.83);
  });

  it("failed sync shows the error message and leaves the price unchanged", async () => {
    const user = userEvent.setup();
    useFinanceStore.getState().importState(
      fundState({
        data_source_provider: "sitca_fund",
        data_source_code: "DIOB2",
      }),
    );
    mockFetchFundNav.mockResolvedValue({
      ok: false,
      provider: "sitca_fund",
      code: "DIOB2",
      error: "同步失敗，來源網站目前無法連線或格式已變更",
    });
    render(<PersonalPortfolioPanel />);
    await settle();
    await user.click(screen.getByRole("button", { name: "資料來源" }));
    await user.click(screen.getByRole("button", { name: "立即同步" }));

    await screen.findByRole("alert");
    expect(screen.getByRole("alert").textContent).toMatch(/同步失敗/);
    expect(useFinanceStore.getState().instruments[0].last_price).toBe(100);
  });

  it("clicking sync twice in quick succession disables the second click", async () => {
    const user = userEvent.setup();
    // Recent last_synced_nav_date so the T031 mount-effect auto-sync does not
    // also fire and confound this button-cooldown assertion.
    const taipeiParts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Taipei",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date());
    const recentIsoDate = `${taipeiParts.find((p) => p.type === "year")?.value}-${taipeiParts.find((p) => p.type === "month")?.value}-${taipeiParts.find((p) => p.type === "day")?.value}`;
    useFinanceStore.getState().importState(
      fundState({
        data_source_provider: "sitca_fund",
        data_source_code: "DIOB2",
        last_synced_nav_date: recentIsoDate,
      }),
    );
    mockFetchFundNav.mockResolvedValue({
      ok: true,
      provider: "sitca_fund",
      code: "DIOB2",
      price: 153.83,
      currency: "TWD",
      asOfDate: "2026-08-06",
    });
    render(<PersonalPortfolioPanel />);
    await settle();
    await user.click(screen.getByRole("button", { name: "資料來源" }));
    await user.click(screen.getByRole("button", { name: "立即同步" }));

    expect(screen.getByRole("button", { name: "請稍後再試" })).toHaveProperty(
      "disabled",
      true,
    );
    expect(mockFetchFundNav).toHaveBeenCalledTimes(1);
  });

  it("unlinking returns the row to manual 設定價格 (改市價) behavior", async () => {
    const user = userEvent.setup();
    useFinanceStore.getState().importState(
      fundState({
        data_source_provider: "sitca_fund",
        data_source_code: "DIOB2",
        last_synced_nav_date: "2026-08-06",
      }),
    );
    render(<PersonalPortfolioPanel />);
    await settle();
    await user.click(screen.getByRole("button", { name: "資料來源" }));
    await user.click(screen.getByRole("button", { name: "解除連結" }));

    const inst = useFinanceStore.getState().instruments[0];
    expect(inst.data_source_provider).toBeNull();
    expect(inst.last_price).toBe(100);

    await user.click(screen.getByRole("button", { name: "改市價" }));
    expect(screen.getByRole("heading", { name: "更新市價" })).toBeTruthy();
  });
});

describe("PersonalPortfolioPanel fund NAV freshness badge (US3 T026)", () => {
  afterEach(() => {
    cleanup();
  });

  it("renders unchanged for an unlinked fund (no badge)", () => {
    useFinanceStore.getState().importState(fundState());
    render(<PersonalPortfolioPanel />);
    expect(screen.queryByText("尚未同步")).toBeNull();
  });

  it("renders 尚未同步 for a linked-but-unsynced fund", () => {
    useFinanceStore.getState().importState(
      fundState({
        data_source_provider: "sitca_fund",
        data_source_code: "DIOB2",
      }),
    );
    render(<PersonalPortfolioPanel />);
    expect(screen.getByText("尚未同步")).toBeTruthy();
  });

  it("renders the NAV date + provider label for a linked-and-synced fund", () => {
    useFinanceStore.getState().importState(
      fundState({
        data_source_provider: "sitca_fund",
        data_source_code: "DIOB2",
        last_synced_nav_date: "2026-08-06",
      }),
    );
    render(<PersonalPortfolioPanel />);
    expect(
      screen.getByText("2026-08-06 · 投信投顧公會（境內基金）"),
    ).toBeTruthy();
  });
});

describe("PersonalPortfolioPanel mount-time freshness auto-sync (US3 T032 / FR-013)", () => {
  afterEach(() => {
    cleanup();
  });

  it("triggers a sync on mount for a linked fund with no last_synced_nav_date, updating the row on success", async () => {
    useFinanceStore.getState().importState(
      fundState({
        data_source_provider: "sitca_fund",
        data_source_code: "DIOB2",
        last_synced_nav_date: null,
      }),
    );
    mockFetchFundNav.mockResolvedValue({
      ok: true,
      provider: "sitca_fund",
      code: "DIOB2",
      price: 153.83,
      currency: "TWD",
      asOfDate: "2026-08-06",
    });
    render(<PersonalPortfolioPanel />);

    // renders synchronously with the existing price before the mock resolves
    expect(screen.getByText("尚未同步")).toBeTruthy();

    await waitFor(() => expect(mockFetchFundNav).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(
        screen.getByText("2026-08-06 · 投信投顧公會（境內基金）"),
      ).toBeTruthy(),
    );
  });

  it("triggers a sync on mount for a linked fund synced >24h ago", async () => {
    useFinanceStore.getState().importState(
      fundState({
        data_source_provider: "sitca_fund",
        data_source_code: "DIOB2",
        last_synced_nav_date: "2000-01-01",
      }),
    );
    mockFetchFundNav.mockResolvedValue({
      ok: true,
      provider: "sitca_fund",
      code: "DIOB2",
      price: 200,
      currency: "TWD",
      asOfDate: "2026-08-09",
    });
    render(<PersonalPortfolioPanel />);
    await waitFor(() => expect(mockFetchFundNav).toHaveBeenCalledTimes(1));
  });

  it("does not call fetchFundNav for a fund synced <24h ago", async () => {
    // Compute "today" in Asia/Taipei explicitly (isFundNavStale's reference
    // timezone) so this test is not flaky depending on the runner's local TZ.
    const taipeiParts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Taipei",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date());
    const recentIsoDate = `${taipeiParts.find((p) => p.type === "year")?.value}-${taipeiParts.find((p) => p.type === "month")?.value}-${taipeiParts.find((p) => p.type === "day")?.value}`;
    useFinanceStore.getState().importState(
      fundState({
        data_source_provider: "sitca_fund",
        data_source_code: "DIOB2",
        last_synced_nav_date: recentIsoDate,
      }),
    );
    render(<PersonalPortfolioPanel />);
    // give any microtask/effect a tick to (not) fire
    await new Promise((r) => setTimeout(r, 0));
    expect(mockFetchFundNav).not.toHaveBeenCalled();
  });
});

describe("PersonalPortfolioPanel dividend action (137-personal-dividend-record)", () => {
  afterEach(() => {
    cleanup();
  });

  it("renders 配息 button only for fund and etf holdings (not stock)", async () => {
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      instruments: [
        {
          id: "inst_stock",
          symbol: "2330",
          name: "台積電",
          currency: "TWD",
          asset_class: "stock",
          last_price: 600,
          last_price_at: 1,
          updated_at: 1,
          is_deleted: 0,
        },
        {
          id: "inst_etf",
          symbol: "0050",
          name: "台灣50",
          currency: "TWD",
          asset_class: "etf",
          last_price: 150,
          last_price_at: 1,
          updated_at: 1,
          is_deleted: 0,
        },
        {
          id: "inst_fund",
          symbol: "ESI069",
          name: "瀚亞基金",
          currency: "TWD",
          asset_class: "fund",
          last_price: 20,
          last_price_at: 1,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      positions: [
        {
          id: "pos_stock",
          instrument_id: "inst_stock",
          quantity: 1,
          cost_basis: 600,
          updated_at: 1,
          is_deleted: 0,
        },
        {
          id: "pos_etf",
          instrument_id: "inst_etf",
          quantity: 2,
          cost_basis: 300,
          updated_at: 1,
          is_deleted: 0,
        },
        {
          id: "pos_fund",
          instrument_id: "inst_fund",
          quantity: 10,
          cost_basis: 200,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
    });

    render(<PersonalPortfolioPanel />);
    await settle();
    expect(screen.getAllByRole("button", { name: "配息" })).toHaveLength(2);
  });

  it("opens 配息 dialog for an ETF and records a cash dividend into store & tank", async () => {
    const user = userEvent.setup();
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      groups: [{ id: "g_inv", name: "投資", updated_at: 1, is_deleted: 0 }],
      categories: [
        {
          id: "cat_div",
          group_id: "g_inv",
          name: "基金配息",
          type: "income",
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      instruments: [
        {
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
      ],
      positions: [
        {
          id: "pos_etf",
          instrument_id: "inst_etf",
          quantity: 10,
          cost_basis: 350,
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
          balance: 1000,
          card_last4: null,
          can_pay: 1,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
    });

    render(<PersonalPortfolioPanel />);
    await settle();
    await user.click(screen.getByRole("button", { name: "配息" }));

    const dialog = screen.getByRole("dialog", { name: "配息" });
    await user.type(within(dialog).getByLabelText(/配息金額/), "250");
    await user.type(within(dialog).getByLabelText(/備註/), "季配");
    await user.click(within(dialog).getByRole("button", { name: "確定" }));

    expect(screen.queryByRole("dialog", { name: "配息" })).toBeNull();
    const state = useFinanceStore.getState();
    const divTx = state.transactions.find((t) => t.kind === "dividend");
    expect(divTx).toMatchObject({
      position_id: "pos_etf",
      amount: 250,
      category_id: "cat_div",
      description: "季配",
    });
    expect(state.fundingLocations.find((f) => f.id === "cash")?.balance).toBe(
      1250,
    );
    expect(state.positions[0].quantity).toBe(10);
    expect(state.positions[0].cost_basis).toBe(350);
  });

  it("auto-creates 投資 group and 配息 income category when missing and links dividend tx", async () => {
    const user = userEvent.setup();
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      groups: [{ id: "g_life", name: "日常", updated_at: 1, is_deleted: 0 }],
      categories: [
        {
          id: "cat_salary",
          group_id: "g_life",
          name: "薪資",
          type: "income",
          updated_at: 1,
          is_deleted: 0,
        },
        {
          id: "cat_stock_div",
          group_id: "g_life",
          name: "股息",
          type: "income",
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      instruments: [
        {
          id: "inst_etf",
          symbol: "0050",
          name: "元大台灣50",
          currency: "TWD",
          asset_class: "etf",
          last_price: 150,
          last_price_at: 1,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      positions: [
        {
          id: "pos_etf",
          instrument_id: "inst_etf",
          quantity: 10,
          cost_basis: 1000,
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
          balance: 500,
          card_last4: null,
          can_pay: 1,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
    });

    render(<PersonalPortfolioPanel />);
    await settle();
    await user.click(screen.getByRole("button", { name: "配息" }));

    const dialog = screen.getByRole("dialog", { name: "配息" });
    await user.type(within(dialog).getByLabelText(/配息金額/), "300");
    await user.click(within(dialog).getByRole("button", { name: "確定" }));

    expect(screen.queryByRole("dialog", { name: "配息" })).toBeNull();
    const state = useFinanceStore.getState();
    expect(
      state.groups.find((g) => g.id === "group_invest_default"),
    ).toMatchObject({
      id: "group_invest_default",
      name: "投資",
      is_deleted: 0,
    });
    expect(
      state.categories.find((c) => c.id === "cat_invest_dividend_default"),
    ).toMatchObject({
      id: "cat_invest_dividend_default",
      group_id: "group_invest_default",
      name: "配息",
      type: "income",
      is_deleted: 0,
    });
    const divTx = state.transactions.find((t) => t.kind === "dividend");
    expect(divTx).toMatchObject({
      position_id: "pos_etf",
      amount: 300,
      category_id: "cat_invest_dividend_default",
    });
  });
});

describe("PersonalPortfolioPanel Taiwan stock & ETF sync (140-tw-stock-price-sync)", () => {
  afterEach(() => {
    cleanup();
    localStorage.clear();
  });

  it("prefills TWD ETF symbol, hides ISIN, links tw_stock, updates price, and unlinks", async () => {
    const user = userEvent.setup();
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      instruments: [
        {
          id: "inst_etf",
          symbol: "0050.TW",
          name: "元大台灣50",
          currency: "TWD",
          asset_class: "etf",
          last_price: 80,
          last_price_at: 1,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      positions: [
        {
          id: "pos_etf",
          instrument_id: "inst_etf",
          quantity: 10,
          cost_basis: 800,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
    });
    mockFetchFundNav.mockResolvedValue({
      ok: true,
      provider: "tw_stock",
      code: "0050",
      price: 85.5,
      currency: "TWD",
      asOfDate: "2026-12-15",
      fundName: "元大台灣50",
    });

    render(<PersonalPortfolioPanel />);
    await settle();
    await user.click(screen.getByRole("button", { name: "資料來源" }));

    const dialog = screen.getByRole("dialog", { name: "資料來源" });
    expect(
      within(dialog).getByPlaceholderText("例如 0050、2330、00679B"),
    ).toHaveValue("0050");
    expect(within(dialog).queryByPlaceholderText(/僅供核對/)).toBeNull();

    await user.click(within(dialog).getByRole("button", { name: "儲存" }));
    await waitFor(() => {
      expect(mockFetchFundNav).toHaveBeenCalledWith("tw_stock", "0050");
    });

    const inst = useFinanceStore
      .getState()
      .instruments.find((i) => i.id === "inst_etf");
    expect(inst?.data_source_provider).toBe("tw_stock");
    expect(inst?.data_source_code).toBe("0050");
    expect(inst?.last_price).toBe(85.5);
    expect(
      await within(dialog).findByText(/已同步：2026-12-15 · 台灣證交所／櫃買/),
    ).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "解除連結" }));
    await waitFor(() => {
      expect(
        useFinanceStore.getState().instruments.find((i) => i.id === "inst_etf")
          ?.data_source_provider,
      ).toBeNull();
    });
  });

  it("prefills USD stock symbol, hides ISIN, links us_stock, updates price, and unlinks", async () => {
    const user = userEvent.setup();
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      instruments: [
        {
          id: "inst_us",
          symbol: "brk-b",
          name: "Berkshire Hathaway",
          currency: "USD",
          asset_class: "stock",
          last_price: 450,
          last_price_at: 1,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      positions: [
        {
          id: "pos_us",
          instrument_id: "inst_us",
          quantity: 2,
          cost_basis: 900,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
    });
    mockFetchFundNav.mockResolvedValue({
      ok: true,
      provider: "us_stock",
      code: "BRK.B",
      price: 456.78,
      currency: "USD",
      asOfDate: "2026-12-15",
    });

    render(<PersonalPortfolioPanel />);
    await settle();
    await user.click(screen.getByRole("button", { name: "資料來源" }));

    const dialog = screen.getByRole("dialog", { name: "資料來源" });
    expect(
      within(dialog).getByPlaceholderText("例如 AAPL、VOO、BRK.B"),
    ).toHaveValue("BRK.B");
    expect(within(dialog).queryByPlaceholderText(/僅供核對/)).toBeNull();

    await user.click(within(dialog).getByRole("button", { name: "儲存" }));
    await waitFor(() => {
      expect(mockFetchFundNav).toHaveBeenCalledWith("us_stock", "BRK.B");
    });

    const inst = useFinanceStore
      .getState()
      .instruments.find((i) => i.id === "inst_us");
    expect(inst?.data_source_provider).toBe("us_stock");
    expect(inst?.data_source_code).toBe("BRK.B");
    expect(inst?.last_price).toBe(456.78);
    expect(
      await within(dialog).findByText(/已同步：2026-12-15 · Finnhub（美股）/),
    ).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "解除連結" }));
    await waitFor(() => {
      expect(
        useFinanceStore.getState().instruments.find((i) => i.id === "inst_us")
          ?.data_source_provider,
      ).toBeNull();
    });
  });

  it("auto-syncs stale visible TWD ETF on mount and skips fresh TWD stock", async () => {
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      instruments: [
        {
          id: "inst_vis",
          symbol: "0050",
          name: "元大台灣50",
          currency: "TWD",
          asset_class: "etf",
          last_price: 80,
          last_price_at: 1,
          data_source_provider: "tw_stock",
          data_source_code: "0050",
          last_synced_nav_date: "2020-01-01",
          updated_at: 1,
          is_deleted: 0,
        },
        {
          id: "inst_fresh",
          symbol: "2330",
          name: "台積電",
          currency: "TWD",
          asset_class: "stock",
          last_price: 900,
          last_price_at: 1,
          data_source_provider: "tw_stock",
          data_source_code: "2330",
          // isFundNavStale evaluates against Asia/Taipei midnight, not runner TZ.
          last_synced_nav_date: utcInstantToLocalYmd(new Date(), "Asia/Taipei"),
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      positions: [
        {
          id: "pos_vis",
          instrument_id: "inst_vis",
          quantity: 1,
          cost_basis: 80,
          updated_at: 1,
          is_deleted: 0,
        },
        {
          id: "pos_fresh",
          instrument_id: "inst_fresh",
          quantity: 1,
          cost_basis: 900,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
    });
    mockFetchFundNav.mockResolvedValue({
      ok: true,
      provider: "tw_stock",
      code: "0050",
      price: 86,
      currency: "TWD",
      asOfDate: "2026-12-15",
    });

    render(<PersonalPortfolioPanel />);
    await waitFor(() => {
      expect(mockFetchFundNav).toHaveBeenCalledTimes(1);
    });
    expect(mockFetchFundNav).toHaveBeenCalledWith("tw_stock", "0050");
  });
});

describe("PersonalPortfolioPanel 待買入標的 section & deleteInstrument", () => {
  afterEach(() => {
    cleanup();
    localStorage.clear();
  });

  it("shows newly added USD stock under 待買入標的 with 買入/改市價/資料來源/刪除 buttons", async () => {
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      instruments: [
        {
          id: "inst_nvda",
          symbol: "NVDA",
          name: "NVIDIA",
          currency: "USD",
          asset_class: "stock",
          last_price: 130,
          last_price_at: 1,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      positions: [],
    });

    render(<PersonalPortfolioPanel />);
    await settle();

    expect(
      screen.getByText("尚無持倉。可直接從下方待買入標的點「買入」。"),
    ).toBeTruthy();

    const section = screen.getByRole("region", { name: "待買入標的" });
    expect(within(section).getByText("NVDA NVIDIA")).toBeTruthy();
    expect(within(section).getByRole("button", { name: "買入" })).toBeTruthy();
    expect(
      within(section).getByRole("button", { name: "改市價" }),
    ).toBeTruthy();
    expect(
      within(section).getByRole("button", { name: "資料來源" }),
    ).toBeTruthy();
    expect(within(section).getByRole("button", { name: "刪除" })).toBeTruthy();
  });

  it("buys an unbought instrument from 待買入標的 and moves it into active holdings", async () => {
    const user = userEvent.setup();
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      instruments: [
        {
          id: "inst_nvda",
          symbol: "NVDA",
          name: "NVIDIA",
          currency: "USD",
          asset_class: "stock",
          last_price: 130,
          last_price_at: 1,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      positions: [],
      fundingLocations: [
        {
          id: "cash_usd",
          name: "美元帳戶",
          kind: "cash",
          bank_id: null,
          currency: "USD",
          balance: 1000,
          card_last4: null,
          can_pay: 1,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
    });

    render(<PersonalPortfolioPanel />);
    await settle();

    const section = screen.getByRole("region", { name: "待買入標的" });
    await user.click(within(section).getByRole("button", { name: "買入" }));

    const dialog = screen.getByRole("dialog", { name: "買入" });
    const numberInputs = within(dialog).getAllByRole("spinbutton");
    await user.type(numberInputs[0], "2");
    await user.type(numberInputs[1], "260");
    await user.click(within(dialog).getByRole("button", { name: "確定" }));

    await waitFor(() => {
      expect(screen.queryByRole("region", { name: "待買入標的" })).toBeNull();
    });
    expect(screen.getByText("NVDA NVIDIA")).toBeTruthy();
    expect(useFinanceStore.getState().positions).toHaveLength(1);
    expect(useFinanceStore.getState().positions[0].instrument_id).toBe(
      "inst_nvda",
    );
  });

  it("opens Finnhub data source dialog for an unbought USD stock and links/syncs cleanly", async () => {
    const user = userEvent.setup();
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      instruments: [
        {
          id: "inst_nvda",
          symbol: "NVDA",
          name: "NVIDIA",
          currency: "USD",
          asset_class: "stock",
          last_price: 130,
          last_price_at: 1,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      positions: [],
    });
    mockFetchFundNav.mockResolvedValue({
      ok: true,
      provider: "us_stock",
      code: "NVDA",
      price: 142.5,
      currency: "USD",
      asOfDate: "2026-12-22",
    });

    render(<PersonalPortfolioPanel />);
    await settle();

    const section = screen.getByRole("region", { name: "待買入標的" });
    await user.click(within(section).getByRole("button", { name: "資料來源" }));

    const dialog = screen.getByRole("dialog", { name: "資料來源" });
    expect(within(dialog).getByText("NVDA NVIDIA")).toBeTruthy();
    expect(
      within(dialog).getByPlaceholderText("例如 AAPL、VOO、BRK.B"),
    ).toHaveValue("NVDA");

    await user.click(within(dialog).getByRole("button", { name: "儲存" }));
    await waitFor(() => {
      expect(mockFetchFundNav).toHaveBeenCalledWith("us_stock", "NVDA");
    });

    const inst = useFinanceStore
      .getState()
      .instruments.find((i) => i.id === "inst_nvda");
    expect(inst?.data_source_provider).toBe("us_stock");
    expect(inst?.data_source_code).toBe("NVDA");
    expect(inst?.last_price).toBe(142.5);
    expect(
      await within(dialog).findByText(/已同步：2026-12-22 · Finnhub（美股）/),
    ).toBeInTheDocument();
  });

  it("deletes an unbought instrument via 刪除 → 確定刪除", async () => {
    const user = userEvent.setup();
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      instruments: [
        {
          id: "inst_nvda",
          symbol: "NVDA",
          name: "NVIDIA",
          currency: "USD",
          asset_class: "stock",
          last_price: 130,
          last_price_at: 1,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      positions: [],
    });

    render(<PersonalPortfolioPanel />);
    await settle();

    const section = screen.getByRole("region", { name: "待買入標的" });
    await user.click(within(section).getByRole("button", { name: "刪除" }));

    const dialog = screen.getByRole("dialog", { name: "刪除標的" });
    expect(within(dialog).getByText("確定刪除「NVDA NVIDIA」？")).toBeTruthy();

    await user.click(within(dialog).getByRole("button", { name: "確定刪除" }));

    await waitFor(() => {
      expect(screen.queryByRole("region", { name: "待買入標的" })).toBeNull();
    });
    expect(
      useFinanceStore.getState().instruments.find((i) => i.id === "inst_nvda")
        ?.is_deleted,
    ).toBe(1);
  });

  it("shows error alert and keeps delete dialog open if a live position is added before confirm", async () => {
    const user = userEvent.setup();
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      instruments: [
        {
          id: "inst_nvda",
          symbol: "NVDA",
          name: "NVIDIA",
          currency: "USD",
          asset_class: "stock",
          last_price: 130,
          last_price_at: 1,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      positions: [],
    });

    render(<PersonalPortfolioPanel />);
    await settle();

    const section = screen.getByRole("region", { name: "待買入標的" });
    await user.click(within(section).getByRole("button", { name: "刪除" }));

    const dialog = screen.getByRole("dialog", { name: "刪除標的" });
    // Simulate a live position appearing before user clicks 確定刪除
    useFinanceStore.setState((s) => ({
      positions: [
        ...s.positions,
        {
          id: "pos_race",
          instrument_id: "inst_nvda",
          quantity: 1,
          cost_basis: 130,
          updated_at: 2,
          is_deleted: 0,
        },
      ],
    }));

    await user.click(within(dialog).getByRole("button", { name: "確定刪除" }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "此標的已有持倉，無法刪除",
    );
    expect(screen.getByRole("dialog", { name: "刪除標的" })).toBeTruthy();
    expect(
      useFinanceStore.getState().instruments.find((i) => i.id === "inst_nvda")
        ?.is_deleted,
    ).toBe(0);
  });

  it("filters 待買入標的 by asset class chips", async () => {
    const user = userEvent.setup();
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      instruments: [
        {
          id: "inst_s",
          symbol: "NVDA",
          name: "NVIDIA",
          currency: "USD",
          asset_class: "stock",
          last_price: 130,
          last_price_at: 1,
          updated_at: 1,
          is_deleted: 0,
        },
        {
          id: "inst_e",
          symbol: "0050",
          name: "台灣50",
          currency: "TWD",
          asset_class: "etf",
          last_price: 180,
          last_price_at: 1,
          updated_at: 1,
          is_deleted: 0,
        },
        {
          id: "inst_f",
          symbol: "ESI069",
          name: "瀚亞基金",
          currency: "TWD",
          asset_class: "fund",
          last_price: 20,
          last_price_at: 1,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      positions: [],
    });

    render(<PersonalPortfolioPanel />);
    await settle();

    const section = () => screen.getByRole("region", { name: "待買入標的" });
    expect(within(section()).getByText("NVDA NVIDIA")).toBeTruthy();
    expect(within(section()).getByText("0050 台灣50")).toBeTruthy();
    expect(within(section()).getByText("ESI069 瀚亞基金")).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "股票" }));
    expect(within(section()).getByText("NVDA NVIDIA")).toBeTruthy();
    expect(within(section()).queryByText("0050 台灣50")).toBeNull();
    expect(within(section()).queryByText("ESI069 瀚亞基金")).toBeNull();

    await user.click(screen.getByRole("button", { name: "ETF" }));
    expect(within(section()).queryByText("NVDA NVIDIA")).toBeNull();
    expect(within(section()).getByText("0050 台灣50")).toBeTruthy();
    expect(within(section()).queryByText("ESI069 瀚亞基金")).toBeNull();

    await user.click(screen.getByRole("button", { name: "基金" }));
    expect(within(section()).queryByText("NVDA NVIDIA")).toBeNull();
    expect(within(section()).queryByText("0050 台灣50")).toBeNull();
    expect(within(section()).getByText("ESI069 瀚亞基金")).toBeTruthy();
  });
});

describe("PersonalPortfolioPanel one-click sync all", () => {
  afterEach(() => {
    cleanup();
    localStorage.clear();
  });

  it("hides 一鍵同步 when no linked syncable instruments exist", async () => {
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      instruments: [
        {
          id: "inst_unlinked",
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
          id: "pos_1",
          instrument_id: "inst_unlinked",
          quantity: 1,
          cost_basis: 600,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
    });
    render(<PersonalPortfolioPanel />);
    await settle();
    expect(screen.queryByRole("button", { name: "一鍵同步" })).toBeNull();
  });

  it("syncs all visible linked instruments (including fresh ones), skips hidden, shows status, and enters cooldown", async () => {
    const user = userEvent.setup();
    const todayTaipei = utcInstantToLocalYmd(new Date(), "Asia/Taipei");
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      instruments: [
        {
          id: "inst_fresh_tw",
          symbol: "0050",
          name: "元大台灣50",
          currency: "TWD",
          asset_class: "etf",
          last_price: 80,
          last_price_at: 1,
          data_source_provider: "tw_stock",
          data_source_code: "0050",
          last_synced_nav_date: todayTaipei,
          updated_at: 1,
          is_deleted: 0,
        },
        {
          id: "inst_fresh_us",
          symbol: "AAPL",
          name: "Apple",
          currency: "USD",
          asset_class: "stock",
          last_price: 200,
          last_price_at: 1,
          data_source_provider: "us_stock",
          data_source_code: "AAPL",
          last_synced_nav_date: todayTaipei,
          updated_at: 1,
          is_deleted: 0,
        },
        {
          id: "inst_hidden_tw",
          symbol: "2330",
          name: "台積電",
          currency: "TWD",
          asset_class: "stock",
          last_price: 900,
          last_price_at: 1,
          data_source_provider: "tw_stock",
          data_source_code: "2330",
          last_synced_nav_date: todayTaipei,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      positions: [
        {
          id: "pos_1",
          instrument_id: "inst_fresh_tw",
          quantity: 1,
          cost_basis: 80,
          updated_at: 1,
          is_deleted: 0,
        },
        {
          id: "pos_2",
          instrument_id: "inst_fresh_us",
          quantity: 1,
          cost_basis: 200,
          updated_at: 1,
          is_deleted: 0,
        },
        {
          id: "pos_3",
          instrument_id: "inst_hidden_tw",
          quantity: 1,
          cost_basis: 900,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
    });
    mockFetchFundNav.mockImplementation(async (provider, code) => {
      if (provider === "tw_stock" && code === "0050") {
        return {
          ok: true,
          provider: "tw_stock",
          code: "0050",
          price: 88,
          currency: "TWD",
          asOfDate: "2026-12-28",
        };
      }
      if (provider === "us_stock" && code === "AAPL") {
        return {
          ok: true,
          provider: "us_stock",
          code: "AAPL",
          price: 215,
          currency: "USD",
          asOfDate: "2026-12-28",
        };
      }
      return {
        ok: false,
        provider,
        code,
        error: "unexpected",
      };
    });

    render(<PersonalPortfolioPanel />);
    await settle();

    // Hide 2330 so it must be skipped during 一鍵同步.
    await user.click(
      screen.getByRole("button", { name: "切換2330 台積電顯示" }),
    );

    const syncAllBtn = screen.getByRole("button", { name: "一鍵同步" });
    await user.click(syncAllBtn);

    await waitFor(() => {
      expect(mockFetchFundNav).toHaveBeenCalledTimes(2);
    });
    expect(mockFetchFundNav).toHaveBeenCalledWith("tw_stock", "0050");
    expect(mockFetchFundNav).toHaveBeenCalledWith("us_stock", "AAPL");
    expect(mockFetchFundNav).not.toHaveBeenCalledWith("tw_stock", "2330");

    expect(await screen.findByRole("status")).toHaveTextContent(
      "已同步 2 檔標的市價",
    );
    expect(screen.getByRole("button", { name: "請稍後再試" })).toHaveProperty(
      "disabled",
      true,
    );
  });
});
