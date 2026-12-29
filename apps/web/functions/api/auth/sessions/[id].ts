import {
  type AuthEnv,
  extractDeviceSummary,
  recordAuthAuditEvent,
} from "#fn/authn";
import { requireSessionCapability } from "#fn/authz";

/**
 * DELETE /api/auth/sessions/:id
 * Revokes a single other active session belonging to the signed-in user.
 */
export const onRequestDelete: PagesFunction<AuthEnv> = async (context) => {
  const principal = await requireSessionCapability(
    context.request,
    context.env,
    "account.session",
  );
  if (principal instanceof Response) return principal;

  const id = String(context.params.id || "").trim();
  if (!id) {
    return Response.json({ error: "Missing session id" }, { status: 400 });
  }

  if (id === principal.sessionId) {
    return Response.json(
      {
        error: "Cannot revoke current session; use sign out instead",
        code: "cannot_revoke_current_session",
      },
      { status: 400 },
    );
  }

  const db = context.env.DB;
  const result = await db
    .prepare("DELETE FROM sessions WHERE id = ? AND user_id = ?")
    .bind(id, principal.userId)
    .run();

  if (!result.meta.changes) {
    return Response.json({ error: "Session not found" }, { status: 404 });
  }

  await recordAuthAuditEvent(db, {
    userId: principal.userId,
    eventType: "session_revoke",
    outcome: "success",
    deviceSummary: extractDeviceSummary(context.request),
    metadata: { target_session_id: id },
  });

  return Response.json({ ok: true });
};
