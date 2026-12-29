import {
  jsonError,
  jsonOk,
  newId,
  normalizeEmail,
  normalizeNickname,
} from "#fn/auth";
import {
  hashPassword,
  issueSession,
  purgeExpiredUnverifiedUserByEmail,
} from "#fn/authn";
import { AUTH_RATE_LIMIT_MESSAGE, authAttemptAllowed } from "#fn/authRateLimit";
import {
  issueVerificationToken,
  sendAccountExistsEmail,
  sendVerificationEmail,
  verifyLinkForRequest,
} from "#fn/emailVerification";
import { resolveRequestLocale } from "#fn/locale";
import {
  checkRegistrationInviteIsValid,
  consumeRegistrationInvite,
  countUsers,
  isBootstrapOpen,
  parseRegisterMode,
} from "#fn/registrationInvites";
import { AuthRegisterBodySchema } from "#fn/schemas/auth";
import { safeParseSchema } from "#fn/schemas/parse";

interface Env {
  DB: D1Database;
  REGISTER_MODE?: string;
  REGISTER_BOOTSTRAP_OPEN?: string;
  MAIL_WORKER_URL?: string;
  MAIL_SEND_SECRET?: string;
  PUBLIC_APP_ORIGIN?: string;
  IS_TEST?: string;
}

/** Bootstrap per-user default tank_types (ledger categories are per-ledger, seeded on create). */
async function bootstrapUserDefaults(db: D1Database, userId: string) {
  const now = Date.now();
  await db.batch([
    db
      .prepare(
        `INSERT OR IGNORE INTO tank_types
         (user_id, id, name, classification, can_payoff, can_use_for_investment, updated_at, is_deleted)
         VALUES (?, 'cash', '現金水箱', 'asset', 0, 1, ?, 0)`,
      )
      .bind(userId, now),
    db
      .prepare(
        `INSERT OR IGNORE INTO tank_types
         (user_id, id, name, classification, can_payoff, can_use_for_investment, updated_at, is_deleted)
         VALUES (?, 'credit_card', '信用卡水箱', 'liability', 1, 0, ?, 0)`,
      )
      .bind(userId, now),
  ]);
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const { env, request } = context;
  const locale = resolveRequestLocale(request);
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return jsonError("Invalid JSON", 400, "invalid_json");
  }

  const parsed = safeParseSchema(AuthRegisterBodySchema, raw, "Invalid body");
  if (!parsed.ok) {
    return jsonError(parsed.message, 400, "invalid_body");
  }
  const body = parsed.data;

  const mode = parseRegisterMode(env.REGISTER_MODE);
  if (mode === "closed") {
    return jsonError("Registration is closed", 403, "registration_closed");
  }

  const email = normalizeEmail(body.email || "");
  const password = body.password || "";
  const nicknameRaw = (body.nickname || "").trim();
  if (!email?.includes("@")) {
    return jsonError("Valid email required", 400, "email_required");
  }
  if (password.length < 8) {
    return jsonError(
      "Password must be at least 8 characters",
      400,
      "password_too_short",
    );
  }
  if (!nicknameRaw) {
    return jsonError("Nickname required", 400, "nickname_required");
  }
  if (nicknameRaw.length > 32) {
    return jsonError("Nickname too long", 400, "nickname_too_long");
  }
  const nickname = normalizeNickname(nicknameRaw, email);

  const allowed = await authAttemptAllowed(env.DB, "register", request, email);
  if (!allowed) {
    return jsonError(AUTH_RATE_LIMIT_MESSAGE, 429, "rate_limited");
  }

  // 1. Verify invite BEFORE checking email existence to prevent enumeration
  let needsInviteConsumption = false;
  if (mode === "invite") {
    const userCount = await countUsers(env.DB);
    const bootstrap = isBootstrapOpen(
      mode,
      env.REGISTER_BOOTSTRAP_OPEN,
      userCount,
    );
    if (!bootstrap) {
      const valid = await checkRegistrationInviteIsValid(
        env.DB,
        body.invite_token || "",
      );
      if (!valid) {
        return jsonError(
          "Invite invalid or already used",
          403,
          "invite_invalid",
        );
      }
      needsInviteConsumption = true;
    }
  }

  // Purge expired unverified registration (1-hour TTL) before collision check
  await purgeExpiredUnverifiedUserByEmail(env.DB, email);

  const existing = await env.DB.prepare(
    "SELECT id, email_verified FROM users WHERE email = ? LIMIT 1",
  )
    .bind(email)
    .first<{ id: string; email_verified: number }>();

  // Fake success message to prevent user enumeration
  const successMessage =
    "Registration successful. Please check your email to verify your account.";

  if (existing) {
    if (existing.email_verified === 0) {
      // Re-issue a token and resend the email, pretend success
      const token = await issueVerificationToken(env.DB, existing.id);
      if (token) {
        const link = verifyLinkForRequest(
          request,
          token,
          env.PUBLIC_APP_ORIGIN,
        );
        await sendVerificationEmail(env, email, link, locale);
      }
      return jsonOk({ message: successMessage });
    }

    // Verified user already exists.
    // Send a separate email saying "Account exists" to prevent enumeration.
    await sendAccountExistsEmail(env, email, env.PUBLIC_APP_ORIGIN, locale);
    return jsonOk({ message: successMessage });
  }

  const userId = newId("user");

  // 2. Consume invite since email doesn't exist and registration will proceed
  if (needsInviteConsumption) {
    const consumed = await consumeRegistrationInvite(
      env.DB,
      body.invite_token || "",
      userId,
    );
    if (!consumed) {
      return jsonError("Invite invalid or already used", 403, "invite_invalid");
    }
  }

  const passwordHash = await hashPassword(password);
  const now = Date.now();
  const isTest =
    env.IS_TEST === "1" && request.headers.get("X-Force-Unverified") !== "1";

  try {
    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO users (id, email, nickname, email_verified, status, created_at)
         VALUES (?, ?, ?, ?, 'active', ?)`,
      ).bind(userId, email, nickname, isTest ? 1 : 0, now),
      env.DB.prepare(
        `INSERT INTO user_password_credentials (user_id, password_hash, updated_at)
         VALUES (?, ?, ?)`,
      ).bind(userId, passwordHash, now),
    ]);
  } catch {
    return jsonError("Registration failed", 500, "registration_failed");
  }

  await bootstrapUserDefaults(env.DB, userId);

  if (isTest) {
    const session = await issueSession(env.DB, userId, request);
    if (!session.ok) {
      return jsonError("Registration failed", 500, "registration_failed");
    }
    return jsonOk(
      { user: { id: userId, email, nickname } },
      { "Set-Cookie": session.setCookie },
    );
  }

  // Issue verification token and send email
  const token = await issueVerificationToken(env.DB, userId);
  if (token) {
    const link = verifyLinkForRequest(request, token, env.PUBLIC_APP_ORIGIN);
    await sendVerificationEmail(env, email, link, locale);
  }

  // Do NOT create session for unverified users. Omit user id so this matches
  // the already-registered response and does not confirm the address.
  return jsonOk({ message: successMessage });
};
