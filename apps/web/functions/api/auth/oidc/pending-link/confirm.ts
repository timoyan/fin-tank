import {
  destroyOtherSessions,
  isHttps,
  jsonError,
  newId,
  sessionTokenFromCookie,
} from "#fn/auth";
import {
  clearOidcPendingCookieHeader,
  consumeOidcPendingLink,
  extractDeviceSummary,
  isStepUpFresh,
  type OidcEnv,
  oidcPendingTokenFromCookie,
  recordAuthAuditEvent,
} from "#fn/authn";
import { requireSessionCapability } from "#fn/authz";

export const onRequestPost: PagesFunction<OidcEnv> = async (context) => {
  const { env, request } = context;
  const principal = await requireSessionCapability(
    request,
    env,
    "account.session",
  );
  if (principal instanceof Response) return principal;

  // Re-check step-up freshness before finalizing an email-mismatch link.
  if (!isStepUpFresh(principal.authenticatedAt)) {
    return Response.json({ error: "step_up_required" }, { status: 403 });
  }

  const clearCookie = clearOidcPendingCookieHeader(isHttps(request));
  const cookieToken = oidcPendingTokenFromCookie(request);
  if (!cookieToken) {
    return jsonError("No pending link found", 404);
  }

  const consumed = await consumeOidcPendingLink(env.DB, cookieToken, {
    kind: "email_mismatch",
    targetUserId: principal.userId,
  });
  if (!consumed) {
    return new Response(JSON.stringify({ error: "No pending link found" }), {
      status: 404,
      headers: {
        "Content-Type": "application/json",
        "Set-Cookie": clearCookie,
      },
    });
  }

  const existing = await env.DB.prepare(
    `SELECT user_id FROM user_federated_identities
     WHERE issuer = ? AND subject = ? LIMIT 1`,
  )
    .bind(consumed.issuer, consumed.subject)
    .first<{ user_id: string }>();

  if (existing && existing.user_id !== principal.userId) {
    return new Response(
      JSON.stringify({
        error: "This provider account is already linked to another user",
      }),
      {
        status: 409,
        headers: {
          "Content-Type": "application/json",
          "Set-Cookie": clearCookie,
        },
      },
    );
  }

  let inserted = false;
  if (!existing) {
    const insertRes = await env.DB.prepare(
      `INSERT INTO user_federated_identities (id, user_id, issuer, subject, email_snapshot, created_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(issuer, subject) DO NOTHING`,
    )
      .bind(
        newId("fid"),
        principal.userId,
        consumed.issuer,
        consumed.subject,
        consumed.email_snapshot,
        Date.now(),
      )
      .run();

    inserted = (insertRes.meta?.changes ?? 0) > 0;
    if (!inserted) {
      const raced = await env.DB.prepare(
        `SELECT user_id FROM user_federated_identities
         WHERE issuer = ? AND subject = ? LIMIT 1`,
      )
        .bind(consumed.issuer, consumed.subject)
        .first<{ user_id: string }>();
      if (raced?.user_id !== principal.userId) {
        return new Response(
          JSON.stringify({
            error: "This provider account is already linked to another user",
          }),
          {
            status: 409,
            headers: {
              "Content-Type": "application/json",
              "Set-Cookie": clearCookie,
            },
          },
        );
      }
    }
  }

  if (inserted) {
    const currentToken = sessionTokenFromCookie(request);
    if (currentToken) {
      await destroyOtherSessions(env.DB, principal.userId, currentToken);
    }
    await recordAuthAuditEvent(env.DB, {
      userId: principal.userId,
      eventType: "oidc_link",
      outcome: "success",
      deviceSummary: extractDeviceSummary(request),
      metadata: { provider: consumed.provider },
    });
  }

  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Set-Cookie": clearCookie,
    },
  });
};
