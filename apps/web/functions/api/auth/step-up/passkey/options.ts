import { generateAuthenticationOptions } from "@simplewebauthn/server";
import { jsonError, jsonOk } from "#fn/auth";
import {
  AUTH_RATE_LIMIT_MESSAGE,
  authIpAttemptAllowed,
} from "#fn/authRateLimit";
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

  const allowed = await authIpAttemptAllowed(env.DB, "step_up", request);
  if (!allowed) {
    return jsonError(AUTH_RATE_LIMIT_MESSAGE, 429);
  }

  const config = resolveWebAuthnConfig(request, env);
  if (!config) {
    return jsonError("Passkey is not configured for this domain", 503);
  }

  const passkeys = await env.DB.prepare(
    `SELECT credential_id, transports FROM user_passkeys
     WHERE user_id = ?`,
  )
    .bind(principal.userId)
    .all<{ credential_id: string; transports: string }>();

  const rows = passkeys.results || [];
  if (rows.length === 0) {
    return jsonError("No passkeys registered for this account", 400);
  }

  const options = await generateAuthenticationOptions({
    rpID: config.rpID,
    userVerification: "required",
    allowCredentials: rows.map((row) => ({
      id: row.credential_id,
      transports: parseTransports(row.transports),
    })),
  });

  // Reuse `kind = 'login'` with `user_id = principal.userId` (analysis.md F1)
  // so webauthn_challenges CHECK (kind IN ('register', 'login')) stays intact.
  const challengeId = await createChallenge(env.DB, {
    challenge: options.challenge,
    kind: "login",
    userId: principal.userId,
  });

  return jsonOk({ challengeId, options });
};
