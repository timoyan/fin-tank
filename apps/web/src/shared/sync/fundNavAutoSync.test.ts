import { beforeEach, describe, expect, it, type Mock, vi } from "vitest";
import type { FundNavResult } from "@/shared/api/fundNav";
import type { FinanceActions } from "@/shared/model/finance/financeActions/types";
import { DEFAULT_STATE } from "@/shared/model/finance/persistMerge";
import { normalizeSchedule } from "@/shared/model/finance/scheduleNormalize";
import { todayLocalYmd } from "@/shared/model/finance/scheduleTime";
import type {
  Instrument,
  ScheduleRule,
  SystemState,
} from "@/shared/model/finance/types";
import {
  syncDueInvestBuyPrices,
  syncInstrumentsNav,
} from "@/shared/sync/fundNavAutoSync";

function makeInstrument(
  patch: Partial<Instrument> & { id: string },
): Instrument {
  return {
    symbol: patch.id,
    name: patch.id,
    currency: "TWD",
    asset_class: "fund",
    last_price: 100,
    last_price_at: 1,
    data_source_provider: null,
    data_source_code: null,
    last_synced_nav_date: null,
    updated_at: 1,
    is_deleted: 0,
    ...patch,
  };
}

describe("syncInstrumentsNav", () => {
  let setInstrumentPrice: Mock<FinanceActions["setInstrumentPrice"]>;

  beforeEach(() => {
    setInstrumentPrice = vi.fn<FinanceActions["setInstrumentPrice"]>();
  });

  it("de-duplicates repeated ids into a single fetch", async () => {
    const inst = makeInstrument({
      id: "a",
      data_source_provider: "sitca_fund",
      data_source_code: "DIOB2",
    });
    const fetchFundNav = vi.fn(
      async (): Promise<FundNavResult> => ({
        ok: true,
        provider: "sitca_fund",
        code: "DIOB2",
        price: 150,
        currency: "TWD",
        asOfDate: "2026-08-06",
      }),
    );
    const summary = await syncInstrumentsNav(["a", "a", "a"], {
      instruments: [inst],
      fetchFundNav,
      setInstrumentPrice,
    });
    expect(summary).toEqual({ total: 1, updated: 1, failed: 0 });
    expect(fetchFundNav).toHaveBeenCalledTimes(1);
    expect(setInstrumentPrice).toHaveBeenCalledWith(
      "a",
      150,
      "2026-08-06",
      inst,
    );
  });

  it("skips non-fund/unlinked/unknown ids without calling fetchFundNav", async () => {
    const stock = makeInstrument({ id: "stock", asset_class: "stock" });
    const unlinked = makeInstrument({ id: "unlinked" });
    const fetchFundNav = vi.fn();
    const summary = await syncInstrumentsNav(
      ["stock", "unlinked", "unknown-id"],
      {
        instruments: [stock, unlinked],
        fetchFundNav,
        setInstrumentPrice,
      },
    );
    expect(summary).toEqual({ total: 0, updated: 0, failed: 0 });
    expect(fetchFundNav).not.toHaveBeenCalled();
    expect(setInstrumentPrice).not.toHaveBeenCalled();
  });

  it("runs remaining attempts in parallel and calls setInstrumentPrice only for validated successes", async () => {
    const linkedA = makeInstrument({
      id: "a",
      data_source_provider: "sitca_fund",
      data_source_code: "DIOB2",
    });
    const linkedB = makeInstrument({
      id: "b",
      currency: "TWD",
      data_source_provider: "tdcc_fund",
      data_source_code: "LU0096353940",
    });
    let resolveA: (v: FundNavResult) => void = () => {};
    let resolveB: (v: FundNavResult) => void = () => {};
    const fetchFundNav = vi.fn((_provider: string, code: string) => {
      if (code === "DIOB2")
        return new Promise<FundNavResult>((r) => {
          resolveA = r;
        });
      return new Promise<FundNavResult>((r) => {
        resolveB = r;
      });
    });

    const promise = syncInstrumentsNav(["a", "b"], {
      instruments: [linkedA, linkedB],
      fetchFundNav,
      setInstrumentPrice,
    });
    // both fetches issued before either resolves → parallel, not sequential
    expect(fetchFundNav).toHaveBeenCalledTimes(2);

    resolveA({
      ok: true,
      provider: "sitca_fund",
      code: "DIOB2",
      price: 150,
      currency: "TWD",
      asOfDate: "2026-08-06",
    });
    // currency mismatch → validation failure, not applied
    resolveB({
      ok: true,
      provider: "tdcc_fund",
      code: "LU0096353940",
      price: 99,
      currency: "USD",
      asOfDate: "2026-08-06",
    });
    const summary = await promise;
    expect(summary).toEqual({ total: 2, updated: 1, failed: 1 });

    expect(setInstrumentPrice).toHaveBeenCalledTimes(1);
    expect(setInstrumentPrice).toHaveBeenCalledWith(
      "a",
      150,
      "2026-08-06",
      linkedA,
    );
  });

  it("never throws on failure/timeout/currency-mismatch", async () => {
    const linked = makeInstrument({
      id: "a",
      data_source_provider: "sitca_fund",
      data_source_code: "DIOB2",
    });
    const fetchFundNav = vi.fn(async () => {
      throw new Error("network down");
    });
    await expect(
      syncInstrumentsNav(["a"], {
        instruments: [linked],
        fetchFundNav,
        setInstrumentPrice,
      }),
    ).resolves.toEqual({ total: 1, updated: 0, failed: 1 });
    expect(setInstrumentPrice).not.toHaveBeenCalled();
  });
});

