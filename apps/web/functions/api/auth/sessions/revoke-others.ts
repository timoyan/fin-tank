import {
  type AuthEnv,
  extractDeviceSummary,
  recordAuthAuditEvent,
} from "#fn/authn";
import { requireSessionCapability } from "#fn/authz";

/**
 * POST /api/auth/sessions/revoke-others
 * Revokes all active sessions except the current one.
 */
export const onRequestPost: PagesFunction<AuthEnv> = async (context) => {
  const principal = await requireSessionCapability(
    context.request,
    context.env,
    "account.session",
  );
  if (principal instanceof Response) return principal;

  const db = context.env.DB;
  const result = await db
    .prepare("DELETE FROM sessions WHERE user_id = ? AND id != ?")
    .bind(principal.userId, principal.sessionId)
    .run();

  const revokedCount = result.meta.changes ?? 0;

  await recordAuthAuditEvent(db, {
    userId: principal.userId,
    eventType: "session_revoke_others",
    outcome: "success",
    deviceSummary: extractDeviceSummary(context.request),
    metadata: { revoked_count: revokedCount },
  });

  return Response.json({ ok: true, revoked_count: revokedCount });
};
