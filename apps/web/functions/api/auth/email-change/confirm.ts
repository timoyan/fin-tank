import { jsonError, jsonOk, normalizeEmail } from "#fn/auth";
import {
  type AuthEnv,
  extractDeviceSummary,
  extractEmailDomain,
  hashToken,
  purgeExpiredUnverifiedUserByEmail,
  recordAuthAuditEvent,
  sessionTokenFromCookie,
} from "#fn/authn";
import { AuthEmailChangeConfirmBodySchema } from "#fn/schemas/auth";
import { safeParseSchema } from "#fn/schemas/parse";

/**
 * POST /api/auth/email-change/confirm
 * Atomically confirms a pending email change token, updates `users.email`,
 * and revokes other sessions (or all sessions if confirmed from another browser).
 */
export const onRequestPost: PagesFunction<AuthEnv> = async (context) => {
  const { env, request } = context;

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return jsonError("Invalid JSON", 400, "invalid_json");
  }

  const parsed = safeParseSchema(
    AuthEmailChangeConfirmBodySchema,
    raw,
    "token is required",
  );
  if (!parsed.ok) return jsonError(parsed.message, 400, "invalid_body");

  const token = parsed.data.token.trim();
  const tokenHash = await hashToken(token);
  const now = Date.now();

  const row = await env.DB.prepare(
    `SELECT t.id, t.user_id, t.new_email, t.expires_at, t.used_at,
            u.status, u.email_verified
     FROM email_change_tokens t
     JOIN users u ON u.id = t.user_id
     WHERE t.token_hash = ?
     LIMIT 1`,
  )
    .bind(tokenHash)
    .first<{
      id: string;
      user_id: string;
      new_email: string;
      expires_at: number;
      used_at: number | null;
      status: string;
      email_verified: number;
    }>();

  if (
    !row ||
    row.used_at != null ||
    row.expires_at <= now ||
    row.status !== "active" ||
    row.email_verified !== 1
  ) {
    return jsonError(
      "Email change token is invalid or expired",
      400,
      "email_change_token_invalid",
    );
  }

  const newEmail = normalizeEmail(row.new_email);
  await purgeExpiredUnverifiedUserByEmail(env.DB, newEmail);

  const collision = await env.DB.prepare(
    "SELECT id FROM users WHERE lower(email) = ? AND id != ? LIMIT 1",
  )
    .bind(newEmail, row.user_id)
    .first<{ id: string }>();

  if (collision) {
    return jsonError("Email is already in use", 409, "email_in_use");
  }

  const cookieToken = sessionTokenFromCookie(request);
  const keepTokenHash = cookieToken ? await hashToken(cookieToken) : null;

  try {
    const results = await env.DB.batch([
      env.DB.prepare(
        `UPDATE email_change_tokens
         SET used_at = ?
         WHERE id = ? AND used_at IS NULL AND expires_at > ?`,
      ).bind(now, row.id, now),
      env.DB.prepare(
        `UPDATE users
         SET email = ?, email_verified = 1
         WHERE id = ?
           AND status = 'active'
           AND email_verified = 1
           AND EXISTS (
             SELECT 1 FROM email_change_tokens
             WHERE id = ? AND used_at = ?
           )`,
      ).bind(newEmail, row.user_id, row.id, now),
    ]);

    if (
      (results[0]?.meta?.changes ?? 0) !== 1 ||
      (results[1]?.meta?.changes ?? 0) !== 1
    ) {
      return jsonError(
        "Email change token is invalid or expired",
        400,
        "email_change_token_invalid",
      );
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("UNIQUE")) {
      return jsonError("Email is already in use", 409, "email_in_use");
    }
    throw err;
  }

  // Revoke other (or all) sessions ONLY after token consume + user update succeeded.
  if (keepTokenHash) {
    await env.DB.prepare(
      "DELETE FROM sessions WHERE user_id = ? AND token_hash != ?",
    )
      .bind(row.user_id, keepTokenHash)
      .run();
  } else {
    await env.DB.prepare("DELETE FROM sessions WHERE user_id = ?")
      .bind(row.user_id)
      .run();
  }

  await recordAuthAuditEvent(env.DB, {
    userId: row.user_id,
    eventType: "email_change_confirm",
    outcome: "success",
    deviceSummary: extractDeviceSummary(request),
    metadata: { new_email_domain: extractEmailDomain(newEmail) },
  });

  return jsonOk({ ok: true, email: newEmail });
};
