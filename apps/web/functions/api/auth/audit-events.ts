import { type AuthEnv, listAuthAuditEvents } from "#fn/authn";
import { requireSessionCapability } from "#fn/authz";

/**
 * GET /api/auth/audit-events
 * Returns the authenticated user's 50 most recent authentication security
 * audit events ordered newest first.
 */
export const onRequestGet: PagesFunction<AuthEnv> = async (context) => {
  const principal = await requireSessionCapability(
    context.request,
    context.env,
    "account.session",
  );
  if (principal instanceof Response) return principal;

  const events = await listAuthAuditEvents(
    context.env.DB,
    principal.userId,
    50,
  );
  return Response.json({ events });
};
