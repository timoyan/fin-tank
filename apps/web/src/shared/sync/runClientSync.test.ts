import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "@/shared/api/apiClient";
import { useFinanceStore } from "@/shared/model/finance/store";
import { runClientSync } from "@/shared/sync/runClientSync";

const getJson = vi.fn();
const postJson = vi.fn();

vi.mock("@/shared/api/apiClient", () => ({
  api: {
    get: vi.fn(() => ({ json: (...args: unknown[]) => getJson(...args) })),
    post: vi.fn(() => ({ json: (...args: unknown[]) => postJson(...args) })),
  },
}));

vi.mock("@/shared/sync/fundNavAutoSync", () => ({
  syncDueInvestBuyPrices: vi.fn().mockResolvedValue(undefined),
}));

describe("runClientSync cursor + pullSince", () => {
  beforeEach(() => {
    getJson.mockReset();
    postJson.mockReset();
    vi.mocked(api.get).mockClear();
    vi.mocked(api.post).mockClear();
    getJson.mockResolvedValue({
      timestamp: 1000,
      has_more: false,
      data: { portfolioCapitalEvents: [] },
    });
    postJson.mockResolvedValue({ success: true, server_timestamp: 1000 });
    useFinanceStore.setState({
      last_sync_time: 500,
      sync_cursor: encodeURIComponent(
        JSON.stringify({ v: 2, i: 20, u: 1, id: "stuck" }),
      ),
      sync_domain_versions: {},
      ledgers: [],
      ledgerMembers: [],
      portfolioBooks: [],
      portfolioMembers: [],
      portfolioCapitalEvents: [],
      instruments: [],
      positions: [],
      transactions: [],
    });
  });

  it("does not send stored sync_cursor on scope=ledgers", async () => {
    await runClientSync({ scope: "ledgers", userId: "u1" });
    expect(api.get).toHaveBeenCalledWith(
      expect.stringMatching(/^sync\?since=500&scope=ledgers$/),
    );
  });

  it("honors pullSince=0 for healing ledgers pull", async () => {
    await runClientSync({ scope: "ledgers", userId: "u1", pullSince: 0 });
    expect(api.get).toHaveBeenCalledWith(
      expect.stringMatching(/^sync\?since=0&scope=ledgers$/),
    );
  });

  it("still sends stored sync_cursor on scope=personal", async () => {
    await runClientSync({ scope: "personal", userId: "u1" });
    expect(api.get).toHaveBeenCalledWith(
      expect.stringMatching(/^sync\?since=500&scope=personal&cursor=/),
    );
  });

  it("skipPush does not POST after pull", async () => {
    useFinanceStore.setState({
      last_sync_time: 0,
      sync_cursor: null,
      banks: [
        {
          id: "b1",
          name: "B",
          typical_statement_day: null,
          updated_at: 10,
          is_deleted: 0,
        },
      ],
    });
    getJson.mockResolvedValue({
      timestamp: 2000,
      has_more: false,
      data: { banks: [] },
    });
    await runClientSync({
      scope: "all",
      userId: "u1",
      pullSince: 0,
      skipPush: true,
    });
    expect(api.get).toHaveBeenCalled();
    expect(api.post).toHaveBeenCalledTimes(0);
    expect(useFinanceStore.getState().last_sync_time).toBe(2000);
  });

  it("advances last_sync_time past pushed outbound updated_at (P4 invalidate echo)", async () => {
    useFinanceStore.setState({
      last_sync_time: 500,
      sync_cursor: null,
      instruments: [
        {
          id: "inst1",
          name: "Fund",
          symbol: "F",
          asset_class: "fund",
          currency: "TWD",
          last_price: 10,
          last_price_at: 900,
          updated_at: 900,
          is_deleted: 0,
        },
      ],
      portfolioCapitalEvents: [
        {
          id: "pcap1",
          book_id: "book1",
          kind: "pnl",
          member_user_id: "u1",
          participant_id: null,
          amount: 100,
          currency: "TWD",
          note: "區段獲利",
          created_by: "u1",
          date: "2026-09-25",
          updated_at: 950,
          is_deleted: 0,
        },
      ],
    });
    getJson.mockResolvedValue({
      timestamp: 800,
      has_more: false,
      invalidate: ["instruments", "portfolio"],
      data: {},
    });
    postJson.mockResolvedValue({ success: true, server_timestamp: 810 });

    const result = await runClientSync({ scope: "all", userId: "u1" });

    expect(api.post).toHaveBeenCalled();
    expect(useFinanceStore.getState().last_sync_time).toBe(950);
    expect(result.serverTime).toBe(950);
    // Pull domains union outbound (instruments → also stats).
    expect(result.invalidate).toEqual(["instruments", "portfolio", "stats"]);
  });

  it("unions outbound transaction domains onto a quiet P4 pull invalidate", async () => {
    useFinanceStore.setState({
      last_sync_time: 500,
      sync_cursor: null,
      transactions: [
        {
          id: "tx1",
          date: "2026-09-25",
          category_id: "c1",
          amount: -100,
          source_funding_id: "cash",
          dest_funding_id: null,
          description: null,
          currency: "TWD",
          exchange_rate: 1,
          updated_at: 900,
          is_deleted: 0,
          kind: "cash",
        },
      ],
    });
    getJson.mockResolvedValue({
      timestamp: 800,
      has_more: false,
      invalidate: [],
      data: {},
    });
    postJson.mockResolvedValue({ success: true, server_timestamp: 810 });

    const result = await runClientSync({ scope: "personal", userId: "u1" });

    expect(api.post).toHaveBeenCalled();
    expect(result.invalidate).toEqual(["transactions", "stats", "funding"]);
  });

  it("skipPull omits GET and still POSTs outbound with invalidate domains", async () => {
    useFinanceStore.setState({
      last_sync_time: 500,
      sync_cursor: null,
      transactions: [
        {
          id: "tx1",
          date: "2026-09-25",
          category_id: "c1",
          amount: -100,
          source_funding_id: "cash",
          dest_funding_id: null,
          description: null,
          currency: "TWD",
          exchange_rate: 1,
          updated_at: 900,
          is_deleted: 0,
          kind: "cash",
        },
      ],
    });
    postJson.mockResolvedValue({ success: true, server_timestamp: 810 });

    const result = await runClientSync({
      scope: "all",
      userId: "u1",
      skipPull: true,
    });

    expect(
      vi
        .mocked(api.get)
        .mock.calls.filter((c) => String(c[0]).startsWith("sync")),
    ).toHaveLength(0);
    expect(api.post).toHaveBeenCalled();
    expect(result.invalidate).toEqual(["transactions", "stats", "funding"]);
  });

  it("skipPull with no outbound returns quiet invalidate [] without GET", async () => {
    useFinanceStore.setState({
      last_sync_time: 500,
      sync_cursor: null,
      transactions: [],
      banks: [],
      instruments: [],
      positions: [],
    });

    const result = await runClientSync({
      scope: "all",
      userId: "u1",
      skipPull: true,
    });

    expect(
      vi
        .mocked(api.get)
        .mock.calls.filter((c) => String(c[0]).startsWith("sync")),
    ).toHaveLength(0);
    expect(api.post).not.toHaveBeenCalled();
    expect(result.invalidate).toEqual([]);
  });

  it("applies invalidate when pull data is empty object (113)", async () => {
    getJson.mockResolvedValue({
      timestamp: 2000,
      has_more: false,
      invalidate: ["funding", "stats"],
      data: {},
    });

    const result = await runClientSync({ scope: "personal", userId: "u1" });

    expect(api.get).toHaveBeenCalled();
    expect(result.invalidate).toEqual(["funding", "stats"]);
    expect(useFinanceStore.getState().last_sync_time).toBe(2000);
  });

  it("applies invalidate when pull omits data key (113)", async () => {
    getJson.mockResolvedValue({
      timestamp: 2100,
      has_more: false,
      invalidate: ["ledgers"],
    });

    const result = await runClientSync({ scope: "ledgers", userId: "u1" });

    expect(result.invalidate).toEqual(["ledgers"]);
  });

  it("pullSince=0 still GETs even when skipPull is set", async () => {
    await runClientSync({
      scope: "ledgers",
      userId: "u1",
      pullSince: 0,
      skipPull: true,
    });
    expect(api.get).toHaveBeenCalledWith(
      expect.stringMatching(/^sync\?since=0&scope=ledgers$/),
    );
  });

  it("sends stored versions on GET and merges response versions (114)", async () => {
    useFinanceStore.setState({
      sync_cursor: null,
      sync_domain_versions: { funding: 100 },
    });
    getJson.mockResolvedValue({
      timestamp: 2000,
      has_more: false,
      invalidate: ["stats"],
      versions: { stats: 1500 },
      data: {},
    });

    await runClientSync({ scope: "personal", userId: "u1" });

    expect(api.get).toHaveBeenCalledWith(
      expect.stringMatching(/^sync\?since=500&scope=personal&versions=/),
    );
    const url = vi.mocked(api.get).mock.calls[0][0] as string;
    expect(decodeURIComponent(url.split("versions=")[1])).toBe(
      '{"funding":100}',
    );
    expect(useFinanceStore.getState().sync_domain_versions).toEqual({
      funding: 100,
      stats: 1500,
    });
  });

  it("skipPull does not send versions GET (114)", async () => {
    useFinanceStore.setState({ sync_domain_versions: { funding: 1 } });
    const result = await runClientSync({
      scope: "personal",
      userId: "u1",
      skipPull: true,
    });
    expect(
      vi
        .mocked(api.get)
        .mock.calls.filter((c) => String(c[0]).startsWith("sync")),
    ).toHaveLength(0);
    expect(result.invalidate).toEqual([]);
  });
});

