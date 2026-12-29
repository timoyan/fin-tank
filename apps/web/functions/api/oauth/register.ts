import { hashToken, jsonError, jsonOk } from "#fn/auth";
import {
  checkRateLimit,
  clientIp,
  DCR_IP_RATE_MAX,
  DCR_RATE_WINDOW_MS,
  rateLimitExceededResponse,
} from "#fn/authRateLimit";
import { insertClient, parseRedirectUris } from "#fn/oauth/store";

interface Env {
  DB: D1Database;
}

type DcrBody = {
  client_name?: string;
  redirect_uris?: unknown;
  token_endpoint_auth_method?: string;
  grant_types?: unknown;
  response_types?: unknown;
};

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const { request, env } = context;

  const ipHash = await hashToken(`dcr\nip\n${clientIp(request)}`);
  const rate = await checkRateLimit(env.DB, {
    key: `dcr:ip:${ipHash}`,
    max: DCR_IP_RATE_MAX,
    windowMs: DCR_RATE_WINDOW_MS,
  });
  if (!rate.allowed) {
    return rateLimitExceededResponse(rate.retryAfterSec);
  }

  let body: DcrBody;
  try {
    body = (await request.json()) as DcrBody;
  } catch {
    return jsonError("Invalid JSON body", 400);
  }

  const redirectUris = Array.isArray(body.redirect_uris)
    ? body.redirect_uris.filter((u): u is string => typeof u === "string")
    : [];
  if (redirectUris.length === 0) {
    return jsonError("redirect_uris required", 400);
  }
  for (const uri of redirectUris) {
    try {
      const u = new URL(uri);
      if (u.protocol !== "http:" && u.protocol !== "https:") {
        return jsonError("redirect_uris must be http(s)", 400);
      }
    } catch {
      return jsonError("invalid redirect_uri", 400);
    }
  }

  const name =
    typeof body.client_name === "string" && body.client_name.trim()
      ? body.client_name.trim().slice(0, 128)
      : "MCP Client";

  const client = await insertClient(env.DB, {
    name,
    redirect_uris: redirectUris,
  });

  return jsonOk({
    client_id: client.client_id,
    client_id_issued_at: Math.floor(client.created_at / 1000),
    client_name: client.name,
    redirect_uris: parseRedirectUris(client.redirect_uris),
    token_endpoint_auth_method: "none",
    grant_types: ["authorization_code", "refresh_token"],
    response_types: ["code"],
  });
};
