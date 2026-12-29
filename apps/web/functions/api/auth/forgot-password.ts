import { jsonError, jsonOk, normalizeEmail } from "#fn/auth";
import { AUTH_RATE_LIMIT_MESSAGE, authAttemptAllowed } from "#fn/authRateLimit";
import { resolveRequestLocale } from "#fn/locale";
import {
  FORGOT_OK_MESSAGE,
  issuePasswordReset,
  type PasswordResetEnv,
  resetLinkForRequest,
  sendPasswordResetEmail,
} from "#fn/passwordReset";
import { AuthForgotPasswordBodySchema } from "#fn/schemas/auth";
import { safeParseSchema } from "#fn/schemas/parse";

export const onRequestPost: PagesFunction<PasswordResetEnv> = async (
  context,
) => {
  const { env, request } = context;
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return jsonError("Invalid JSON", 400);
  }

  const parsed = safeParseSchema(
    AuthForgotPasswordBodySchema,
    raw,
    "Invalid body",
  );
  if (!parsed.ok) {
    return jsonError(parsed.message, 400);
  }

  const email = normalizeEmail(parsed.data.email || "");
  const generic = jsonOk({ ok: true, message: FORGOT_OK_MESSAGE });
  if (!email?.includes("@")) {
    return generic;
  }

  const allowed = await authAttemptAllowed(env.DB, "forgot", request, email);
  if (!allowed) {
    return jsonError(AUTH_RATE_LIMIT_MESSAGE, 429);
  }

  const user = await env.DB.prepare(
    `SELECT u.id AS id
     FROM users u
     INNER JOIN user_password_credentials c ON c.user_id = u.id
     WHERE u.email = ? AND u.status = 'active' AND u.email_verified = 1
     LIMIT 1`,
  )
    .bind(email)
    .first<{ id: string }>();
  if (!user) return generic;

  const token = await issuePasswordReset(env.DB, user.id);
  if (!token) return generic;

  const link = resetLinkForRequest(request, token, env.PUBLIC_APP_ORIGIN);
  await sendPasswordResetEmail(env, email, link, resolveRequestLocale(request));
  return generic;
};
