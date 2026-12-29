import { jsonOk } from "#fn/auth";
import {
  type AuthEnv,
  extractDeviceSummary,
  recordAuthAuditEvent,
  requireStepUp,
} from "#fn/authn";
import { requireSessionCapability } from "#fn/authz";
import { revokeAllGrantsForUser } from "#fn/oauth/store";

/**
 * POST /api/oauth/grants/revoke-all
 * Revokes all active external MCP/OAuth agent authorizations for the current user.
 * Requires fresh step-up verification.
 */
export const onRequestPost: PagesFunction<AuthEnv> = async (context) => {
  const { env, request } = context;
  const principal = await requireSessionCapability(
    request,
    env,
    "agent.grant.manage",
  );
  if (principal instanceof Response) return principal;

  const stepUpRes = requireStepUp(principal);
  if (stepUpRes) return stepUpRes;

  const revokedCount = await revokeAllGrantsForUser(env.DB, principal.userId);

  await recordAuthAuditEvent(env.DB, {
    userId: principal.userId,
    eventType: "oauth_revoke_all_grants",
    outcome: "success",
    deviceSummary: extractDeviceSummary(request),
    metadata: { revoked_count: revokedCount },
  });

  return jsonOk({ ok: true, revoked_count: revokedCount });
};
