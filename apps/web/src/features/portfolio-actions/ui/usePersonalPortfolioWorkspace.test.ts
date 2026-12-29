import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchFundNav } from "@/shared/api/fundNav";
import {
  PENDING_STORAGE_KEY,
  storageKeyForUser,
} from "@/shared/auth/purgeLegacyLocalState";
import { setPersonalReadsReady } from "@/shared/lib/personalReadsGate";
import { portfolioHiddenIdsStorageKey } from "@/shared/lib/portfolioHiddenIds";
import { DEFAULT_STATE } from "@/shared/model/finance/persistMerge";
import { AUTO_DIVIDEND_CATEGORY_VALUE } from "@/shared/model/finance/portfolio";
import { useFinanceStore } from "@/shared/model/finance/store";
import { syncInstrumentsNav } from "@/shared/sync/fundNavAutoSync";
import { createQueryClientWrapper } from "@/test/withQueryClient";
import { usePersonalPortfolioWorkspace } from "./usePersonalPortfolioWorkspace";

const hookWrapper = createQueryClientWrapper();
const renderWorkspace = () =>
  renderHook(() => usePersonalPortfolioWorkspace(), { wrapper: hookWrapper });

const get = vi.fn();

vi.mock("@/shared/api/apiClient", () => ({
  api: {
    get: (...args: unknown[]) => get(...args),
  },
}));

vi.mock("@/shared/api/fundNav", () => ({
  fetchFundNav: vi.fn(),
}));

vi.mock("@/shared/sync/fundNavAutoSync", () => ({
  syncInstrumentsNav: vi.fn(async () => ({ total: 0, updated: 0, failed: 0 })),
}));

const mockFetchFundNav = vi.mocked(fetchFundNav);
const mockSyncInstrumentsNav = vi.mocked(syncInstrumentsNav);

function requireDefined<T>(value: T | undefined, label: string): T {
  if (value === undefined) {
    throw new Error(`Expected ${label} to be defined`);
  }
  return value;
}

function jsonChain<T>(data: T) {
  return { json: vi.fn().mockResolvedValue(data) };
}

function seedStock() {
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
      {
        id: "inst-fund",
        symbol: "FUND1",
        name: "測試基金",
        currency: "TWD",
        asset_class: "fund",
        last_price: 10,
        last_price_at: 1,
        updated_at: 1,
        is_deleted: 0,
        data_source_provider: "sitca_fund",
        data_source_code: "ABC",
        last_synced_nav_date: null,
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
      {
        id: "pos-fund",
        instrument_id: "inst-fund",
        quantity: 1,
        cost_basis: 10,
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
        id: "inc1",
        name: "投資收益",
        type: "income",
        group_id: "g1",
        updated_at: 1,
        is_deleted: 0,
      },
    ],
  });
}

