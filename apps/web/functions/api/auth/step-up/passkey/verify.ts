import {
  type AuthenticationResponseJSON,
  type VerifiedAuthenticationResponse,
  verifyAuthenticationResponse,
} from "@simplewebauthn/server";
import { isoBase64URL } from "@simplewebauthn/server/helpers";
import { jsonError, jsonOk } from "#fn/auth";
import {
  extractDeviceSummary,
  recordAuthAuditEvent,
  refreshSessionAuthenticatedAt,
} from "#fn/authn";
import {
  AUTH_RATE_LIMIT_MESSAGE,
  authIpAttemptAllowed,
} from "#fn/authRateLimit";
import { requireSessionCapability } from "#fn/authz";
import {
  consumeChallenge,
  isCounterValid,
  type PasskeyEnv,
  parseTransports,
  resolveWebAuthnConfig,
} from "#fn/passkeys";
import { PasskeyStepUpVerifyBodySchema } from "#fn/schemas/auth";
import { safeParseSchema } from "#fn/schemas/parse";

export const onRequestPost: PagesFunction<PasskeyEnv> = async (context) => {
  const { env, request } = context;
  const principal = await requireSessionCapability(
    request,
    env,
    "account.session",
  );
  if (principal instanceof Response) return principal;

  const allowed = await authIpAttemptAllowed(env.DB, "step_up", request);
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
    PasskeyStepUpVerifyBodySchema,
    raw,
    "Invalid body",
  );
  if (!parsed.ok) {
    return jsonError(parsed.message, 400);
  }

  const response = parsed.data
    .response as unknown as AuthenticationResponseJSON;
  if (typeof response.id !== "string" || !response.id) {
    return jsonError("Invalid body", 400);
  }

  const deviceSummary = extractDeviceSummary(request);

  // Bind consumption to principal.userId (analysis.md F1)
  const expectedChallenge = await consumeChallenge(env.DB, {
    id: parsed.data.challengeId,
    kind: "login",
    userId: principal.userId,
  });
  if (!expectedChallenge) {
    await recordAuthAuditEvent(env.DB, {
      userId: principal.userId,
      eventType: "step_up_passkey",
      outcome: "failure",
      deviceSummary,
      metadata: { reason: "invalid_challenge" },
    });
    return jsonError("Passkey verification failed", 401);
  }

  const row = await env.DB.prepare(
    `SELECT id AS pk_id, credential_id, public_key, counter, transports
     FROM user_passkeys
     WHERE credential_id = ? AND user_id = ?
     LIMIT 1`,
  )
    .bind(response.id, principal.userId)
    .first<{
      pk_id: string;
      credential_id: string;
      public_key: string;
      counter: number;
      transports: string;
    }>();

  if (!row) {
    await recordAuthAuditEvent(env.DB, {
      userId: principal.userId,
      eventType: "step_up_passkey",
      outcome: "failure",
      deviceSummary,
      metadata: { reason: "passkey_not_found" },
    });
    return jsonError("Passkey verification failed", 401);
  }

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
      userId: principal.userId,
      eventType: "step_up_passkey",
      outcome: "failure",
      deviceSummary,
      metadata: { reason: "verification_error" },
    });
    return jsonError("Passkey verification failed", 401);
  }

  if (
    !verification.verified ||
    !verification.authenticationInfo.userVerified ||
    !isCounterValid(row.counter, verification.authenticationInfo.newCounter)
  ) {
    await recordAuthAuditEvent(env.DB, {
      userId: principal.userId,
      eventType: "step_up_passkey",
      outcome: "failure",
      deviceSummary,
      metadata: { reason: "verification_failed" },
    });
    return jsonError("Passkey verification failed", 401);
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
      userId: principal.userId,
      eventType: "step_up_passkey",
      outcome: "failure",
      deviceSummary,
      metadata: { reason: "counter_mismatch" },
    });
    return jsonError("Passkey verification failed", 401);
  }

  const stepUpExpiresAt = await refreshSessionAuthenticatedAt(
    env.DB,
    principal.sessionId,
    now,
  );
  await recordAuthAuditEvent(env.DB, {
    userId: principal.userId,
    eventType: "step_up_passkey",
    outcome: "success",
    deviceSummary,
  });
  return jsonOk({ ok: true, stepUpExpiresAt });
};
