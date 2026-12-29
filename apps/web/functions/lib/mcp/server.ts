import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import {
  authorize,
  recordAuthzAuditEvent,
  requiredCapabilityForMcpTool,
  requiredScopeForMcpTool,
} from "#fn/authz";
import type { LedgerNotifyEnv } from "#fn/ledgerNotify";
import { insufficientScopeHttp } from "#fn/mcp/errors";
import { registerFinTankTools } from "#fn/mcp/tools";
import type { McpAuthContext } from "#fn/mcp/types";
import { formatScopes } from "#fn/oauth/scopes";

/** Scope required to invoke a registered tool; null = no extra check. */
export function requiredScopeForTool(toolName: string): string | null {
  return requiredScopeForMcpTool(toolName);
}

type JsonRpcCall = {
  method?: string;
  params?: { name?: string };
};

/**
 * If POST body is tools/call without required scope → HTTP 403 (contracts/oauth.md).
 */
export async function gateToolsCallScope(
  request: Request,
  auth: McpAuthContext,
  db?: D1Database,
): Promise<Response | null> {
  if (request.method !== "POST") return null;
  let body: JsonRpcCall;
  try {
    body = (await request.clone().json()) as JsonRpcCall;
  } catch {
    return null;
  }
  if (body?.method !== "tools/call") return null;
  const toolName =
    typeof body.params?.name === "string" ? body.params.name : "";
  if (!toolName) return null;
  const capability = requiredCapabilityForMcpTool(toolName);
  if (!capability) return null;
  const decision = authorize(auth, capability, { kind: "capability_only" });
  if (!decision.allow) {
    if (db) {
      await recordAuthzAuditEvent(db, {
        userId: auth.userId,
        principalKind: auth.kind,
        grantId: auth.grantId,
        capability,
        resourceType: "capability_only",
        resourceId: toolName,
        decision: "deny",
        reason: decision.reason,
      });
    }
    if (decision.reason === "missing_capability" && decision.requiredScope) {
      const stepUpScope = formatScopes([
        ...new Set([...auth.scopes, decision.requiredScope]),
      ]);
      return insufficientScopeHttp(request, stepUpScope);
    }
    return new Response(JSON.stringify({ error: "forbidden" }), {
      status: 403,
      headers: { "Content-Type": "application/json" },
    });
  }
  return null;
}

export async function handleMcpRequest(
  request: Request,
  db: D1Database,
  auth: McpAuthContext,
  notifyEnv: LedgerNotifyEnv = { DB: db },
): Promise<Response> {
  const denied = await gateToolsCallScope(request, auth, db);
  if (denied) return denied;

  const server = new McpServer({
    name: "fin-tank",
    version: "1.0.0",
  });
  registerFinTankTools(server, db, auth, notifyEnv);

  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  await server.connect(transport);
  return transport.handleRequest(request);
}
