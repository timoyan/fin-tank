/** @vitest-environment node */
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import {
  SCOPE_FINANCE_PORTFOLIO_BOOKS_READ,
  SCOPE_FINANCE_READ,
} from "#fn/oauth/scopes";
import {
  disposeWorkersTestPlatform,
  resetWorkersTestDb,
  startWorkersTestPlatform,
  type WorkersTestEnv,
} from "../../test/harness";
import { gateToolsCallScope } from "./server";
import { registerFinTankTools } from "./tools";
import type { McpAuthContext } from "./types";

const mocks = vi.hoisted(() => ({
  readPortfolioHoldings: vi.fn(),
  readDividendYear: vi.fn(),
  readNetWorthHistory: vi.fn(),
  readLoans: vi.fn(),
  readRetirementSummary: vi.fn(),
  listSchedules: vi.fn(),
  listPortfolioBooks: vi.fn(),
}));

vi.mock("#fn/chatReads/domains/portfolio", () => ({
  readPortfolioHoldings: mocks.readPortfolioHoldings,
  readDividendYear: mocks.readDividendYear,
}));
vi.mock("#fn/chatReads/domains/loansAndNetWorth", () => ({
  readLoans: mocks.readLoans,
  readNetWorthHistory: mocks.readNetWorthHistory,
  parseLoanStatusFilter: (raw: unknown) =>
    raw === "bad" ? null : raw === "paid_off" ? "paid_off" : "open",
  LOAN_STATUS_ERROR: "status 須為 open、paid_off 或 all",
  NET_WORTH_LIMIT_ERROR: "limit 須為 1 到 24 的整數",
}));
vi.mock("#fn/chatReads/domains/retirement", () => ({
  readRetirementSummary: mocks.readRetirementSummary,
}));
vi.mock("./scheduleReads", () => ({
  listSchedules: mocks.listSchedules,
}));
vi.mock("./portfolioBookReads", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./portfolioBookReads")>()),
  listPortfolioBooks: mocks.listPortfolioBooks,
}));

type Result = { isError?: boolean; content: { text: string }[] };
type Handler = (args: Record<string, unknown>) => Promise<Result>;

function setup(scopes: string[], authOverrides: Partial<McpAuthContext> = {}) {
  const handlers = new Map<string, Handler>();
  const server = {
    registerTool: (name: string, _config: unknown, cb: Handler) => {
      handlers.set(name, cb);
    },
  } as unknown as McpServer;
  const db = {} as D1Database;
  const auth: McpAuthContext = {
    kind: "oauth_grant",
    userId: "u1",
    clientId: "c1",
    grantId: "g1",
    scopes,
    resource: null,
    ...authOverrides,
  };
  registerFinTankTools(server, db, auth);
  const call = (name: string, args: Record<string, unknown> = {}) => {
    const h = handlers.get(name);
    if (!h) throw new Error(`tool ${name} not registered`);
    return h(args);
  };
  const registered = [...handlers.keys()];
  return { call, registered, auth };
}

function toolCallRequest(name: string) {
  return new Request("https://fin-tank.example.com/api/mcp", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name, arguments: {} },
    }),
  });
}

describe("MCP read expansion scope isolation", () => {
  it("returns 403 insufficient_scope for portfolio tools without finance:portfolio-books:read", async () => {
    const auth: McpAuthContext = {
      kind: "oauth_grant",
      userId: "u1",
      clientId: "c1",
      grantId: "g1",
      scopes: [SCOPE_FINANCE_READ],
      resource: null,
    };
    for (const tool of [
      "list_portfolio_books",
      "get_portfolio_book_holdings",
      "list_portfolio_book_trades",
    ]) {
      const res = await gateToolsCallScope(toolCallRequest(tool), auth);
      expect(res?.status).toBe(403);
      expect(await res?.json()).toEqual({ error: "insufficient_scope" });
    }
  });

  it("omits personal advanced tools without finance:read", () => {
    const { registered } = setup([]);
    for (const name of [
      "get_portfolio_holdings",
      "get_dividend_year",
      "get_net_worth_history",
      "get_loans",
      "get_retirement_summary",
      "list_schedules",
    ]) {
      expect(registered).not.toContain(name);
    }
  });
});