describe("syncDueInvestBuyPrices", () => {
  const baseSchedule = (
    patch: Partial<ScheduleRule> & Pick<ScheduleRule, "id" | "name">,
  ): ScheduleRule =>
    normalizeSchedule({
      kind: "invest_buy",
      amount: 1000,
      currency: "TWD",
      frequency: "daily",
      interval: 1,
      startDate: todayLocalYmd(),
      source_funding_id: "checking",
      instrument_id: "inst_fund",
      rule_model: "v2",
      is_paused: 0,
      is_deleted: 0,
      updated_at: 1,
      ...patch,
    });

  function makeState(patch: Partial<SystemState>): SystemState {
    return { ...DEFAULT_STATE, ...patch };
  }

  it("targets only due invest_buy schedules' linked-fund instruments", async () => {
    const linkedFund = makeInstrument({
      id: "inst_fund",
      data_source_provider: "sitca_fund",
      data_source_code: "DIOB2",
    });
    const state = makeState({
      instruments: [linkedFund],
      schedules: [baseSchedule({ id: "s1", name: "定期定額" })],
    });
    const fetchFundNav = vi.fn(
      async (): Promise<FundNavResult> => ({
        ok: true,
        provider: "sitca_fund",
        code: "DIOB2",
        price: 150,
        currency: "TWD",
        asOfDate: todayLocalYmd(),
      }),
    );
    const setInstrumentPrice = vi.fn<FinanceActions["setInstrumentPrice"]>();
    await syncDueInvestBuyPrices(state, { fetchFundNav, setInstrumentPrice });
    expect(fetchFundNav).toHaveBeenCalledTimes(1);
    expect(setInstrumentPrice).toHaveBeenCalledWith(
      "inst_fund",
      150,
      todayLocalYmd(),
      linkedFund,
    );
  });

  it("excludes paused, inactive, non-invest_buy, unlinked, and non-fund schedules/instruments", async () => {
    const linkedFund = makeInstrument({
      id: "inst_fund_paused",
      data_source_provider: "sitca_fund",
      data_source_code: "DIOB2",
    });
    const unlinkedFund = makeInstrument({ id: "inst_fund_unlinked" });
    const stock = makeInstrument({
      id: "inst_stock",
      asset_class: "stock",
    });
    const state = makeState({
      instruments: [linkedFund, unlinkedFund, stock],
      schedules: [
        baseSchedule({
          id: "paused",
          name: "已暫停",
          instrument_id: "inst_fund_paused",
          is_paused: 1,
        }),
        baseSchedule({
          id: "deleted",
          name: "已刪除",
          instrument_id: "inst_fund_paused",
          is_deleted: 1,
        }),
        baseSchedule({
          id: "cash-kind",
          name: "現金排程",
          kind: "cash",
          category_id: "system-cash",
          instrument_id: undefined,
        }),
        baseSchedule({
          id: "unlinked",
          name: "未連結",
          instrument_id: "inst_fund_unlinked",
        }),
        baseSchedule({
          id: "stock",
          name: "股票排程",
          instrument_id: "inst_stock",
        }),
      ],
    });
    const fetchFundNav = vi.fn();
    const setInstrumentPrice = vi.fn<FinanceActions["setInstrumentPrice"]>();
    await syncDueInvestBuyPrices(state, { fetchFundNav, setInstrumentPrice });
    expect(fetchFundNav).not.toHaveBeenCalled();
  });

  it("de-duplicates when multiple due schedules share one instrument", async () => {
    const linkedFund = makeInstrument({
      id: "inst_fund",
      data_source_provider: "sitca_fund",
      data_source_code: "DIOB2",
    });
    const state = makeState({
      instruments: [linkedFund],
      schedules: [
        baseSchedule({ id: "s1", name: "定期定額 1" }),
        baseSchedule({ id: "s2", name: "定期定額 2" }),
      ],
    });
    const fetchFundNav = vi.fn(
      async (): Promise<FundNavResult> => ({
        ok: true,
        provider: "sitca_fund",
        code: "DIOB2",
        price: 150,
        currency: "TWD",
        asOfDate: todayLocalYmd(),
      }),
    );
    const setInstrumentPrice = vi.fn<FinanceActions["setInstrumentPrice"]>();
    await syncDueInvestBuyPrices(state, { fetchFundNav, setInstrumentPrice });
    expect(fetchFundNav).toHaveBeenCalledTimes(1);
  });

  it("syncs linked TWD ETF/stock and linked USD stock with matching providers", async () => {
    const twEtf = makeInstrument({
      id: "inst_tw_etf",
      asset_class: "etf",
      currency: "TWD",
      symbol: "0050",
      data_source_provider: "tw_stock",
      data_source_code: "0050",
    });
    const usdMismatched = makeInstrument({
      id: "inst_usd_mismatch",
      asset_class: "stock",
      currency: "USD",
      symbol: "AAPL",
      data_source_provider: "tw_stock",
      data_source_code: "AAPL",
    });
    const usdStock = makeInstrument({
      id: "inst_usd_stock",
      asset_class: "stock",
      currency: "USD",
      symbol: "VOO",
      data_source_provider: "us_stock",
      data_source_code: "VOO",
    });
    const state = makeState({
      instruments: [twEtf, usdMismatched, usdStock],
      schedules: [
        baseSchedule({
          id: "s_etf",
          name: "0050 定期定額",
          instrument_id: "inst_tw_etf",
        }),
        baseSchedule({
          id: "s_usd_mismatch",
          name: "AAPL 錯誤來源",
          instrument_id: "inst_usd_mismatch",
        }),
        baseSchedule({
          id: "s_usd",
          name: "VOO 定期定額",
          instrument_id: "inst_usd_stock",
        }),
      ],
    });
    const fetchFundNav = vi.fn(
      async (provider: string, code: string): Promise<FundNavResult> => {
        if (provider === "us_stock") {
          return {
            ok: true,
            provider: "us_stock",
            code,
            price: 550.25,
            currency: "USD",
            asOfDate: todayLocalYmd(),
          };
        }
        return {
          ok: true,
          provider: "tw_stock",
          code: "0050",
          price: 85.5,
          currency: "TWD",
          asOfDate: todayLocalYmd(),
        };
      },
    );
    const setInstrumentPrice = vi.fn<FinanceActions["setInstrumentPrice"]>();
    await syncDueInvestBuyPrices(state, { fetchFundNav, setInstrumentPrice });
    expect(fetchFundNav).toHaveBeenCalledTimes(2);
    expect(fetchFundNav).toHaveBeenCalledWith("tw_stock", "0050");
    expect(fetchFundNav).toHaveBeenCalledWith("us_stock", "VOO");
    expect(setInstrumentPrice).toHaveBeenCalledWith(
      "inst_tw_etf",
      85.5,
      todayLocalYmd(),
      twEtf,
    );
    expect(setInstrumentPrice).toHaveBeenCalledWith(
      "inst_usd_stock",
      550.25,
      todayLocalYmd(),
      usdStock,
    );
  });
});
