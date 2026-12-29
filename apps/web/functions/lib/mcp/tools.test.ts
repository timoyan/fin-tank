/** @vitest-environment node */
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { McpFundingLocation } from "#fn/mcp/catalog";
import { SCOPE_FINANCE_READ, SCOPE_FINANCE_TX_CREATE } from "#fn/oauth/scopes";
import {
  formatFundingLocationForMcp,
  registerFinTankTools,
  TOOL_NAMES,
} from "./tools";

const mocks = vi.hoisted(() => ({
  listFundingLocations: vi.fn(),
  loadExchangeRates: vi.fn(),
}));

vi.mock("./catalog", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./catalog")>()),
  listFundingLocations: mocks.listFundingLocations,
}));

vi.mock("./projections", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./projections")>()),
  loadExchangeRates: mocks.loadExchangeRates,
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
  const db = {} as unknown as D1Database;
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
  return { call, db, registered: [...handlers.keys()].sort() };
}

describe("MCP TOOL_NAMES", () => {
  it("registers personal and shared-ledger tools; update only for personal cash", () => {
    expect(TOOL_NAMES).toHaveLength(20);
    expect([...TOOL_NAMES].sort()).toEqual(
      [
        "create_category",
        "create_category_group",
        "create_ledger_expense",
        "create_personal_transaction",
        "get_invest_year",
        "get_ledger_settlement",
        "get_month_stats",
        "get_personal_snapshot",
        "get_personal_transaction",
        "get_year_cashflow",
        "list_categories",
        "list_category_groups",
        "list_funding_locations",
        "list_ledger_categories",
        "list_ledger_expenses",
        "list_ledger_parties",
        "list_shared_ledgers",
        "list_spend_calendar",
        "list_transactions",
        "update_personal_transaction",
      ].sort(),
    );
    for (const name of TOOL_NAMES) {
      expect(name).not.toMatch(/delete/i);
    }
  });

  it("omits category write tools when only finance:transactions:create is granted", () => {
    const { registered } = setup([SCOPE_FINANCE_READ, SCOPE_FINANCE_TX_CREATE]);
    expect(registered).not.toContain("create_category_group");
    expect(registered).not.toContain("create_category");
    expect(registered).toContain("create_personal_transaction");
    expect(registered).toContain("update_personal_transaction");
  });
});

describe("formatFundingLocationForMcp", () => {
  it("keeps balance_native and balance_twd for cash/bank_account and strips classification", () => {
    const cash: McpFundingLocation = {
      id: "f_cash",
      name: "現金",
      currency: "TWD",
      balance_native: 12000,
      balance_twd: 12000,
      kind: "cash",
      can_payoff: 0,
      can_use_for_investment: 1,
      bank_name: null,
      classification: "asset",
    };
    const formatted = formatFundingLocationForMcp(cash);
    expect(formatted).toEqual({
      id: "f_cash",
      name: "現金",
      currency: "TWD",
      balance_native: 12000,
      balance_twd: 12000,
      kind: "cash",
      can_payoff: 0,
      can_use_for_investment: 1,
      bank_name: null,
    });
    expect("classification" in formatted).toBe(false);

    const bankAcc: McpFundingLocation = {
      id: "f_usd",
      name: "美金活存",
      currency: "USD",
      balance_native: 500,
      balance_twd: 16000,
      kind: "bank_account",
      can_payoff: 0,
      can_use_for_investment: 1,
      bank_name: "國泰世華",
      classification: "asset",
    };
    expect(formatFundingLocationForMcp(bankAcc)).toEqual({
      id: "f_usd",
      name: "美金活存",
      currency: "USD",
      balance_native: 500,
      balance_twd: 16000,
      kind: "bank_account",
      can_payoff: 0,
      can_use_for_investment: 1,
      bank_name: "國泰世華",
    });
  });

  it("omits balance_native, balance_twd, and classification for credit_card while keeping id and flags", () => {
    const card: McpFundingLocation = {
      id: "f_cc",
      name: "國泰卡",
      currency: "TWD",
      balance_native: -350000,
      balance_twd: -350000,
      kind: "credit_card",
      can_payoff: 1,
      can_use_for_investment: 0,
      bank_name: "國泰世華",
      classification: "liability",
    };
    const formatted = formatFundingLocationForMcp(card);
    expect(formatted).toEqual({
      id: "f_cc",
      name: "國泰卡",
      currency: "TWD",
      kind: "credit_card",
      can_payoff: 1,
      can_use_for_investment: 0,
      bank_name: "國泰世華",
    });
    expect("balance_native" in formatted).toBe(false);
    expect("balance_twd" in formatted).toBe(false);
    expect("classification" in formatted).toBe(false);
  });

  it("does not synthesize balance_twd when omitted on a non-card item", () => {
    const cashNoTwd: McpFundingLocation = {
      id: "f_jpy",
      name: "日幣現金",
      currency: "JPY",
      balance_native: 10000,
      kind: "cash",
      can_payoff: 0,
      can_use_for_investment: 1,
      bank_name: null,
      classification: "asset",
    };
    const formatted = formatFundingLocationForMcp(cashNoTwd);
    expect("balance_twd" in formatted).toBe(false);
    expect("classification" in formatted).toBe(false);
    expect(formatted).toEqual({
      id: "f_jpy",
      name: "日幣現金",
      currency: "JPY",
      balance_native: 10000,
      kind: "cash",
      can_payoff: 0,
      can_use_for_investment: 1,
      bank_name: null,
    });
  });
});