describe("MCP read expansion personal tools", () => {
  beforeEach(() => {
    mocks.readPortfolioHoldings.mockReset();
    mocks.readDividendYear.mockReset();
    mocks.readNetWorthHistory.mockReset();
    mocks.readLoans.mockReset();
    mocks.readRetirementSummary.mockReset();
    mocks.listSchedules.mockReset();
    mocks.readPortfolioHoldings.mockResolvedValue({ holding_count: 0 });
    mocks.readDividendYear.mockResolvedValue({ year: 2026 });
    mocks.readNetWorthHistory.mockResolvedValue({ months: [] });
    mocks.readLoans.mockResolvedValue({ loans: [] });
    mocks.readRetirementSummary.mockResolvedValue({});
    mocks.listSchedules.mockResolvedValue({ schedules: [] });
  });

  it("registers and calls all six personal read expansion tools", async () => {
    const { call, registered } = setup([SCOPE_FINANCE_READ]);
    for (const name of [
      "get_portfolio_holdings",
      "get_dividend_year",
      "get_net_worth_history",
      "get_loans",
      "get_retirement_summary",
      "list_schedules",
    ]) {
      expect(registered).toContain(name);
      expect((await call(name)).isError).not.toBe(true);
    }
  });

  it("validates net worth limit and loan status", async () => {
    const { call } = setup([SCOPE_FINANCE_READ]);
    const badLimit = await call("get_net_worth_history", { limit: 25 });
    expect(badLimit.isError).toBe(true);
    expect(badLimit.content[0].text).toContain("limit");

    const badLoan = await call("get_loans", { status: "bad" });
    expect(badLoan.isError).toBe(true);
  });

  it("passes allowedFundingIds to list_schedules", async () => {
    const { call } = setup([SCOPE_FINANCE_READ], {
      resourceConstraints: { fundingIds: ["f1"] },
    });
    await call("list_schedules", { include_disabled: true });
    expect(mocks.listSchedules).toHaveBeenCalledWith(
      expect.anything(),
      "u1",
      expect.objectContaining({
        includeDisabled: true,
        allowedFundingIds: ["f1"],
      }),
    );
  });
});

describe("MCP read expansion portfolio list tool", () => {
  beforeEach(() => {
    mocks.listPortfolioBooks.mockReset();
    mocks.listPortfolioBooks.mockResolvedValue({ ok: true, data: [] });
  });

  it("registers list_portfolio_books only with portfolio-books scope", () => {
    const without = setup([SCOPE_FINANCE_READ]).registered;
    expect(without).not.toContain("list_portfolio_books");
    const withScope = setup([SCOPE_FINANCE_PORTFOLIO_BOOKS_READ]).registered;
    expect(withScope).toContain("list_portfolio_books");
  });
});

describe("MCP read expansion D1 portfolio deny paths", () => {
  let env: WorkersTestEnv;
  const NOW = 1_700_000_000_000;

  beforeAll(async () => {
    env = await startWorkersTestPlatform();
  });
  afterAll(async () => {
    await disposeWorkersTestPlatform();
  });

  beforeEach(async () => {
    await resetWorkersTestDb(env);
    await env.DB.prepare(
      `INSERT INTO users (id, email, nickname, email_verified, created_at) VALUES ('owner', 'o@t.example', 'O', 1, ?)`,
    )
      .bind(NOW)
      .run();
    await env.DB.prepare(
      `INSERT INTO portfolio_books (user_id, id, name, currency, status, sharing_paused, allow_mcp_access, updated_at, is_deleted)
       VALUES ('owner', 'B_OFF', '關閉 MCP', 'TWD', 'open', 0, 0, ?, 0)`,
    )
      .bind(NOW)
      .run();
  });

  it("denies holdings when allow_mcp_access is 0", async () => {
    const handlers = new Map<string, Handler>();
    const server = {
      registerTool: (name: string, _c: unknown, cb: Handler) => {
        handlers.set(name, cb);
      },
    } as unknown as McpServer;
    registerFinTankTools(server, env.DB, {
      kind: "oauth_grant",
      userId: "owner",
      clientId: "c1",
      grantId: "g1",
      scopes: [SCOPE_FINANCE_PORTFOLIO_BOOKS_READ],
      resource: null,
    });
    const h = handlers.get("get_portfolio_book_holdings");
    expect(h).toBeDefined();
    if (!h) return;
    const res = await h({ book_id: "B_OFF" });
    expect(res.isError).toBe(true);
    expect(res.content[0].text).toContain("未開放");
  });

  it("rejects invalid list_portfolio_book_trades limit via tool handler", async () => {
    await env.DB.prepare(
      `INSERT INTO portfolio_books (user_id, id, name, currency, status, sharing_paused, allow_mcp_access, updated_at, is_deleted)
       VALUES ('owner', 'B_OK', '開放', 'TWD', 'open', 0, 1, ?, 0)`,
    )
      .bind(NOW)
      .run();
    await env.DB.prepare(
      `INSERT INTO portfolio_members (book_id, user_id, role, updated_at)
       VALUES ('B_OK', 'owner', 'owner', ?)`,
    )
      .bind(NOW)
      .run();
    const handlers = new Map<string, Handler>();
    const server = {
      registerTool: (name: string, _c: unknown, cb: Handler) => {
        handlers.set(name, cb);
      },
    } as unknown as McpServer;
    registerFinTankTools(server, env.DB, {
      kind: "oauth_grant",
      userId: "owner",
      clientId: "c1",
      grantId: "g1",
      scopes: [SCOPE_FINANCE_PORTFOLIO_BOOKS_READ],
      resource: null,
    });
    const h = handlers.get("list_portfolio_book_trades");
    expect(h).toBeDefined();
    if (!h) return;
    const res = await h({ book_id: "B_OK", limit: 201 });
    expect(res.isError).toBe(true);
    expect(res.content[0].text).toContain("limit");
  });
});
