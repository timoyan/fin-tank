import { unauthorizedBearer } from "#fn/mcp/errors";
import type { McpAuthContext } from "#fn/mcp/types";
import { parseResourceConstraints } from "#fn/oauth/constraints";
import { parseScopes } from "#fn/oauth/scopes";
import { findValidAccessToken } from "#fn/oauth/store";

export function mcpResourceUrl(request: Request): string {
  return `${new URL(request.url).origin}/api/mcp`;
}

export async function requireBearer(
  request: Request,
  db: D1Database,
): Promise<McpAuthContext | Response> {
  const header = request.headers.get("Authorization") || "";
  const m = /^Bearer\s+(.+)$/i.exec(header);
  if (!m?.[1]) return unauthorizedBearer(request);

  const row = await findValidAccessToken(db, m[1].trim());
  if (!row) return unauthorizedBearer(request);

  const expected = mcpResourceUrl(request);
  if (row.resource && row.resource !== expected) {
    return unauthorizedBearer(request, "Invalid token audience");
  }

  return {
    kind: "oauth_grant",
    userId: row.user_id,
    clientId: row.client_id,
    grantId: row.grant_id,
    scopes: parseScopes(row.scopes),
    resource: row.resource,
    resourceConstraints: parseResourceConstraints(row.resource_constraints),
  };
}

export function isMcpAuthContext(
  value: McpAuthContext | Response,
): value is McpAuthContext {
  return !(value instanceof Response);
}
