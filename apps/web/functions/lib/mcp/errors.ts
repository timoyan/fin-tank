import { formatScopes, parseScopes } from "#fn/oauth/scopes";
import type { McpToolErrorCode, McpToolFailure } from "./types";

/** Tool-layer error; never include other users' data in message. */
export function toolError(
  code: McpToolErrorCode,
  message: string,
): McpToolFailure {
  return { ok: false, code, message };
}

export function insufficientScopeHttp(
  request: Request,
  scope: string,
): Response {
  const origin = new URL(request.url).origin;
  const prm = `${origin}/.well-known/oauth-protected-resource`;
  const safeScope = formatScopes(parseScopes(scope));
  return new Response(JSON.stringify({ error: "insufficient_scope" }), {
    status: 403,
    headers: {
      "Content-Type": "application/json",
      "WWW-Authenticate": `Bearer realm="fin-tank", error="insufficient_scope"${safeScope ? `, scope="${safeScope}"` : ""}, resource_metadata="${prm}"`,
    },
  });
}

export function unauthorizedBearer(
  request: Request,
  message = "Unauthorized",
): Response {
  const origin = new URL(request.url).origin;
  const prm = `${origin}/.well-known/oauth-protected-resource`;
  return new Response(JSON.stringify({ error: message }), {
    status: 401,
    headers: {
      "Content-Type": "application/json",
      "WWW-Authenticate": `Bearer realm="fin-tank", resource_metadata="${prm}"`,
    },
  });
}

export function mcpTextResult(data: unknown, isError = false) {
  return {
    content: [
      {
        type: "text" as const,
        text: typeof data === "string" ? data : JSON.stringify(data, null, 2),
      },
    ],
    isError,
  };
}
