import { isHttps, jsonError } from "#fn/auth";
import {
  buildOidcAuthorizationUrl,
  createOidcLoginState,
  generateOidcOpaqueToken,
  isStepUpFresh,
  type OidcEnv,
  type OidcFlowIntent,
  oidcStateCookieHeader,
  resolveOidcCallbackUrl,
  resolveOidcProvider,
  sanitizeOidcRedirect,
} from "#fn/authn";
import {
  AUTH_RATE_LIMIT_MESSAGE,
  authIpAttemptAllowed,
} from "#fn/authRateLimit";
import { requireSessionCapability } from "#fn/authz";

export const onRequestGet: PagesFunction<OidcEnv> = async (context) => {
  const { env, request, params } = context;
  const providerParam =
    typeof params.provider === "string" ? params.provider.trim() : "";

  const allowed = await authIpAttemptAllowed(env.DB, "oidc_start", request);
  if (!allowed) {
    return jsonError(AUTH_RATE_LIMIT_MESSAGE, 429);
  }

  const resolved = resolveOidcProvider(env, providerParam);
  if (!resolved.ok) {
    return resolved.reason === "unknown_provider"
      ? jsonError("Unknown OIDC provider", 404)
      : jsonError("OIDC provider is not configured", 503);
  }

  const url = new URL(request.url);
  const rawIntent = (url.searchParams.get("intent") || "sign_in").trim();
  if (
    rawIntent !== "sign_in" &&
    rawIntent !== "link" &&
    rawIntent !== "step_up"
  ) {
    return jsonError("Invalid intent", 400);
  }
  const intent: OidcFlowIntent = rawIntent;

  let userId: string | null = null;
  if (intent === "link" || intent === "step_up") {
    const principal = await requireSessionCapability(
      request,
      env,
      "account.session",
    );
    if (principal instanceof Response) return principal;
    userId = principal.userId;

    if (intent === "link" && !isStepUpFresh(principal.authenticatedAt)) {
      return Response.json({ error: "step_up_required" }, { status: 403 });
    }

    if (intent === "step_up") {
      const linked = await env.DB.prepare(
        `SELECT 1 AS ok FROM user_federated_identities
         WHERE user_id = ? AND issuer = ? LIMIT 1`,
      )
        .bind(principal.userId, resolved.provider.issuer)
        .first<{ ok: number }>();
      if (!linked?.ok) {
        return jsonError("Provider is not linked to this account", 400);
      }
    }
  }

  const defaultRedirect =
    intent === "sign_in" ? "/" : "/settings?settingsTab=password";
  const redirectTo = sanitizeOidcRedirect(
    url.searchParams.get("redirect"),
    defaultRedirect,
  );
  const inviteToken =
    intent === "sign_in"
      ? url.searchParams.get("invite_token")?.trim() || null
      : null;

  const state = generateOidcOpaqueToken();
  const browserToken = generateOidcOpaqueToken();
  const redirectUri = resolveOidcCallbackUrl(
    request,
    env,
    resolved.provider.id,
  );

  let authReq: Awaited<ReturnType<typeof buildOidcAuthorizationUrl>>;
  try {
    authReq = await buildOidcAuthorizationUrl({
      provider: resolved.provider,
      redirectUri,
      state,
      promptLogin: intent === "step_up",
    });
  } catch {
    return jsonError("Failed to start OpenID Connect flow", 502);
  }

  await createOidcLoginState(env.DB, {
    state,
    browserToken,
    provider: resolved.provider.id,
    intent,
    userId,
    nonce: authReq.nonce,
    codeVerifier: authReq.codeVerifier,
    inviteToken,
    redirectTo,
  });

  const headers = new Headers();
  headers.set("Location", authReq.authorizationUrl);
  headers.append(
    "Set-Cookie",
    oidcStateCookieHeader(browserToken, isHttps(request)),
  );

  return new Response(null, { status: 302, headers });
};
