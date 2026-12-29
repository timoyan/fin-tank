import { jsonError, normalizeEmail } from "#fn/auth";
import {
  completeCollisionPendingLinkIfPresent,
  extractDeviceSummary,
  recordAuthAuditEvent,
  signInWithPassword,
} from "#fn/authn";
import { AUTH_RATE_LIMIT_MESSAGE, authAttemptAllowed } from "#fn/authRateLimit";
import { AuthLoginBodySchema } from "#fn/schemas/auth";
import { safeParseSchema } from "#fn/schemas/parse";

interface Env {
  DB: D1Database;
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const { env, request } = context;
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return jsonError("Invalid JSON", 400, "invalid_json");
  }

  const parsed = safeParseSchema(AuthLoginBodySchema, raw, "Invalid body");
  if (!parsed.ok) {
    return jsonError(parsed.message, 400, "invalid_body");
  }
  const body = parsed.data;

  const email = normalizeEmail(body.email || "");
  const password = body.password || "";
  if (!email || !password) {
    return jsonError("Email and password required", 400, "invalid_body");
  }

  const allowed = await authAttemptAllowed(env.DB, "login", request, email);
  if (!allowed) {
    return jsonError(AUTH_RATE_LIMIT_MESSAGE, 429, "rate_limited");
  }

  const deviceSummary = extractDeviceSummary(request);
  const result = await signInWithPassword(env.DB, email, password, request);
  if (!result.ok) {
    const knownUser = await env.DB.prepare(
      "SELECT id FROM users WHERE lower(email) = ? LIMIT 1",
    )
      .bind(email)
      .first<{ id: string }>();
    await recordAuthAuditEvent(env.DB, {
      userId: knownUser?.id ?? null,
      eventType: "sign_in_password",
      outcome: "failure",
      deviceSummary,
      metadata: { reason: "invalid_credentials" },
    });
    return jsonError("Invalid email or password", 401, "invalid_credentials");
  }

  await recordAuthAuditEvent(env.DB, {
    userId: result.user.id,
    eventType: "sign_in_password",
    outcome: "success",
    deviceSummary,
  });

  const pending = await completeCollisionPendingLinkIfPresent(
    env.DB,
    request,
    result.user.id,
    result.token,
  );
  if (pending.oidcLinked) {
    await recordAuthAuditEvent(env.DB, {
      userId: result.user.id,
      eventType: "oidc_collision_link",
      outcome: "success",
      deviceSummary,
    });
  }
  const headers = new Headers({ "Content-Type": "application/json" });
  headers.append("Set-Cookie", result.setCookie);
  if (pending.clearPendingCookie) {
    headers.append("Set-Cookie", pending.clearPendingCookie);
  }

  return new Response(
    JSON.stringify({ user: result.user, oidcLinked: pending.oidcLinked }),
    { status: 200, headers },
  );
};
