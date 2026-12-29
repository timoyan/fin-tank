import { jsonError, jsonOk } from "#fn/auth";
import { requireSessionCapability } from "#fn/authz";
import { revokeRegistrationInvite } from "#fn/registrationInvites";

interface Env {
  DB: D1Database;
}

/** POST /api/auth/registration-invites/:inviteId/revoke */
export const onRequestPost: PagesFunction<Env> = async (context) => {
  const { env, request, params } = context;
  const principal = await requireSessionCapability(
    request,
    env,
    "account.session",
  );
  if (principal instanceof Response) return principal;

  const inviteId = String(params.inviteId || "");
  if (!inviteId) return jsonError("inviteId required", 400);

  const result = await revokeRegistrationInvite(
    env.DB,
    inviteId,
    principal.userId,
  );
  if (result === "not_found") return jsonError("Invite not found", 404);
  if (result === "not_pending") return jsonError("Invite is not pending", 400);

  return jsonOk({ success: true, id: inviteId, status: "revoked" });
};