describe("MCP list_funding_locations handler", () => {
  beforeEach(() => {
    mocks.listFundingLocations.mockReset();
    mocks.loadExchangeRates.mockReset();
    mocks.loadExchangeRates.mockResolvedValue({ TWD: 1, USD: 0.03125 });
  });

  it("passes include_deleted -> includeDeleted and formats every returned item", async () => {
    const items: McpFundingLocation[] = [
      {
        id: "f_cash",
        name: "現金",
        currency: "TWD",
        balance_native: 5000,
        balance_twd: 5000,
        kind: "cash",
        can_payoff: 0,
        can_use_for_investment: 1,
        bank_name: null,
        classification: "asset",
      },
      {
        id: "f_cc",
        name: "國泰卡",
        currency: "TWD",
        balance_native: -350000,
        balance_twd: -350000,
        kind: "credit_card",
        can_payoff: 1,
        can_use_for_investment: 0,
        bank_name: "國泰世華",
        classification: "liability",
      },
    ];
    mocks.listFundingLocations.mockResolvedValue(items);

    const { call, db } = setup([SCOPE_FINANCE_READ]);
    const res = await call("list_funding_locations", { include_deleted: true });
    expect(res.isError).not.toBe(true);
    expect(mocks.listFundingLocations).toHaveBeenCalledWith(
      db,
      "u1",
      { TWD: 1, USD: 0.03125 },
      { includeDeleted: true },
    );

    const parsed = JSON.parse(res.content[0].text) as Record<string, unknown>[];
    expect(parsed).toEqual([
      {
        id: "f_cash",
        name: "現金",
        currency: "TWD",
        balance_native: 5000,
        balance_twd: 5000,
        kind: "cash",
        can_payoff: 0,
        can_use_for_investment: 1,
        bank_name: null,
      },
      {
        id: "f_cc",
        name: "國泰卡",
        currency: "TWD",
        kind: "credit_card",
        can_payoff: 1,
        can_use_for_investment: 0,
        bank_name: "國泰世華",
      },
    ]);
  });

  it("defaults includeDeleted to false when include_deleted is omitted", async () => {
    mocks.listFundingLocations.mockResolvedValue([]);
    const { call, db } = setup([SCOPE_FINANCE_READ]);
    const res = await call("list_funding_locations", {});
    expect(res.isError).not.toBe(true);
    expect(mocks.listFundingLocations).toHaveBeenCalledWith(
      db,
      "u1",
      { TWD: 1, USD: 0.03125 },
      { includeDeleted: false },
    );
  });

  it("omits list_funding_locations when finance:read scope is missing", () => {
    const { registered } = setup([]);
    expect(registered).toEqual([]);
    expect(mocks.loadExchangeRates).not.toHaveBeenCalled();
    expect(mocks.listFundingLocations).not.toHaveBeenCalled();
  });
});
