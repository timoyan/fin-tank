import { hashToken } from "#fn/auth";
import {
  checkRateLimit,
  MCP_GRANT_RATE_MAX,
  MCP_RATE_WINDOW_MS,
  MCP_USER_RATE_MAX,
  rateLimitExceededResponse,
} from "#fn/authRateLimit";
import { unauthorizedBearer } from "#fn/mcp/errors";
import { isMcpAuthContext, requireBearer } from "#fn/oauth/bearer";
import type { UserPresenceBinding } from "#fn/userPresence";

interface Env {
  DB: D1Database;
  USER_PRESENCE?: UserPresenceBinding;
}

/**
 * MCP Streamable HTTP entry. Tools are registered in later phases.
 * Unauthenticated requests always 401 with WWW-Authenticate → PRM.
 */
export const onRequest: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
        "Access-Control-Allow-Headers":
          "Authorization, Content-Type, Accept, Mcp-Session-Id",
      },
    });
  }

  const auth = await requireBearer(request, env.DB);
  if (!isMcpAuthContext(auth)) return auth;

  const now = Date.now();
  const [grantHash, userHash] = await Promise.all([
    hashToken(`mcp\ngrant\n${auth.grantId}`),
    hashToken(`mcp\nuser\n${auth.userId}`),
  ]);
  const [grantRate, userRate] = await Promise.all([
    checkRateLimit(env.DB, {
      key: `mcp:grant:${grantHash}`,
      max: MCP_GRANT_RATE_MAX,
      windowMs: MCP_RATE_WINDOW_MS,
      now,
    }),
    checkRateLimit(env.DB, {
      key: `mcp:user:${userHash}`,
      max: MCP_USER_RATE_MAX,
      windowMs: MCP_RATE_WINDOW_MS,
      now,
    }),
  ]);
  if (!grantRate.allowed || !userRate.allowed) {
    const retryAfter = Math.max(
      grantRate.allowed ? 0 : grantRate.retryAfterSec,
      userRate.allowed ? 0 : userRate.retryAfterSec,
    );
    return rateLimitExceededResponse(retryAfter);
  }

  const { handleMcpRequest } = await import("#fn/mcp/server");
  return handleMcpRequest(request, env.DB, auth, {
    DB: env.DB,
    USER_PRESENCE: env.USER_PRESENCE,
  });
};

/** Explicit GET/POST/DELETE aliases for Pages routing */
export const onRequestGet = onRequest;
export const onRequestPost = onRequest;
export const onRequestDelete = onRequest;

/** Keep unauthorized helper re-export for tests */
export { unauthorizedBearer };
