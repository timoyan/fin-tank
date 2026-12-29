import { jsonError, jsonOk } from "#fn/auth";
import {
  destroyAllSessions,
  extractDeviceSummary,
  hashPassword,
  recordAuthAuditEvent,
  verifyPassword,
} from "#fn/authn";
import {
  lookupPasswordReset,
  markPasswordResetUsed,
  RESET_INVALID_MESSAGE,
} from "#fn/passwordReset";
import { AuthResetPasswordBodySchema } from "#fn/schemas/auth";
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

  const parsed = safeParseSchema(
    AuthResetPasswordBodySchema,
    raw,
    "Invalid body",
  );
  if (!parsed.ok) {
    return jsonError(parsed.message, 400, "invalid_body");
  }

  const password = parsed.data.password || "";
  if (password.length < 8) {
    return jsonError(
      "Password must be at least 8 characters",
      400,
      "password_too_short",
    );
  }

  const looked = await lookupPasswordReset(env.DB, parsed.data.token || "");
  if (!looked.ok) {
    return jsonError(RESET_INVALID_MESSAGE, 400, "reset_token_invalid");
  }

  const user = await env.DB.prepare(
    `SELECT c.password_hash AS password_hash
     FROM users u
     INNER JOIN user_password_credentials c ON c.user_id = u.id
     WHERE u.id = ? AND u.status = 'active' AND u.email_verified = 1
     LIMIT 1`,
  )
    .bind(looked.userId)
    .first<{ password_hash: string }>();
  if (!user) {
    return jsonError(RESET_INVALID_MESSAGE, 400, "reset_token_invalid");
  }
  if (await verifyPassword(password, user.password_hash)) {
    return jsonError(
      "New password must differ from the current password",
      400,
      "password_same_as_current",
    );
  }

  const passwordHash = await hashPassword(password);
  const marked = await markPasswordResetUsed(env.DB, looked.tokenHash);
  if (!marked) {
    return jsonError(RESET_INVALID_MESSAGE, 400, "reset_token_invalid");
  }

  await env.DB.prepare(
    `UPDATE user_password_credentials
     SET password_hash = ?, updated_at = ?
     WHERE user_id = ?`,
  )
    .bind(passwordHash, Date.now(), looked.userId)
    .run();
  await destroyAllSessions(env.DB, looked.userId);
  await recordAuthAuditEvent(env.DB, {
    userId: looked.userId,
    eventType: "password_reset",
    outcome: "success",
    deviceSummary: extractDeviceSummary(request),
  });
  return jsonOk({ ok: true });
};
