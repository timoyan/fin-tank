import type { AuthEnv } from "#fn/authn";
import { requireSessionCapability } from "#fn/authz";

type SessionRow = {
  id: string;
  device_summary: string;
  created_at: number;
  last_seen_at: number;
  authenticated_at: number;
  idle_expires_at: number;
  expires_at: number;
};

/**
 * GET /api/auth/sessions
 * Lists active (non-expired, non-idle-expired) sessions for the signed-in user.
 */
export const onRequestGet: PagesFunction<AuthEnv> = async (context) => {
  const principal = await requireSessionCapability(
    context.request,
    context.env,
    "account.session",
  );
  if (principal instanceof Response) return principal;

  const db = context.env.DB;
  const now = Date.now();

  // Opportunistically clean up expired sessions for this user.
  await db
    .prepare(
      "DELETE FROM sessions WHERE user_id = ? AND (expires_at < ? OR idle_expires_at < ?)",
    )
    .bind(principal.userId, now, now)
    .run();

  const res = await db
    .prepare(
      `SELECT id, device_summary, created_at, last_seen_at,
              authenticated_at, idle_expires_at, expires_at
       FROM sessions
       WHERE user_id = ? AND expires_at >= ? AND idle_expires_at >= ?
       ORDER BY (CASE WHEN id = ? THEN 0 ELSE 1 END) ASC, last_seen_at DESC`,
    )
    .bind(principal.userId, now, now, principal.sessionId)
    .all<SessionRow>();

  const sessions = (res.results ?? []).map((row) => ({
    ...row,
    is_current: row.id === principal.sessionId,
  }));

  return Response.json({ sessions });
};
