import { jsonError, jsonOk } from "#fn/auth";
import { mcpResourceUrl } from "#fn/oauth/bearer";
import { verifyPkceS256 } from "#fn/oauth/pkce";
import {
  getClient,
  issueTokenPair,
  lookupAuthorizationCode,
  markAuthorizationCodeUsed,
  rotateRefreshToken,
} from "#fn/oauth/store";

interface Env {
  DB: D1Database;
}

async function readForm(request: Request): Promise<Record<string, string>> {
  const ct = request.headers.get("Content-Type") || "";
  if (ct.includes("application/json")) {
    const body = (await request.json()) as Record<string, unknown>;
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(body)) {
      if (typeof v === "string") out[k] = v;
    }
    return out;
  }
  const text = await request.text();
  const params = new URLSearchParams(text);
  const out: Record<string, string> = {};
  for (const [k, v] of params.entries()) out[k] = v;
  return out;
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const form = await readForm(request);
  const grantType = form.grant_type;

  if (grantType === "authorization_code") {
    const code = form.code;
    const redirectUri = form.redirect_uri;
    const clientId = form.client_id;
    const codeVerifier = form.code_verifier;
    const resource = form.resource || mcpResourceUrl(request);

    if (!code || !redirectUri || !clientId || !codeVerifier) {
      return jsonError("invalid_request", 400);
    }

    const client = await getClient(env.DB, clientId);
    if (!client?.is_active) {
      return jsonError("invalid_client", 401);
    }

    const pending = await lookupAuthorizationCode(env.DB, code);
    if (!pending) return jsonError("invalid_grant", 400);
    if (pending.client_id !== clientId) return jsonError("invalid_grant", 400);
    if (pending.redirect_uri !== redirectUri) {
      return jsonError("invalid_grant", 400);
    }
    if (pending.resource && resource && pending.resource !== resource) {
      return jsonError("invalid_target", 400);
    }

    const okPkce = await verifyPkceS256(codeVerifier, pending.code_challenge);
    if (!okPkce) return jsonError("invalid_grant", 400);

    const marked = await markAuthorizationCodeUsed(env.DB, code);
    if (!marked) return jsonError("invalid_grant", 400);

    const tokens = await issueTokenPair(env.DB, {
      userId: pending.user_id,
      clientId: pending.client_id,
      grantId: pending.grant_id,
      scopes: pending.scopes,
      resource: pending.resource || resource,
    });

    return jsonOk({
      access_token: tokens.access_token,
      token_type: "Bearer",
      expires_in: tokens.expires_in,
      refresh_token: tokens.refresh_token,
      scope: tokens.scope,
    });
  }

  if (grantType === "refresh_token") {
    const refresh = form.refresh_token;
    const clientId = form.client_id;
    const resource = form.resource || null;
    if (!refresh || !clientId) return jsonError("invalid_request", 400);
    const tokens = await rotateRefreshToken(
      env.DB,
      refresh,
      clientId,
      resource,
    );
    if (!tokens) return jsonError("invalid_grant", 400);
    return jsonOk({
      access_token: tokens.access_token,
      token_type: "Bearer",
      expires_in: tokens.expires_in,
      refresh_token: tokens.refresh_token,
      scope: tokens.scope,
    });
  }

  return jsonError("unsupported_grant_type", 400);
};
