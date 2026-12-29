import { generateAuthenticationOptions } from "@simplewebauthn/server";
import { jsonError, jsonOk } from "#fn/auth";
import {
  AUTH_RATE_LIMIT_MESSAGE,
  authIpAttemptAllowed,
} from "#fn/authRateLimit";
import {
  createChallenge,
  type PasskeyEnv,
  resolveWebAuthnConfig,
} from "#fn/passkeys";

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

  const options = await generateAuthenticationOptions({
    rpID: config.rpID,
    userVerification: "required",
    allowCredentials: [],
  });

  const challengeId = await createChallenge(env.DB, {
    challenge: options.challenge,
    kind: "login",
    userId: null,
  });

  return jsonOk({ challengeId, options });
};
