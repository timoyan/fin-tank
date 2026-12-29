import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "@/shared/api/apiClient";
import { todayLocalYmd } from "@/shared/model/finance/scheduleTime";
import { useFinanceStore } from "@/shared/model/finance/store";
import { syncDueInvestBuyPrices } from "@/shared/sync/fundNavAutoSync";
import { applyDueSchedules } from "@/shared/sync/runClientSync";

const getJson = vi.fn();

vi.mock("@/shared/api/apiClient", () => ({
  api: {
    get: vi.fn(() => ({ json: (...args: unknown[]) => getJson(...args) })),
    post: vi.fn(() => ({ json: vi.fn() })),
  },
}));

vi.mock("@/shared/sync/fundNavAutoSync", () => ({
  syncDueInvestBuyPrices: vi.fn().mockResolvedValue(undefined),
}));

function jsonForPath(path: string): unknown {
  if (path === "schedules") {
    return {
      schedules: [
        {
          id: "sched-daily",
          name: "每日咖啡",
          kind: "cash",
          amount: -50,
          currency: "TWD",
          frequency: "daily",
          interval: 1,
          startDate: todayLocalYmd(),
          endDate: null,
          timezone: "Asia/Taipei",
          source_funding_id: "f1",
          dest_funding_id: null,
          category_id: "cat-exp",
          instrument_id: null,
          rule_model: "v2",
          is_paused: 0,
          legacy_status: null,
          is_deleted: 0,
          updated_at: 1,
        },
      ],
    };
  }
  if (path === "loans") return { loans: [], loanRatePeriods: [] };
  if (path === "funding") {
    return {
      fundingLocations: [
        {
          id: "f1",
          name: "現金",
          kind: "cash",
          bank_id: null,
          currency: "TWD",
          balance: 1000,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
    };
  }
  if (path === "categories") {
    return {
      categories: [
        {
          id: "cat-exp",
          group_id: "g1",
          name: "餐飲",
          type: "expense",
          updated_at: 1,
          is_deleted: 0,
        },
      ],
    };
  }
  if (path === "tank-types") return { tankTypes: [] };
  if (path === "instruments") return { instruments: [] };
  if (path === "positions") return { positions: [] };
  if (path.startsWith("transactions?")) return { items: [] };
  return {};
}

describe("applyDueSchedules after empty store (logout／P4)", () => {
  beforeEach(() => {
    getJson.mockReset();
    vi.mocked(api.get).mockClear();
    getJson.mockImplementation(async () => {
      const path = String(vi.mocked(api.get).mock.calls.at(-1)?.[0] ?? "");
      return jsonForPath(path);
    });
    vi.mocked(syncDueInvestBuyPrices).mockClear();
    useFinanceStore.setState({
      schedules: [],
      loans: [],
      loanRatePeriods: [],
      fundingLocations: [],
      categories: [],
      instruments: [],
      positions: [],
      transactions: [],
      last_sync_time: 0,
    });
  });

  it("hydrates schedules from GET and posts today's cash occurrence", async () => {
    const result = await applyDueSchedules();
    expect(result.posted).toBe(1);
    const today = todayLocalYmd();
    const tx = useFinanceStore
      .getState()
      .transactions.find((t) => t.id === `schedtx-sched-daily-${today}`);
    expect(tx?.amount).toBe(-50);
    expect(useFinanceStore.getState().schedules).toHaveLength(1);
    expect(syncDueInvestBuyPrices).toHaveBeenCalled();
  });

  it("skips when server already has the deterministic tx id", async () => {
    const today = todayLocalYmd();
    getJson.mockImplementation(async () => {
      const path = String(vi.mocked(api.get).mock.calls.at(-1)?.[0] ?? "");
      if (path.startsWith("transactions?")) {
        return {
          items: [
            {
              id: `schedtx-sched-daily-${today}`,
              date: today,
              amount: -50,
              currency: "TWD",
              exchange_rate: 1,
              category_id: "cat-exp",
              source_funding_id: "f1",
              dest_funding_id: null,
              description: "排程：每日咖啡",
              kind: "cash",
              updated_at: 9,
              is_deleted: 0,
            },
          ],
        };
      }
      return jsonForPath(path);
    });
    const result = await applyDueSchedules();
    expect(result.posted).toBe(0);
    expect(result.skipped).toBeGreaterThanOrEqual(1);
  });
});
