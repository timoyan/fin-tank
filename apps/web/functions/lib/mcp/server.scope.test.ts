/** @vitest-environment node */
import { describe, expect, it } from "vitest";
import {
  SCOPE_FINANCE_CATEGORIES_CREATE,
  SCOPE_FINANCE_LEDGER_EXPENSES_CREATE,
  SCOPE_FINANCE_LEDGERS_READ,
  SCOPE_FINANCE_PORTFOLIO_BOOKS_READ,
  SCOPE_FINANCE_READ,
  SCOPE_FINANCE_TX_CREATE,
} from "#fn/oauth/scopes";
import { insufficientScopeHttp } from "./errors";
import {
  gateToolsCallScope,
  handleMcpRequest,
  requiredScopeForTool,
} from "./server";
import { TOOL_NAMES } from "./tools";
import type { McpAuthContext } from "./types";

const LEDGER_READ = new Set([
  "list_shared_ledgers",
  "list_ledger_categories",
  "list_ledger_parties",
  "list_ledger_expenses",
  "get_ledger_settlement",
]);

const PORTFOLIO_BOOK_READ = new Set([
  "list_portfolio_books",
  "get_portfolio_book_holdings",
  "list_portfolio_book_trades",
]);

describe("requiredScopeForTool", () => {
  it("maps each tool to its own scope", () => {
    for (const name of TOOL_NAMES) {
      if (
        name === "create_personal_transaction" ||
        name === "update_personal_transaction"
      ) {
        expect(requiredScopeForTool(name)).toBe(SCOPE_FINANCE_TX_CREATE);
      } else if (
        name === "create_category_group" ||
        name === "create_category"
      ) {
        expect(requiredScopeForTool(name)).toBe(
          SCOPE_FINANCE_CATEGORIES_CREATE,
        );
      } else if (name === "create_ledger_expense") {
        expect(requiredScopeForTool(name)).toBe(
          SCOPE_FINANCE_LEDGER_EXPENSES_CREATE,
        );
      } else if (LEDGER_READ.has(name)) {
        expect(requiredScopeForTool(name)).toBe(SCOPE_FINANCE_LEDGERS_READ);
      } else if (PORTFOLIO_BOOK_READ.has(name)) {
        expect(requiredScopeForTool(name)).toBe(
          SCOPE_FINANCE_PORTFOLIO_BOOKS_READ,
        );
      } else {
        expect(requiredScopeForTool(name)).toBe(SCOPE_FINANCE_READ);
      }
    }
  });

  it("does not let personal read satisfy a shared-ledger tool", () => {
    expect(requiredScopeForTool("list_shared_ledgers")).not.toBe(
      SCOPE_FINANCE_READ,
    );
    expect(requiredScopeForTool("create_ledger_expense")).not.toBe(
      SCOPE_FINANCE_TX_CREATE,
    );
    expect(requiredScopeForTool("create_category_group")).not.toBe(
      SCOPE_FINANCE_TX_CREATE,
    );
    expect(requiredScopeForTool("create_category")).not.toBe(
      SCOPE_FINANCE_TX_CREATE,
    );
    expect(requiredScopeForTool("list_category_groups")).toBe(
      SCOPE_FINANCE_READ,
    );
  });

  it("returns null for unknown tools", () => {
    expect(requiredScopeForTool("update_transaction")).toBeNull();
  });
});

function makeAuth(scopes: string[]): McpAuthContext {
  return {
    kind: "oauth_grant",
    userId: "user-1",
    clientId: "client-1",
    grantId: "grant-1",
    scopes,
    resource: "https://fin-tank.example.com/api/mcp",
  };
}

function makeToolCallRequest(toolName: string): Request {
  return new Request("https://fin-tank.example.com/api/mcp", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name: toolName, arguments: {} },
    }),
  });
}

