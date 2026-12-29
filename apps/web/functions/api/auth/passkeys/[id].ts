import {
  destroyOtherSessions,
  jsonError,
  jsonOk,
  sessionTokenFromCookie,
} from "#fn/auth";
import {
  extractDeviceSummary,
  recordAuthAuditEvent,
  requireStepUp,
} from "#fn/authn";
import { requireSessionCapability } from "#fn/authz";
import type { PasskeyEnv } from "#fn/passkeys";

export const onRequestDelete: PagesFunction<PasskeyEnv> = async (context) => {
  const { env, request, params } = context;
  const principal = await requireSessionCapability(
    request,
    env,
    "account.session",
  );
  if (principal instanceof Response) return principal;

  const stepUpRes = requireStepUp(principal);
  if (stepUpRes) return stepUpRes;

  const id = typeof params.id === "string" ? params.id.trim() : "";
  if (!id) {
    return jsonError("Passkey id required", 400);
  }

  // Atomic lockout prevention: delete only if total active sign-in methods > 1.
  const res = await env.DB.prepare(
    `DELETE FROM user_passkeys
     WHERE id = ? AND user_id = ?
       AND (
         (SELECT COUNT(*) FROM user_password_credentials WHERE user_id = ?) +
         (SELECT COUNT(*) FROM user_passkeys WHERE user_id = ?) +
         (SELECT COUNT(*) FROM user_federated_identities WHERE user_id = ?)
       ) > 1`,
  )
    .bind(
      id,
      principal.userId,
      principal.userId,
      principal.userId,
      principal.userId,
    )
    .run();

  if ((res.meta?.changes ?? 0) === 0) {
    const existing = await env.DB.prepare(
      "SELECT id FROM user_passkeys WHERE id = ? AND user_id = ? LIMIT 1",
    )
      .bind(id, principal.userId)
      .first<{ id: string }>();

    if (!existing) {
      return jsonError("Passkey not found", 404);
    }
    return jsonError("At least one sign-in method must remain", 409);
  }

  const currentToken = sessionTokenFromCookie(request);
  if (currentToken) {
    await destroyOtherSessions(env.DB, principal.userId, currentToken);
  }

  await recordAuthAuditEvent(env.DB, {
    userId: principal.userId,
    eventType: "passkey_delete",
    outcome: "success",
    deviceSummary: extractDeviceSummary(request),
  });

  return jsonOk({ ok: true });
};