describe("runClientSync outbound shared ledgers", () => {
  beforeEach(() => {
    getJson.mockReset();
    postJson.mockReset();
    vi.mocked(api.get).mockClear();
    vi.mocked(api.post).mockClear();
    postJson.mockResolvedValue({ success: true, server_timestamp: 2000 });
    useFinanceStore.setState({
      last_sync_time: 500,
      sync_cursor: null,
      sync_domain_versions: {},
      ledgers: [],
      ledgerMembers: [],
      ledgerCategories: [],
      ledgerExpenses: [],
      portfolioBooks: [],
      portfolioMembers: [],
      portfolioCapitalEvents: [],
      instruments: [],
      positions: [],
      transactions: [],
    });
  });

  it("pushes owned dirty ledgers and skips viewer-only dirty rows", async () => {
    useFinanceStore.setState({
      ledgers: [
        {
          id: "L-own",
          name: "我的",
          start_date: "2026-01-01",
          end_date: null,
          note: null,
          status: "open",
          owner_user_id: "u1",
          sharing_paused: 0,
          sharing_paused_at: null,
          updated_at: 900,
          is_deleted: 0,
        },
        {
          id: "L-view",
          name: "別人的",
          start_date: "2026-01-01",
          end_date: null,
          note: null,
          status: "open",
          owner_user_id: "u2",
          sharing_paused: 0,
          sharing_paused_at: null,
          updated_at: 950,
          is_deleted: 0,
        },
      ],
      ledgerMembers: [
        {
          ledger_id: "L-own",
          user_id: "u1",
          role: "owner",
          nickname: null,
          updated_at: 900,
        },
        {
          ledger_id: "L-view",
          user_id: "u1",
          role: "viewer",
          nickname: null,
          updated_at: 950,
        },
      ],
    });

    await runClientSync({ scope: "ledgers", userId: "u1", skipPull: true });

    expect(api.post).toHaveBeenCalledTimes(1);
    const body = vi.mocked(api.post).mock.calls[0][1] as {
      json: { changes: { ledgers: { id: string }[] } };
    };
    expect(body.json.changes.ledgers.map((l) => l.id)).toEqual(["L-own"]);
  });
});
