import { jsonError, jsonOk, normalizeEmail } from "#fn/auth";
import {
  issueVerificationToken,
  sendVerificationEmail,
  verifyLinkForRequest,
} from "#fn/emailVerification";
import { resolveRequestLocale } from "#fn/locale";
import { AuthResendVerificationBodySchema } from "#fn/schemas/auth";
import { safeParseSchema } from "#fn/schemas/parse";

interface Env {
  DB: D1Database;
  MAIL_WORKER_URL?: string;
  MAIL_SEND_SECRET?: string;
  PUBLIC_APP_ORIGIN?: string;
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const { env, request } = context;
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return jsonError("Invalid JSON", 400);
  }

  const parsed = safeParseSchema(
    AuthResendVerificationBodySchema,
    raw,
    "Invalid body",
  );
  if (!parsed.ok) {
    return jsonError(parsed.message, 400);
  }

  const email = normalizeEmail(parsed.data.email);

  const user = await env.DB.prepare(
    "SELECT id, email_verified FROM users WHERE email = ? LIMIT 1",
  )
    .bind(email)
    .first<{ id: string; email_verified: number }>();

  // Always return 200 to prevent email enumeration, unless throttled (which we can just silently succeed or return a generic message).
  // But we want to give feedback if they try to resend when already verified.
  if (user) {
    if (user.email_verified === 1) {
      // User is already verified. We can just return success to not leak, or tell them they are verified.
      // Usually, it's safe to say "If the account exists and is unverified, an email has been sent."
      return jsonOk({
        message:
          "If the account exists and is unverified, an email has been sent.",
      });
    }

    const token = await issueVerificationToken(env.DB, user.id);
    if (token) {
      const link = verifyLinkForRequest(request, token, env.PUBLIC_APP_ORIGIN);
      await sendVerificationEmail(
        env,
        email,
        link,
        resolveRequestLocale(request),
      );
    }
  }

  return jsonOk({
    message: "If the account exists and is unverified, an email has been sent.",
  });
};
