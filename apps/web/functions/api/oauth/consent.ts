import { jsonError, jsonOk } from "#fn/auth";
import { requireSessionCapability } from "#fn/authz";
import { mcpResourceUrl } from "#fn/oauth/bearer";
import { validateResourceConstraintsForUser } from "#fn/oauth/constraints";
import { replaceGrantOnReconsent } from "#fn/oauth/grants";
import { parseScopes, SCOPE_FINANCE_READ } from "#fn/oauth/scopes";
import {
  getClient,
  insertAuthorizationCode,
  parseRedirectUris,
} from "#fn/oauth/store";
import { generateOpaqueToken } from "#fn/oauth/tokens";

interface Env {
  DB: D1Database;
}

type ConsentBody = {
  client_id?: string;
  redirect_uri?: string;
  scope?: string;
  state?: string;
  code_challenge?: string;
  code_challenge_method?: string;
  resource?: string;
  approve?: boolean;
  resource_constraints?: unknown;
};

/** Issue auth code after user consent (session required). */
export const onRequestPost: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const principal = await requireSessionCapability(
    request,
    env,
    "account.session",
  );
  if (principal instanceof Response) return principal;

  let body: ConsentBody;
  try {
    body = (await request.json()) as ConsentBody;
  } catch {
    return jsonError("Invalid JSON", 400);
  }

  const clientId = body.client_id?.trim();
  const redirectUri = body.redirect_uri?.trim();
  const codeChallenge = body.code_challenge?.trim();
  const method = body.code_challenge_method || "S256";
  const state = body.state ?? "";

  if (!clientId || !redirectUri || !codeChallenge) {
    return jsonError("client_id, redirect_uri, code_challenge required", 400);
  }
  if (method !== "S256") {
    return jsonError("code_challenge_method must be S256", 400);
  }

  const client = await getClient(env.DB, clientId);
  if (!client?.is_active) {
    return jsonError("Unknown client", 400);
  }
  const allowed = parseRedirectUris(client.redirect_uris);
  if (!allowed.includes(redirectUri)) {
    return jsonError("redirect_uri mismatch", 400);
  }

  if (body.approve === false) {
    const deny = new URL(redirectUri);
    deny.searchParams.set("error", "access_denied");
    if (state) deny.searchParams.set("state", state);
    return jsonOk({ redirect_to: deny.toString() });
  }

  const constraintsResult = await validateResourceConstraintsForUser(
    env.DB,
    principal.userId,
    body.resource_constraints,
  );
  if (!constraintsResult.ok) {
    return jsonError(constraintsResult.error, 400);
  }

  const requested = parseScopes(body.scope);
  // Default read-only if empty; parseScopes already drops unknowns
  const scopes = requested.length > 0 ? requested : [SCOPE_FINANCE_READ];

  const resource = body.resource?.trim() || mcpResourceUrl(request);
  const grant = await replaceGrantOnReconsent(env.DB, {
    userId: principal.userId,
    clientId,
    scopes,
    resourceConstraints: constraintsResult.value,
  });

  const mergedScopes = parseScopes(grant.scopes);

  const code = generateOpaqueToken();
  await insertAuthorizationCode(env.DB, {
    code,
    clientId,
    userId: principal.userId,
    grantId: grant.id,
    redirectUri,
    scopes: mergedScopes.join(" "),
    codeChallenge,
    resource,
  });

  const redirect = new URL(redirectUri);
  redirect.searchParams.set("code", code);
  if (state) redirect.searchParams.set("state", state);

  return jsonOk({
    redirect_to: redirect.toString(),
    grant_id: grant.id,
    scopes: mergedScopes,
    resource_constraints: constraintsResult.value,
  });
};
