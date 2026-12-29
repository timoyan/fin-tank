import { generateRegistrationOptions } from "@simplewebauthn/server";
import { jsonError, jsonOk } from "#fn/auth";
import { requireStepUp } from "#fn/authn";
import { requireSessionCapability } from "#fn/authz";
import {
  createChallenge,
  type PasskeyEnv,
  parseTransports,
  resolveWebAuthnConfig,
} from "#fn/passkeys";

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

  const { results: existing } = await env.DB.prepare(
    "SELECT credential_id, transports FROM user_passkeys WHERE user_id = ?",
  )
    .bind(principal.userId)
    .all<{ credential_id: string; transports: string }>();

  const options = await generateRegistrationOptions({
    rpName: config.rpName,
    rpID: config.rpID,
    userName: principal.email,
    userDisplayName: principal.nickname,
    userID: Uint8Array.from(new TextEncoder().encode(principal.userId)),
    attestationType: "none",
    authenticatorSelection: {
      residentKey: "required",
      userVerification: "required",
    },
    excludeCredentials: (existing || []).map((row) => ({
      id: row.credential_id,
      transports: parseTransports(row.transports),
    })),
  });

  const challengeId = await createChallenge(env.DB, {
    challenge: options.challenge,
    kind: "register",
    userId: principal.userId,
  });

  return jsonOk({ challengeId, options });
};