describe("usePersonalPortfolioWorkspace", () => {
  beforeEach(() => {
    get.mockReset();
    get.mockImplementation(() => jsonChain({}));
    setPersonalReadsReady(false);
    seedStock();
    mockFetchFundNav.mockReset();
    mockSyncInstrumentsNav.mockReset();
    mockSyncInstrumentsNav.mockResolvedValue({
      total: 0,
      updated: 0,
      failed: 0,
    });
    mockFetchFundNav.mockResolvedValue({
      ok: false,
      provider: "sitca_fund",
      code: "unused",
      error: "not stubbed",
    });
    useFinanceStore.persist.setOptions({ name: PENDING_STORAGE_KEY });
    localStorage.removeItem(portfolioHiddenIdsStorageKey("u-hide"));
    localStorage.removeItem(portfolioHiddenIdsStorageKey("u-other"));
  });

  afterEach(() => {
    cleanup();
    setPersonalReadsReady(false);
  });

  it("filters views by asset class", () => {
    const { result } = renderWorkspace();
    expect(result.current.filteredViews).toHaveLength(2);

    act(() => {
      result.current.setAssetFilter("stock");
    });
    expect(result.current.filteredViews).toHaveLength(1);
    expect(result.current.filteredViews[0].instrument.symbol).toBe("2330");

    act(() => {
      result.current.setAssetFilter("fund");
    });
    expect(result.current.filteredViews).toHaveLength(1);
    expect(result.current.filteredViews[0].instrument.symbol).toBe("FUND1");
  });

  it("opens detail and buy dialogs", () => {
    const { result } = renderWorkspace();
    const view = requireDefined(
      result.current.views.find((v) => v.id === "pos1"),
      "pos1 view",
    );

    act(() => {
      result.current.openDetail(view);
    });
    expect(result.current.detailOpen).toBe(true);
    expect(result.current.dialog).toBeNull();

    act(() => {
      result.current.openBuy(view);
    });
    expect(result.current.detailOpen).toBe(false);
    expect(result.current.dialog).toBe("buy");
    expect(result.current.active?.id).toBe("pos1");
  });

  it("closes dialog after successful add / buy / price submit", () => {
    const { result } = renderWorkspace();

    act(() => {
      result.current.openAdd();
    });
    expect(result.current.dialog).toBe("add");
    act(() => {
      result.current.handleAddSubmit({
        symbol: "0050",
        name: "元大台灣50",
        currency: "TWD",
        assetClass: "etf",
        price: "100",
      });
    });
    expect(result.current.dialog).toBeNull();
    expect(
      useFinanceStore.getState().instruments.some((i) => i.symbol === "0050"),
    ).toBe(true);

    const view = requireDefined(
      result.current.views.find((v) => v.id === "pos1"),
      "pos1 view",
    );
    act(() => {
      result.current.openBuy(view);
    });
    act(() => {
      result.current.handleBuySubmit({
        instrumentId: "inst1",
        cashTankId: "cash",
        qty: "1",
        amount: "600",
      });
    });
    expect(result.current.dialog).toBeNull();

    act(() => {
      result.current.openPrice(view);
    });
    act(() => {
      result.current.handlePriceSubmit("650");
    });
    expect(result.current.dialog).toBeNull();
    expect(
      useFinanceStore.getState().instruments.find((i) => i.id === "inst1")
        ?.last_price,
    ).toBe(650);
  });

  it("closes dialog after sell submit", () => {
    const { result } = renderWorkspace();
    const view = requireDefined(
      result.current.views.find((v) => v.id === "pos1"),
      "pos1 view",
    );

    act(() => {
      result.current.openSell(view);
    });
    act(() => {
      result.current.handleSellSubmit({
        cashTankId: "cash",
        qty: "1",
        amount: "600",
        categoryId: "inc1",
      });
    });
    expect(result.current.dialog).toBeNull();
  });

  it("reports disallowed provider without fetching or linking", async () => {
    const { result } = renderWorkspace();
    const fundView = requireDefined(
      result.current.views.find((v) => v.id === "pos-fund"),
      "pos-fund view",
    );

    act(() => {
      result.current.openDataSource(fundView);
    });

    await act(async () => {
      await result.current.handleDataSourceSubmit({
        provider: "tw_stock",
        code: "0050",
      });
    });

    expect(result.current.dataSourceError).toMatch(/僅支援/);
    expect(mockFetchFundNav).not.toHaveBeenCalled();
  });

  it("handleSyncNow sets error on failed NAV and respects cooldown", async () => {
    mockFetchFundNav.mockResolvedValue({
      ok: false,
      provider: "sitca_fund",
      code: "DIOB2",
      error: "network",
    });
    const { result } = renderWorkspace();
    const fundView = requireDefined(
      result.current.views.find((v) => v.id === "pos-fund"),
      "pos-fund view",
    );

    act(() => {
      result.current.openDataSource(fundView);
    });

    await act(async () => {
      await result.current.handleSyncNow();
    });
    expect(result.current.syncCooldown).toBe(true);
    expect(result.current.dataSourceError).toBeTruthy();

    mockFetchFundNav.mockClear();
    await act(async () => {
      await result.current.handleSyncNow();
    });
    expect(mockFetchFundNav).not.toHaveBeenCalled();
  });

  it("does not call fetchFundNav while that fund is hidden", async () => {
    useFinanceStore.persist.setOptions({ name: storageKeyForUser("u-hide") });
    localStorage.setItem(
      portfolioHiddenIdsStorageKey("u-hide"),
      JSON.stringify(["inst-fund"]),
    );
    const { result } = renderWorkspace();
    const fundView = requireDefined(
      result.current.views.find((v) => v.id === "pos-fund"),
      "pos-fund view",
    );
    act(() => {
      result.current.openDataSource(fundView);
    });
    mockFetchFundNav.mockClear();
    await act(async () => {
      await result.current.handleSyncNow();
    });
    expect(mockFetchFundNav).not.toHaveBeenCalled();
    expect(result.current.syncMessage).toBe("已隱藏的基金不會同步");
  });

  it("ignores a hidden flag stored for another account", async () => {
    localStorage.setItem(
      portfolioHiddenIdsStorageKey("u-other"),
      JSON.stringify(["inst-fund"]),
    );
    useFinanceStore.persist.setOptions({ name: storageKeyForUser("u-hide") });
    const { result } = renderWorkspace();
    expect(result.current.filteredViews).toHaveLength(2);
    await act(async () => {
      await Promise.resolve();
    });
    expect(mockSyncInstrumentsNav).toHaveBeenCalled();
  });

  it("does not re-sync funds when a stock is hidden", async () => {
    const { result } = renderWorkspace();
    await act(async () => {
      await Promise.resolve();
    });
    expect(mockSyncInstrumentsNav).toHaveBeenCalledTimes(1);
    mockSyncInstrumentsNav.mockClear();
    act(() => {
      result.current.toggleInstrumentHidden("inst1");
    });
    await act(async () => {
      await Promise.resolve();
    });
    expect(mockSyncInstrumentsNav).not.toHaveBeenCalled();
  });

  it("does not start a second fund sync while one is in flight", async () => {
    let release: () => void = () => {};
    mockSyncInstrumentsNav.mockImplementation(() => {
      if (mockSyncInstrumentsNav.mock.calls.length > 1) {
        return Promise.resolve({ total: 1, updated: 1, failed: 0 });
      }
      return new Promise((resolve) => {
        release = () => resolve({ total: 1, updated: 1, failed: 0 });
      });
    });
    const { result } = renderWorkspace();
    await act(async () => {
      await Promise.resolve();
    });
    expect(mockSyncInstrumentsNav).toHaveBeenCalledTimes(1);
    act(() => {
      result.current.toggleInstrumentHidden("inst-fund");
    });
    act(() => {
      result.current.toggleInstrumentHidden("inst-fund");
    });
    await act(async () => {
      await Promise.resolve();
    });
    expect(mockSyncInstrumentsNav).toHaveBeenCalledTimes(1);
    await act(async () => {
      release();
      await Promise.resolve();
    });
    expect(mockSyncInstrumentsNav).toHaveBeenCalledTimes(2);
    const ids = mockSyncInstrumentsNav.mock.calls[1]?.[0] as string[];
    expect(ids).toContain("inst-fund");
  });

  it("does not sync a fund that was hidden again before the flight ended", async () => {
    let release: () => void = () => {};
    mockSyncInstrumentsNav.mockImplementation(
      () =>
        new Promise((resolve) => {
          release = () => resolve({ total: 1, updated: 1, failed: 0 });
        }),
    );
    const { result } = renderWorkspace();
    await act(async () => {
      await Promise.resolve();
    });
    expect(mockSyncInstrumentsNav).toHaveBeenCalledTimes(1);
    act(() => {
      result.current.toggleInstrumentHidden("inst-fund");
    });
    act(() => {
      result.current.toggleInstrumentHidden("inst-fund");
    });
    act(() => {
      result.current.toggleInstrumentHidden("inst-fund");
    });
    await act(async () => {
      release();
      await Promise.resolve();
    });
    expect(mockSyncInstrumentsNav).toHaveBeenCalledTimes(1);
  });

  it("drops hidden ids that no longer match a live instrument", async () => {
    useFinanceStore.persist.setOptions({ name: storageKeyForUser("u-hide") });
    setPersonalReadsReady(true);
    localStorage.setItem(
      portfolioHiddenIdsStorageKey("u-hide"),
      JSON.stringify(["inst1", "gone-id"]),
    );
    const { result } = renderWorkspace();
    await waitFor(() => {
      expect(result.current.hiddenIds).toEqual(["inst1"]);
    });
    expect(
      JSON.parse(
        localStorage.getItem(portfolioHiddenIdsStorageKey("u-hide")) ?? "[]",
      ),
    ).toEqual(["inst1"]);
  });

  it("skips fund NAV sync while that fund is hidden", async () => {
    useFinanceStore.persist.setOptions({ name: storageKeyForUser("u-hide") });
    localStorage.setItem(
      portfolioHiddenIdsStorageKey("u-hide"),
      JSON.stringify(["inst-fund"]),
    );
    const { result } = renderWorkspace();
    expect(
      result.current.filteredViews.map((v) => v.instrument.symbol),
    ).toEqual(["2330"]);
    await act(async () => {
      await Promise.resolve();
    });
    expect(mockSyncInstrumentsNav).not.toHaveBeenCalled();

    act(() => {
      result.current.toggleInstrumentHidden("inst-fund");
    });
    expect(result.current.filteredViews).toHaveLength(2);
    await act(async () => {
      await Promise.resolve();
    });
    const ids = mockSyncInstrumentsNav.mock.calls.at(-1)?.[0] as string[];
    expect(ids).toContain("inst-fund");
  });

  it("mounts and triggers auto-sync for stale linked funds", async () => {
    renderWorkspace();
    await act(async () => {
      await Promise.resolve();
    });
    expect(mockSyncInstrumentsNav).toHaveBeenCalled();
    const ids = mockSyncInstrumentsNav.mock.calls[0]?.[0] as string[];
    expect(ids).toContain("inst-fund");
  });

  it("fills cash tanks and instruments from API when the store is empty", async () => {
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      banks: [],
      fundingLocations: [],
      instruments: [],
      positions: [],
      categories: [],
      groups: [],
    });
    setPersonalReadsReady(true);
    get.mockImplementation((path: unknown) => {
      const p = String(path);
      if (p === "funding") {
        return jsonChain({
          fundingLocations: [
            {
              id: "cash-api",
              name: "API出入金",
              kind: "cash",
              bank_id: null,
              currency: "TWD",
              balance: 8000,
              card_last4: null,
              can_pay: 1,
              updated_at: 5,
              is_deleted: 0,
            },
          ],
        });
      }
      if (p === "banks") return jsonChain({ banks: [] });
      if (p === "instruments") {
        return jsonChain({
          instruments: [
            {
              id: "inst-api",
              symbol: "0050",
              name: "元大台灣50",
              currency: "TWD",
              asset_class: "etf",
              last_price: 100,
              last_price_at: 1,
              updated_at: 5,
              is_deleted: 0,
            },
          ],
        });
      }
      if (p === "positions") return jsonChain({ positions: [] });
      if (p === "categories") {
        return jsonChain({ groups: [], categories: [] });
      }
      return jsonChain({});
    });

    const { result } = renderWorkspace();
    await waitFor(() => {
      expect(result.current.cashTanks.some((t) => t.id === "cash-api")).toBe(
        true,
      );
      expect(result.current.instruments.some((i) => i.id === "inst-api")).toBe(
        true,
      );
    });
    expect(
      result.current.cashTankOpts.some((o) => o.value === "cash-api"),
    ).toBe(true);
  });

  it("handleDividendSubmit auto-creates 投資 + 配息 category when categoryId is AUTO_DIVIDEND_CATEGORY_VALUE", () => {
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      groups: [],
      categories: [],
      instruments: [
        {
          id: "inst-etf",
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
          id: "pos-etf",
          instrument_id: "inst-etf",
          quantity: 100,
          cost_basis: 3000,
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

    const { result } = renderWorkspace();
    const view = requireDefined(result.current.views[0], "etf view");

    act(() => {
      result.current.openDividend(view);
    });

    act(() => {
      result.current.handleDividendSubmit({
        date: "2026-03-01",
        cashTankId: "cash",
        amount: "250",
        categoryId: AUTO_DIVIDEND_CATEGORY_VALUE,
        description: "季配息",
        reinvest: false,
        reinvestQuantity: "",
      });
    });

    const state = useFinanceStore.getState();
    expect(
      state.groups.find((g) => g.id === "group_invest_default"),
    ).toMatchObject({
      name: "投資",
      is_deleted: 0,
    });
    expect(
      state.categories.find((c) => c.id === "cat_invest_dividend_default"),
    ).toMatchObject({
      group_id: "group_invest_default",
      name: "配息",
      type: "income",
      is_deleted: 0,
    });
    expect(state.transactions.find((t) => t.kind === "dividend")).toMatchObject(
      {
        position_id: "pos-etf",
        amount: 250,
        category_id: "cat_invest_dividend_default",
        description: "季配息",
      },
    );
  });

  it("handleSyncAll skips hidden instruments and reports success with cooldown", async () => {
    useFinanceStore.persist.setOptions({ name: storageKeyForUser("u-hide") });
    useFinanceStore.setState((s) => ({
      instruments: [
        ...s.instruments,
        {
          id: "inst-fund-2",
          symbol: "FUND2",
          name: "隱藏基金",
          currency: "TWD",
          asset_class: "fund",
          last_price: 20,
          last_price_at: 1,
          updated_at: 1,
          is_deleted: 0,
          data_source_provider: "sitca_fund",
          data_source_code: "DEF",
          last_synced_nav_date: null,
        },
      ],
    }));
    localStorage.setItem(
      portfolioHiddenIdsStorageKey("u-hide"),
      JSON.stringify(["inst-fund-2"]),
    );
    mockSyncInstrumentsNav.mockResolvedValue({
      total: 1,
      updated: 1,
      failed: 0,
    });

    const { result } = renderWorkspace();
    await act(async () => {
      await Promise.resolve();
    });
    expect(result.current.syncableLinkedCount).toBe(1);
    mockSyncInstrumentsNav.mockClear();

    await act(async () => {
      await result.current.handleSyncAll();
    });
    expect(mockSyncInstrumentsNav).toHaveBeenCalledTimes(1);
    expect(mockSyncInstrumentsNav.mock.calls[0]?.[0]).toEqual(["inst-fund"]);
    expect(result.current.syncAllMessage).toBe("已同步 1 檔標的市價");
    expect(result.current.syncAllTone).toBe("success");
    expect(result.current.syncAllCooldown).toBe(true);

    // Cooldown prevents re-running immediately.
    mockSyncInstrumentsNav.mockClear();
    await act(async () => {
      await result.current.handleSyncAll();
    });
    expect(mockSyncInstrumentsNav).not.toHaveBeenCalled();
  });

  it("handleSyncAll reports partial failure as warning with cooldown", async () => {
    mockSyncInstrumentsNav.mockResolvedValue({
      total: 2,
      updated: 1,
      failed: 1,
    });
    const { result } = renderWorkspace();
    await act(async () => {
      await Promise.resolve();
    });
    mockSyncInstrumentsNav.mockClear();

    await act(async () => {
      await result.current.handleSyncAll();
    });
    expect(result.current.syncAllMessage).toBe("已同步 1 檔，1 檔失敗");
    expect(result.current.syncAllTone).toBe("warning");
    expect(result.current.syncAllCooldown).toBe(true);
  });

  it("handleSyncAll reports all failure as error without cooldown", async () => {
    mockSyncInstrumentsNav.mockResolvedValue({
      total: 1,
      updated: 0,
      failed: 1,
    });
    const { result } = renderWorkspace();
    await act(async () => {
      await Promise.resolve();
    });
    mockSyncInstrumentsNav.mockClear();

    await act(async () => {
      await result.current.handleSyncAll();
    });
    expect(result.current.syncAllMessage).toBe("同步失敗（1 檔），請稍後再試");
    expect(result.current.syncAllTone).toBe("error");
    expect(result.current.syncAllCooldown).toBe(false);

    // Can retry immediately when all failed.
    await act(async () => {
      await result.current.handleSyncAll();
    });
    expect(mockSyncInstrumentsNav).toHaveBeenCalledTimes(2);
  });

  it("handleSyncAll prevents duplicate concurrent runs", async () => {
    const { result } = renderWorkspace();
    await act(async () => {
      await Promise.resolve();
    });
    mockSyncInstrumentsNav.mockClear();

    let release: () => void = () => {};
    mockSyncInstrumentsNav.mockImplementation(
      () =>
        new Promise((resolve) => {
          release = () => resolve({ total: 1, updated: 1, failed: 0 });
        }),
    );

    let firstPromise: Promise<void> = Promise.resolve();
    act(() => {
      firstPromise = result.current.handleSyncAll();
    });
    expect(result.current.syncAllRunning).toBe(true);

    await act(async () => {
      await result.current.handleSyncAll();
    });
    expect(mockSyncInstrumentsNav).toHaveBeenCalledTimes(1);

    await act(async () => {
      release();
      await firstPromise;
    });
    expect(result.current.syncAllRunning).toBe(false);
    expect(result.current.syncAllTone).toBe("success");
  });

  it("handleSyncAll resets running and shows error without cooldown on unexpected rejection", async () => {
    const { result } = renderWorkspace();
    await act(async () => {
      await Promise.resolve();
    });
    mockSyncInstrumentsNav.mockClear();
    mockSyncInstrumentsNav.mockRejectedValueOnce(new Error("boom"));

    await act(async () => {
      await result.current.handleSyncAll();
    });
    expect(result.current.syncAllRunning).toBe(false);
    expect(result.current.syncAllCooldown).toBe(false);
    expect(result.current.syncAllTone).toBe("error");
    expect(result.current.syncAllMessage).toBe("同步失敗，請稍後再試");
  });
});
