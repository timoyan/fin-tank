import { jsonError, jsonOk } from "#fn/auth";
import {
  issueSession,
  isUnverifiedAccountExpired,
  purgeExpiredUnverifiedUserById,
} from "#fn/authn";
import {
  lookupVerificationToken,
  markVerificationTokenUsedAndVerify,
} from "#fn/emailVerification";
import { AuthVerifyEmailBodySchema } from "#fn/schemas/auth";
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
    AuthVerifyEmailBodySchema,
    raw,
    "Invalid body",
  );
  if (!parsed.ok) {
    return jsonError(parsed.message, 400, "invalid_body");
  }
  const { token } = parsed.data;

  const valid = await lookupVerificationToken(env.DB, token);
  if (!valid.ok) {
    return Response.json(
      {
        error: "invalid_or_expired_token",
        code: "verify_token_invalid",
        message: "Verification link is invalid or expired.",
      },
      { status: 400 },
    );
  }

  const user = await env.DB.prepare(
    "SELECT id, email, nickname, status, email_verified, created_at FROM users WHERE id = ? LIMIT 1",
  )
    .bind(valid.userId)
    .first<{
      id: string;
      email: string;
      nickname: string | null;
      status: string;
      email_verified: number;
      created_at: number;
    }>();

  if (!user) {
    return jsonError("User not found", 404, "not_found");
  }
  if (user.status !== "active") {
    return jsonError("Account is disabled", 403, "forbidden");
  }
  if (isUnverifiedAccountExpired(user)) {
    await purgeExpiredUnverifiedUserById(env.DB, user.id);
    return Response.json(
      {
        error: "invalid_or_expired_token",
        code: "verify_token_invalid",
        message: "Verification link is invalid or expired.",
      },
      { status: 400 },
    );
  }

  const verified = await markVerificationTokenUsedAndVerify(
    env.DB,
    valid.tokenHash,
    valid.userId,
  );
  if (!verified) {
    return Response.json(
      {
        error: "invalid_or_expired_token",
        code: "verify_token_invalid",
        message: "Verification link is invalid or expired.",
      },
      { status: 400 },
    );
  }

  const session = await issueSession(env.DB, user.id, request);
  if (!session.ok) {
    return jsonError("Account is disabled", 403, "forbidden");
  }
  return jsonOk(
    { success: true, user: session.user },
    { "Set-Cookie": session.setCookie },
  );
};