describe("gateToolsCallScope", () => {
  it("returns 403 with WWW-Authenticate step-up header including existing and required scopes", async () => {
    const res = await gateToolsCallScope(
      makeToolCallRequest("create_category"),
      makeAuth([SCOPE_FINANCE_READ]),
    );
    expect(res).not.toBeNull();
    expect(res?.status).toBe(403);
    expect(await res?.json()).toEqual({ error: "insufficient_scope" });
    expect(res?.headers.get("WWW-Authenticate")).toBe(
      'Bearer realm="fin-tank", error="insufficient_scope", scope="finance:read finance:categories:create", resource_metadata="https://fin-tank.example.com/.well-known/oauth-protected-resource"',
    );
  });

  it("preserves all existing granted scopes in the step-up challenge", async () => {
    const res = await gateToolsCallScope(
      makeToolCallRequest("create_category"),
      makeAuth([SCOPE_FINANCE_READ, SCOPE_FINANCE_TX_CREATE]),
    );
    expect(res).not.toBeNull();
    expect(res?.status).toBe(403);
    expect(res?.headers.get("WWW-Authenticate")).toBe(
      'Bearer realm="fin-tank", error="insufficient_scope", scope="finance:read finance:transactions:create finance:categories:create", resource_metadata="https://fin-tank.example.com/.well-known/oauth-protected-resource"',
    );
  });

  it("returns null when the required scope is already granted", async () => {
    const res = await gateToolsCallScope(
      makeToolCallRequest("create_category"),
      makeAuth([SCOPE_FINANCE_READ, SCOPE_FINANCE_CATEGORIES_CREATE]),
    );
    expect(res).toBeNull();
  });
});

describe("insufficientScopeHttp", () => {
  it("omits scope parameter when input is empty or contains only unknown/unsafe values", async () => {
    const req = makeToolCallRequest("create_category");
    for (const raw of ["", 'bad"scope\r\n']) {
      const res = insufficientScopeHttp(req, raw);
      expect(res.status).toBe(403);
      expect(await res.json()).toEqual({ error: "insufficient_scope" });
      expect(res.headers.get("WWW-Authenticate")).toBe(
        'Bearer realm="fin-tank", error="insufficient_scope", resource_metadata="https://fin-tank.example.com/.well-known/oauth-protected-resource"',
      );
    }
  });

  it("preserves only known scopes when mixed with unknown/unsafe values", () => {
    const req = makeToolCallRequest("create_category");
    const res = insufficientScopeHttp(
      req,
      `${SCOPE_FINANCE_READ} bad"scope\r\n unknown:scope ${SCOPE_FINANCE_CATEGORIES_CREATE}`,
    );
    expect(res.status).toBe(403);
    expect(res.headers.get("WWW-Authenticate")).toBe(
      'Bearer realm="fin-tank", error="insufficient_scope", scope="finance:read finance:categories:create", resource_metadata="https://fin-tank.example.com/.well-known/oauth-protected-resource"',
    );
  });
});

function makeToolsListRequest(): Request {
  return new Request("https://fin-tank.example.com/api/mcp", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/list",
      params: {},
    }),
  });
}

async function listToolsForScopes(scopes: string[]): Promise<string[]> {
  const res = await handleMcpRequest(
    makeToolsListRequest(),
    {} as D1Database,
    makeAuth(scopes),
  );
  expect(res.status).toBe(200);
  const body = (await res.json()) as {
    result?: { tools?: { name: string }[] };
  };
  return (body.result?.tools ?? []).map((t) => t.name).sort();
}

describe("handleMcpRequest tools/list scope filtering", () => {
  it("returns no tools for empty scopes", async () => {
    expect(await listToolsForScopes([])).toEqual([]);
  });

  it("returns only the 16 personal read tools for finance:read", async () => {
    const tools = await listToolsForScopes([SCOPE_FINANCE_READ]);
    expect(tools).toHaveLength(16);
    expect(tools).toContain("get_personal_snapshot");
    expect(tools).not.toContain("list_shared_ledgers");
    expect(tools).not.toContain("create_personal_transaction");
  });

  it("returns only the 5 shared-ledger read tools for finance:ledgers:read", async () => {
    const tools = await listToolsForScopes([SCOPE_FINANCE_LEDGERS_READ]);
    expect(tools).toEqual([...LEDGER_READ].sort());
  });

  it("returns combined authorized tools for multiple scopes", async () => {
    const tools = await listToolsForScopes([
      SCOPE_FINANCE_READ,
      SCOPE_FINANCE_TX_CREATE,
    ]);
    expect(tools).toHaveLength(18);
    expect(tools).toContain("create_personal_transaction");
    expect(tools).toContain("update_personal_transaction");
    expect(tools).not.toContain("create_category");
    expect(tools).not.toContain("list_shared_ledgers");
  });
});
