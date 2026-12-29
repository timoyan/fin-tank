import {
  type RegistrationResponseJSON,
  type VerifiedRegistrationResponse,
  verifyRegistrationResponse,
} from "@simplewebauthn/server";
import { isoBase64URL } from "@simplewebauthn/server/helpers";
import { jsonError, jsonOk, newId } from "#fn/auth";
import {
  destroyOtherSessions,
  extractDeviceSummary,
  recordAuthAuditEvent,
  requireStepUp,
  sessionTokenFromCookie,
} from "#fn/authn";
import { requireSessionCapability } from "#fn/authz";
import {
  consumeChallenge,
  normalizePasskeyName,
  type PasskeyEnv,
  resolveWebAuthnConfig,
} from "#fn/passkeys";
import { PasskeyRegisterVerifyBodySchema } from "#fn/schemas/auth";
import { safeParseSchema } from "#fn/schemas/parse";

export const onRequestPost: PagesFunction<PasskeyEnv> = async (context) => {
  const { env, request } = context;
  const principal = await requireSessionCapability(
    request,
    env,
    "account.session",
  );
  if (principal instanceof Response) return principal;

  const stepUpRes = requireStepUp(principal);
  if (stepUpRes) return stepUpRes;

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
    PasskeyRegisterVerifyBodySchema,
    raw,
    "Invalid body",
  );
  if (!parsed.ok) {
    return jsonError(parsed.message, 400);
  }
  const body = parsed.data;

  const expectedChallenge = await consumeChallenge(env.DB, {
    id: body.challengeId,
    kind: "register",
    userId: principal.userId,
  });
  if (!expectedChallenge) {
    return jsonError("Challenge expired or invalid", 400);
  }

  let verification: VerifiedRegistrationResponse;
  try {
    verification = await verifyRegistrationResponse({
      response: body.response as unknown as RegistrationResponseJSON,
      expectedChallenge,
      expectedOrigin: config.expectedOrigins,
      expectedRPID: config.rpID,
      requireUserVerification: true,
    });
  } catch {
    return jsonError("Passkey registration verification failed", 400);
  }

  if (!verification.verified || !verification.registrationInfo?.userVerified) {
    return jsonError("Passkey registration verification failed", 400);
  }

  const { credential, credentialDeviceType, credentialBackedUp } =
    verification.registrationInfo;

  const id = newId("pk");
  const name = normalizePasskeyName(body.name);
  const publicKeyB64 = isoBase64URL.fromBuffer(credential.publicKey);
  const transportsJson = JSON.stringify(credential.transports ?? []);
  const backedUpInt = credentialBackedUp ? 1 : 0;
  const now = Date.now();

  try {
    await env.DB.prepare(
      `INSERT INTO user_passkeys
         (id, user_id, credential_id, public_key, counter, transports,
          device_type, backed_up, name, created_at, last_used_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
    )
      .bind(
        id,
        principal.userId,
        credential.id,
        publicKeyB64,
        credential.counter,
        transportsJson,
        credentialDeviceType,
        backedUpInt,
        name,
        now,
      )
      .run();
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("UNIQUE")) {
      return jsonError("Passkey already registered", 409);
    }
    throw err;
  }

  const currentToken = sessionTokenFromCookie(request);
  if (currentToken) {
    await destroyOtherSessions(env.DB, principal.userId, currentToken);
  }

  await recordAuthAuditEvent(env.DB, {
    userId: principal.userId,
    eventType: "passkey_add",
    outcome: "success",
    deviceSummary: extractDeviceSummary(request),
    metadata: { passkey_name: name },
  });

  return jsonOk({
    passkey: {
      id,
      name,
      device_type: credentialDeviceType,
      backed_up: credentialBackedUp,
      created_at: now,
      last_used_at: null,
    },
  });
};
