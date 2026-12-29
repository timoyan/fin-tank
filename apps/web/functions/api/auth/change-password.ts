import { jsonError, jsonOk } from "#fn/auth";
import {
  destroyOtherSessions,
  extractDeviceSummary,
  hashPassword,
  recordAuthAuditEvent,
  sessionTokenFromCookie,
  verifyPassword,
} from "#fn/authn";
import { requireSessionCapability } from "#fn/authz";
import { AuthChangePasswordBodySchema } from "#fn/schemas/auth";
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

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return jsonError("Invalid JSON", 400);
  }

  const parsed = safeParseSchema(
    AuthChangePasswordBodySchema,
    raw,
    "Invalid body",
  );
  if (!parsed.ok) {
    return jsonError(parsed.message, 400);
  }

  const currentPassword = parsed.data.current_password || "";
  const newPassword = parsed.data.new_password || "";
  if (newPassword.length < 8) {
    return jsonError("Password must be at least 8 characters", 400);
  }

  const row = await env.DB.prepare(
    "SELECT password_hash FROM user_password_credentials WHERE user_id = ? LIMIT 1",
  )
    .bind(principal.userId)
    .first<{ password_hash: string }>();
  if (!row) {
    return jsonError("Password login is not enabled for this account", 400);
  }
  if (!(await verifyPassword(currentPassword, row.password_hash))) {
    return jsonError("Current password is incorrect", 401);
  }
  if (await verifyPassword(newPassword, row.password_hash)) {
    return jsonError("New password must differ from the current password", 400);
  }

  const keepToken = sessionTokenFromCookie(request);
  const passwordHash = await hashPassword(newPassword);
  await env.DB.prepare(
    `UPDATE user_password_credentials
     SET password_hash = ?, updated_at = ?
     WHERE user_id = ?`,
  )
    .bind(passwordHash, Date.now(), principal.userId)
    .run();
  if (keepToken) {
    await destroyOtherSessions(env.DB, principal.userId, keepToken);
  }
  await recordAuthAuditEvent(env.DB, {
    userId: principal.userId,
    eventType: "password_change",
    outcome: "success",
    deviceSummary: extractDeviceSummary(request),
  });
  return jsonOk({ ok: true });
};
