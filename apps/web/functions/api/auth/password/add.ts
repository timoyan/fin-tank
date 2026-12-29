import { jsonError, jsonOk } from "#fn/auth";
import {
  type AuthEnv,
  destroyOtherSessions,
  extractDeviceSummary,
  hashPassword,
  recordAuthAuditEvent,
  requireStepUp,
  sessionTokenFromCookie,
} from "#fn/authn";
import { requireSessionCapability } from "#fn/authz";
import { AuthAddPasswordBodySchema } from "#fn/schemas/auth";
import { safeParseSchema } from "#fn/schemas/parse";

/**
 * POST /api/auth/password/add
 * Allows a verified passwordless account to add a password credential.
 * Requires fresh step-up verification; revokes all other active sessions.
 */
export const onRequestPost: PagesFunction<AuthEnv> = async (context) => {
  const { env, request } = context;
  const principal = await requireSessionCapability(
    request,
    env,
    "account.session",
  );
  if (principal instanceof Response) return principal;

  const stepUpRes = requireStepUp(principal);
  if (stepUpRes) return stepUpRes;

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return jsonError("Invalid JSON", 400);
  }

  const parsed = safeParseSchema(
    AuthAddPasswordBodySchema,
    raw,
    "new_password is required",
  );
  if (!parsed.ok) return jsonError(parsed.message, 400);

  const newPassword = parsed.data.new_password;
  if (newPassword.length < 8) {
    return jsonError("Password must be at least 8 characters", 400);
  }

  const existing = await env.DB.prepare(
    "SELECT user_id FROM user_password_credentials WHERE user_id = ? LIMIT 1",
  )
    .bind(principal.userId)
    .first<{ user_id: string }>();

  if (existing) {
    return jsonError("Password is already set for this account", 409);
  }

  const now = Date.now();
  const passwordHash = await hashPassword(newPassword);

  try {
    await env.DB.prepare(
      `INSERT INTO user_password_credentials (user_id, password_hash, updated_at)
       VALUES (?, ?, ?)`,
    )
      .bind(principal.userId, passwordHash, now)
      .run();
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("UNIQUE") || msg.includes("PRIMARY KEY")) {
      return jsonError("Password is already set for this account", 409);
    }
    throw err;
  }

  const currentToken = sessionTokenFromCookie(request);
  if (currentToken) {
    await destroyOtherSessions(env.DB, principal.userId, currentToken);
  }

  await recordAuthAuditEvent(env.DB, {
    userId: principal.userId,
    eventType: "password_add",
    outcome: "success",
    deviceSummary: extractDeviceSummary(request),
  });

  return jsonOk({ ok: true });
};
