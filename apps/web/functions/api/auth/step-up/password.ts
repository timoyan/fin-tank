import { jsonError, jsonOk } from "#fn/auth";
import {
  extractDeviceSummary,
  recordAuthAuditEvent,
  refreshSessionAuthenticatedAt,
  verifyPassword,
} from "#fn/authn";
import { AUTH_RATE_LIMIT_MESSAGE, authAttemptAllowed } from "#fn/authRateLimit";
import { requireSessionCapability } from "#fn/authz";
import { AuthStepUpPasswordBodySchema } from "#fn/schemas/auth";
import { safeParseSchema } from "#fn/schemas/parse";

interface Env {
  DB: D1Database;
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const { env, request } = context;
  const principal = await requireSessionCapability(
    request,
    env,
    "account.session",
  );
  if (principal instanceof Response) return principal;

  // Rate limit by both userId and IP so rotating IPs cannot brute-force a stolen session.
  const allowed = await authAttemptAllowed(
    env.DB,
    "step_up",
    request,
    principal.userId,
  );
  if (!allowed) {
    return jsonError(AUTH_RATE_LIMIT_MESSAGE, 429);
  }

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return jsonError("Invalid JSON", 400);
  }

  const parsed = safeParseSchema(
    AuthStepUpPasswordBodySchema,
    raw,
    "Invalid body",
  );
  if (!parsed.ok) {
    return jsonError(parsed.message, 400);
  }

  const row = await env.DB.prepare(
    `SELECT password_hash FROM user_password_credentials
     WHERE user_id = ? LIMIT 1`,
  )
    .bind(principal.userId)
    .first<{ password_hash: string }>();

  if (!row) {
    return jsonError("Password verification is not available", 400);
  }

  const deviceSummary = extractDeviceSummary(request);
  const ok = await verifyPassword(parsed.data.password, row.password_hash);
  if (!ok) {
    await recordAuthAuditEvent(env.DB, {
      userId: principal.userId,
      eventType: "step_up_password",
      outcome: "failure",
      deviceSummary,
      metadata: { reason: "invalid_password" },
    });
    return jsonError("Invalid password", 401);
  }

  const stepUpExpiresAt = await refreshSessionAuthenticatedAt(
    env.DB,
    principal.sessionId,
  );
  await recordAuthAuditEvent(env.DB, {
    userId: principal.userId,
    eventType: "step_up_password",
    outcome: "success",
    deviceSummary,
  });
  return jsonOk({ ok: true, stepUpExpiresAt });
};
