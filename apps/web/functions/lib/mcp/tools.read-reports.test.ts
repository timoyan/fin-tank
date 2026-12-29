/** @vitest-environment node */
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SCOPE_FINANCE_READ } from "#fn/oauth/scopes";
import { currentTaipeiMonth } from "./projections";
import { SpendCalendarOverflowError } from "./spendCalendar";
import { registerFinTankTools } from "./tools";

const mocks = vi.hoisted(() => ({
  listSpendCalendarMonth: vi.fn(),
  getYearCashflowStats: vi.fn(),
  getInvestYearStats: vi.fn(),
}));

vi.mock("./spendCalendar", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./spendCalendar")>()),
  listSpendCalendarMonth: mocks.listSpendCalendarMonth,
}));
vi.mock("./yearStats", () => ({
  getYearCashflowStats: mocks.getYearCashflowStats,
}));
vi.mock("./investYearStats", () => ({
  getInvestYearStats: mocks.getInvestYearStats,
}));

type Result = { isError?: boolean; content: { text: string }[] };
type Handler = (args: Record<string, unknown>) => Promise<Result>;

function setup(scopes: string[]) {
  const handlers = new Map<string, Handler>();
  const server = {
    registerTool: (name: string, _config: unknown, cb: Handler) => {
      handlers.set(name, cb);
    },
  } as unknown as McpServer;
  const prepare = vi.fn(() => {
    throw new Error("db must not be called");
  });
  const db = { prepare } as unknown as D1Database;
  registerFinTankTools(server, db, {
    kind: "oauth_grant",
    userId: "u1",
    clientId: "c1",
    grantId: "g1",
    scopes,
    resource: null,
  });
  const call = (name: string, args: Record<string, unknown> = {}) => {
    const h = handlers.get(name);
    if (!h) throw new Error(`tool ${name} not registered`);
    return h(args);
  };
  return { call, prepare, db, registered: [...handlers.keys()] };
}

beforeEach(() => {
  mocks.listSpendCalendarMonth.mockReset();
  mocks.getYearCashflowStats.mockReset();
  mocks.getInvestYearStats.mockReset();
  mocks.listSpendCalendarMonth.mockResolvedValue({ month: "x", items: [] });
  mocks.getYearCashflowStats.mockResolvedValue({ year: 0, months: [] });
  mocks.getInvestYearStats.mockResolvedValue({ year: 0, instruments: [] });
});

describe("MCP read-report tools", () => {
  it("omits read-report tools without finance:read and leaks no amounts", () => {
    const { registered, prepare } = setup([]);
    for (const name of [
      "get_year_cashflow",
      "get_invest_year",
      "list_spend_calendar",
    ]) {
      expect(registered).not.toContain(name);
    }
    expect(prepare).not.toHaveBeenCalled();
    expect(mocks.getYearCashflowStats).not.toHaveBeenCalled();
    expect(mocks.getInvestYearStats).not.toHaveBeenCalled();
    expect(mocks.listSpendCalendarMonth).not.toHaveBeenCalled();
  });

  it.each(["0005", "0000", "9999", ""])("rejects year %j", async (year) => {
    const { call, prepare } = setup([SCOPE_FINANCE_READ]);
    for (const name of ["get_year_cashflow", "get_invest_year"]) {
      const r = await call(name, { year });
      expect(r.isError).toBe(true);
      expect(r.content[0].text).toBe("year 須為 1970-2100 的四位數字");
    }
    expect(prepare).not.toHaveBeenCalled();
    expect(mocks.getYearCashflowStats).not.toHaveBeenCalled();
    expect(mocks.getInvestYearStats).not.toHaveBeenCalled();
  });

  it.each(["2026-13", "2026-00", ""])("rejects month %j", async (month) => {
    const { call, prepare } = setup([SCOPE_FINANCE_READ]);
    for (const name of ["list_spend_calendar", "get_month_stats"]) {
      const r = await call(name, { month });
      expect(r.isError).toBe(true);
      expect(r.content[0].text).toBe("month 須為 YYYY-MM");
    }
    expect(prepare).not.toHaveBeenCalled();
    expect(mocks.listSpendCalendarMonth).not.toHaveBeenCalled();
  });

  it("maps SpendCalendarOverflowError to a tool error", async () => {
    const { call } = setup([SCOPE_FINANCE_READ]);
    mocks.listSpendCalendarMonth.mockRejectedValueOnce(
      new SpendCalendarOverflowError("2026-11"),
    );
    const r = await call("list_spend_calendar", { month: "2026-11" });
    expect(r.isError).toBe(true);
    expect(r.content[0].text).toBe(
      new SpendCalendarOverflowError("2026-11").message,
    );
  });

  it("get_year_cashflow: omitted → Taipei current year, 2026 passes through", async () => {
    const { call, db } = setup([SCOPE_FINANCE_READ]);
    const current = Number(currentTaipeiMonth().slice(0, 4));

    expect((await call("get_year_cashflow")).isError).toBe(false);
    expect(mocks.getYearCashflowStats).toHaveBeenLastCalledWith(
      db,
      "u1",
      current,
    );

    expect((await call("get_year_cashflow", { year: "2026" })).isError).toBe(
      false,
    );
    expect(mocks.getYearCashflowStats).toHaveBeenLastCalledWith(db, "u1", 2026);
  });

  it("get_invest_year: omitted → Taipei current year, 2026 passes through", async () => {
    const { call, db } = setup([SCOPE_FINANCE_READ]);
    const current = Number(currentTaipeiMonth().slice(0, 4));

    expect((await call("get_invest_year")).isError).toBe(false);
    expect(mocks.getInvestYearStats).toHaveBeenLastCalledWith(
      db,
      "u1",
      current,
    );

    expect((await call("get_invest_year", { year: "2026" })).isError).toBe(
      false,
    );
    expect(mocks.getInvestYearStats).toHaveBeenLastCalledWith(db, "u1", 2026);
  });

  it("list_spend_calendar: omitted → current month, 2026-11 passes through", async () => {
    const { call, db } = setup([SCOPE_FINANCE_READ]);

    expect((await call("list_spend_calendar")).isError).toBe(false);
    expect(mocks.listSpendCalendarMonth).toHaveBeenLastCalledWith(
      db,
      "u1",
      currentTaipeiMonth(),
    );

    expect(
      (await call("list_spend_calendar", { month: "2026-11" })).isError,
    ).toBe(false);
    expect(mocks.listSpendCalendarMonth).toHaveBeenLastCalledWith(
      db,
      "u1",
      "2026-11",
    );
  });
});
