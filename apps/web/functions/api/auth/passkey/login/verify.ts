import {
  type AuthenticationResponseJSON,
  type VerifiedAuthenticationResponse,
  verifyAuthenticationResponse,
} from "@simplewebauthn/server";
import { isoBase64URL } from "@simplewebauthn/server/helpers";
import { jsonError } from "#fn/auth";
import {
  completeCollisionPendingLinkIfPresent,
  extractDeviceSummary,
  issueSession,
  recordAuthAuditEvent,
} from "#fn/authn";
import {
  AUTH_RATE_LIMIT_MESSAGE,
  authIpAttemptAllowed,
} from "#fn/authRateLimit";
import {
  consumeChallenge,
  isCounterValid,
  type PasskeyEnv,
  parseTransports,
  resolveWebAuthnConfig,
} from "#fn/passkeys";
import { PasskeyLoginVerifyBodySchema } from "#fn/schemas/auth";
import { safeParseSchema } from "#fn/schemas/parse";

export const onRequestPost: PagesFunction<PasskeyEnv> = async (context) => {
  const { env, request } = context;

  const allowed = await authIpAttemptAllowed(env.DB, "passkey_login", request);
  if (!allowed) {
    return jsonError(AUTH_RATE_LIMIT_MESSAGE, 429);
  }

  const config = resolveWebAuthnConfig(request, env);
  if (!config) {
    return jsonError("Passkey is not configured for this domain", 503);
  }

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return jsonError("Invalid JSON", 400);
  }

  const parsed = safeParseSchema(
    PasskeyLoginVerifyBodySchema,
    raw,
    "Invalid body",
  );
  if (!parsed.ok) {
    return jsonError(parsed.message, 400);
  }
  const body = parsed.data;
  const response = body.response as unknown as AuthenticationResponseJSON;
  if (typeof response.id !== "string" || !response.id) {
    return jsonError("Invalid body", 400);
  }

  const expectedChallenge = await consumeChallenge(env.DB, {
    id: body.challengeId,
    kind: "login",
  });
  if (!expectedChallenge) {
    return jsonError("Passkey authentication failed", 401);
  }

  const row = await env.DB.prepare(
    `SELECT p.id AS pk_id, p.user_id, p.credential_id, p.public_key, p.counter,
            p.transports, u.email, u.nickname, u.email_verified, u.status
     FROM user_passkeys p
     INNER JOIN users u ON u.id = p.user_id
     WHERE p.credential_id = ?
     LIMIT 1`,
  )
    .bind(response.id)
    .first<{
      pk_id: string;
      user_id: string;
      credential_id: string;
      public_key: string;
      counter: number;
      transports: string;
      email: string;
      nickname: string | null;
      email_verified: number;
      status: string;
    }>();

  if (row?.status !== "active" || row.email_verified === 0) {
    return jsonError("Passkey authentication failed", 401);
  }

  const deviceSummary = extractDeviceSummary(request);
  let verification: VerifiedAuthenticationResponse;
  try {
    verification = await verifyAuthenticationResponse({
      response,
      expectedChallenge,
      expectedOrigin: config.expectedOrigins,
      expectedRPID: config.rpID,
      requireUserVerification: true,
      credential: {
        id: row.credential_id,
        publicKey: isoBase64URL.toBuffer(row.public_key),
        counter: row.counter,
        transports: parseTransports(row.transports),
      },
    });
  } catch {
    await recordAuthAuditEvent(env.DB, {
      userId: row.user_id,
      eventType: "sign_in_passkey",
      outcome: "failure",
      deviceSummary,
      metadata: { reason: "verification_error" },
    });
    return jsonError("Passkey authentication failed", 401);
  }

  if (
    !verification.verified ||
    !verification.authenticationInfo.userVerified ||
    !isCounterValid(row.counter, verification.authenticationInfo.newCounter)
  ) {
    await recordAuthAuditEvent(env.DB, {
      userId: row.user_id,
      eventType: "sign_in_passkey",
      outcome: "failure",
      deviceSummary,
      metadata: { reason: "verification_failed" },
    });
    return jsonError("Passkey authentication failed", 401);
  }

  const now = Date.now();
  const { newCounter, credentialBackedUp, credentialDeviceType } =
    verification.authenticationInfo;

  const updateRes = await env.DB.prepare(
    `UPDATE user_passkeys
     SET counter = ?, last_used_at = ?, backed_up = ?, device_type = ?
     WHERE id = ? AND (counter = 0 OR counter < ?)`,
  )
    .bind(
      newCounter,
      now,
      credentialBackedUp ? 1 : 0,
      credentialDeviceType,
      row.pk_id,
      newCounter,
    )
    .run();

  if ((updateRes.meta?.changes ?? 0) === 0) {
    await recordAuthAuditEvent(env.DB, {
      userId: row.user_id,
      eventType: "sign_in_passkey",
      outcome: "failure",
      deviceSummary,
      metadata: { reason: "counter_mismatch" },
    });
    return jsonError("Passkey authentication failed", 401);
  }

  const session = await issueSession(env.DB, row.user_id, request);
  if (!session.ok) {
    await recordAuthAuditEvent(env.DB, {
      userId: row.user_id,
      eventType: "sign_in_passkey",
      outcome: "failure",
      deviceSummary,
      metadata: { reason: "account_ineligible" },
    });
    return jsonError("Passkey authentication failed", 401);
  }

  await recordAuthAuditEvent(env.DB, {
    userId: session.user.id,
    eventType: "sign_in_passkey",
    outcome: "success",
    deviceSummary,
  });

  const pending = await completeCollisionPendingLinkIfPresent(
    env.DB,
    request,
    session.user.id,
    session.token,
  );
  if (pending.oidcLinked) {
    await recordAuthAuditEvent(env.DB, {
      userId: session.user.id,
      eventType: "oidc_collision_link",
      outcome: "success",
      deviceSummary,
    });
  }
  const headers = new Headers({ "Content-Type": "application/json" });
  headers.append("Set-Cookie", session.setCookie);
  if (pending.clearPendingCookie) {
    headers.append("Set-Cookie", pending.clearPendingCookie);
  }

  return new Response(
    JSON.stringify({ user: session.user, oidcLinked: pending.oidcLinked }),
    { status: 200, headers },
  );
};
