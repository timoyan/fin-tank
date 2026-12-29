import {
  destroyOtherSessions,
  isHttps,
  jsonError,
  newId,
  sessionTokenFromCookie,
} from "#fn/auth";
import {
  clearOidcStateCookieHeader,
  consumeOidcLoginState,
  createOidcPendingLink,
  exchangeOidcCallback,
  extractDeviceSummary,
  isStepUpFresh,
  issueSession,
  OidcClaimValidationError,
  type OidcEnv,
  oidcPendingCookieHeader,
  oidcStateTokenFromCookie,
  recordAuthAuditEvent,
  refreshSessionAuthenticatedAt,
  resolveOidcCallbackUrl,
  resolveOidcProvider,
  resolveOidcSignIn,
} from "#fn/authn";
import {
  AUTH_RATE_LIMIT_MESSAGE,
  authIpAttemptAllowed,
} from "#fn/authRateLimit";
import { requireSessionCapability } from "#fn/authz";

function redirectResponse(location: string, cookies: string[]): Response {
  const headers = new Headers();
  headers.set("Location", location);
  for (const cookie of cookies) {
    headers.append("Set-Cookie", cookie);
  }
  return new Response(null, { status: 302, headers });
}

export const onRequestGet: PagesFunction<OidcEnv> = async (context) => {
  const { env, request, params } = context;
  const secure = isHttps(request);
  const clearState = clearOidcStateCookieHeader(secure);
  const providerParam =
    typeof params.provider === "string" ? params.provider.trim() : "";

  const allowed = await authIpAttemptAllowed(env.DB, "oidc_callback", request);
  if (!allowed) {
    return jsonError(AUTH_RATE_LIMIT_MESSAGE, 429);
  }

  const resolved = resolveOidcProvider(env, providerParam);
  if (!resolved.ok) {
    return resolved.reason === "unknown_provider"
      ? jsonError("Unknown OIDC provider", 404)
      : jsonError("OIDC provider is not configured", 503);
  }

  const callbackUrl = new URL(request.url);
  const idpError = callbackUrl.searchParams.get("error");
  const stateParam = callbackUrl.searchParams.get("state") || "";
  const browserToken = oidcStateTokenFromCookie(request) || "";

  const loginState = await consumeOidcLoginState(env.DB, {
    state: stateParam,
    browserToken,
    provider: resolved.provider.id,
  });

  if (!loginState) {
    return redirectResponse("/login?oidc_error=invalid_state", [clearState]);
  }

  const isSettingsFlow =
    loginState.intent === "link" || loginState.intent === "step_up";
  const errorBase = isSettingsFlow
    ? "/settings?settingsTab=password&oidc_error="
    : "/login?oidc_error=";

  if (idpError) {
    return redirectResponse(`${errorBase}cancelled`, [clearState]);
  }

  const redirectUri = resolveOidcCallbackUrl(
    request,
    env,
    resolved.provider.id,
  );

  let identity: Awaited<ReturnType<typeof exchangeOidcCallback>>;
  try {
    identity = await exchangeOidcCallback({
      provider: resolved.provider,
      redirectUri,
      callbackUrl,
      expectedState: stateParam,
      expectedNonce: loginState.nonce,
      codeVerifier: loginState.code_verifier,
      ...(loginState.intent === "step_up"
        ? { requireFreshAuthSinceMs: loginState.created_at - 60_000 }
        : {}),
    });
  } catch (err) {
    if (
      err instanceof OidcClaimValidationError &&
      err.code === "email_unverified"
    ) {
      return redirectResponse(`${errorBase}email_unverified`, [clearState]);
    }
    return redirectResponse(`${errorBase}sign_in_failed`, [clearState]);
  }

  // Intent: sign_in
  if (loginState.intent === "sign_in") {
    const resolution = await resolveOidcSignIn(env, {
      provider: resolved.provider,
      identity,
      inviteToken: loginState.invite_token,
    });

    if (resolution.kind === "collision_pending") {
      const targetRedirect = loginState.redirect_to || "/";
      const redirectQs =
        targetRedirect && targetRedirect !== "/"
          ? `&redirect=${encodeURIComponent(targetRedirect)}`
          : "";
      return redirectResponse(`/login?oidc=link_required${redirectQs}`, [
        clearState,
        oidcPendingCookieHeader(resolution.cookieToken, secure),
      ]);
    }

    if (resolution.kind === "error") {
      const code =
        resolution.code === "registration_restricted"
          ? "registration_restricted"
          : "sign_in_failed";
      return redirectResponse(`/login?oidc_error=${code}`, [clearState]);
    }

    const deviceSummary = extractDeviceSummary(request);
    const session = await issueSession(env.DB, resolution.userId, request);
    if (!session.ok) {
      await recordAuthAuditEvent(env.DB, {
        userId: resolution.userId,
        eventType: "sign_in_oidc",
        outcome: "failure",
        deviceSummary,
        metadata: {
          provider: resolved.provider.id,
          reason: "account_ineligible",
        },
      });
      return redirectResponse("/login?oidc_error=sign_in_failed", [clearState]);
    }

    await recordAuthAuditEvent(env.DB, {
      userId: session.user.id,
      eventType: resolution.takenOver ? "oidc_takeover" : "sign_in_oidc",
      outcome: "success",
      deviceSummary,
      metadata: { provider: resolved.provider.id },
    });

    return redirectResponse(loginState.redirect_to || "/", [
      clearState,
      session.setCookie,
    ]);
  }

  // Intent: link or step_up requires matching active session
  const principal = await requireSessionCapability(
    request,
    env,
    "account.session",
  );
  if (
    principal instanceof Response ||
    principal.userId !== loginState.user_id
  ) {
    return redirectResponse(
      "/settings?settingsTab=password&oidc_error=sign_in_failed",
      [clearState],
    );
  }

  // Intent: step_up
  if (loginState.intent === "step_up") {
    const bound = await env.DB.prepare(
      `SELECT 1 AS ok FROM user_federated_identities
       WHERE user_id = ? AND issuer = ? AND subject = ? LIMIT 1`,
    )
      .bind(principal.userId, identity.issuer, identity.subject)
      .first<{ ok: number }>();

    if (!bound?.ok) {
      await recordAuthAuditEvent(env.DB, {
        userId: principal.userId,
        eventType: "step_up_oidc",
        outcome: "failure",
        deviceSummary: extractDeviceSummary(request),
        metadata: {
          provider: resolved.provider.id,
          reason: "identity_mismatch",
        },
      });
      return redirectResponse(
        "/settings?settingsTab=password&oidc_error=step_up_failed",
        [clearState],
      );
    }

    await refreshSessionAuthenticatedAt(env.DB, principal.sessionId);
    await recordAuthAuditEvent(env.DB, {
      userId: principal.userId,
      eventType: "step_up_oidc",
      outcome: "success",
      deviceSummary: extractDeviceSummary(request),
      metadata: { provider: resolved.provider.id },
    });
    const baseRedirect =
      loginState.redirect_to || "/settings?settingsTab=password";
    const stepUpTarget = new URL(baseRedirect, "http://internal.local");
    stepUpTarget.searchParams.set("oidc_step_up", "ok");
    return redirectResponse(
      `${stepUpTarget.pathname}${stepUpTarget.search}${stepUpTarget.hash}`,
      [clearState],
    );
  }

  // Intent: link — re-check step-up freshness at callback time.
  if (!isStepUpFresh(principal.authenticatedAt)) {
    return redirectResponse(
      "/settings?settingsTab=password&oidc_error=step_up_required",
      [clearState],
    );
  }

  const existing = await env.DB.prepare(
    `SELECT user_id FROM user_federated_identities
     WHERE issuer = ? AND subject = ? LIMIT 1`,
  )
    .bind(identity.issuer, identity.subject)
    .first<{ user_id: string }>();

  if (existing) {
    if (existing.user_id === principal.userId) {
      return redirectResponse(
        "/settings?settingsTab=password&oidc_status=already_linked",
        [clearState],
      );
    }
    return redirectResponse(
      "/settings?settingsTab=password&oidc_error=already_bound_other",
      [clearState],
    );
  }

  const accountEmail = principal.email.trim().toLowerCase();
  if (identity.email !== accountEmail) {
    const pending = await createOidcPendingLink(env.DB, {
      kind: "email_mismatch",
      targetUserId: principal.userId,
      provider: resolved.provider.id,
      issuer: identity.issuer,
      subject: identity.subject,
      emailSnapshot: identity.email,
    });
    return redirectResponse(
      "/settings?settingsTab=password&oidc_pending=confirm",
      [clearState, oidcPendingCookieHeader(pending.cookieToken, secure)],
    );
  }

  const insertRes = await env.DB.prepare(
    `INSERT INTO user_federated_identities (id, user_id, issuer, subject, email_snapshot, created_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(issuer, subject) DO NOTHING`,
  )
    .bind(
      newId("fid"),
      principal.userId,
      identity.issuer,
      identity.subject,
      identity.email,
      Date.now(),
    )
    .run();

  if ((insertRes.meta?.changes ?? 0) === 0) {
    const raced = await env.DB.prepare(
      `SELECT user_id FROM user_federated_identities
       WHERE issuer = ? AND subject = ? LIMIT 1`,
    )
      .bind(identity.issuer, identity.subject)
      .first<{ user_id: string }>();
    if (raced?.user_id === principal.userId) {
      return redirectResponse(
        "/settings?settingsTab=password&oidc_status=already_linked",
        [clearState],
      );
    }
    return redirectResponse(
      "/settings?settingsTab=password&oidc_error=already_bound_other",
      [clearState],
    );
  }

  const currentToken = sessionTokenFromCookie(request);
  if (currentToken) {
    await destroyOtherSessions(env.DB, principal.userId, currentToken);
  }

  await recordAuthAuditEvent(env.DB, {
    userId: principal.userId,
    eventType: "oidc_link",
    outcome: "success",
    deviceSummary: extractDeviceSummary(request),
    metadata: { provider: resolved.provider.id },
  });

  return redirectResponse("/settings?settingsTab=password&oidc_status=linked", [
    clearState,
  ]);
};
