import { jsonError, jsonOk } from "#fn/auth";
import { requireSessionCapability } from "#fn/authz";
import { revokeGrantAndTokens } from "#fn/oauth/store";

interface Env {
  DB: D1Database;
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const { request, env, params } = context;
  const principal = await requireSessionCapability(
    request,
    env,
    "agent.grant.manage",
  );
  if (principal instanceof Response) return principal;

  const rawGrantId = params.grantId;
  const grantId = Array.isArray(rawGrantId) ? rawGrantId[0] : rawGrantId;
  if (!grantId) return jsonError("Missing grantId", 400);

  const ok = await revokeGrantAndTokens(env.DB, grantId, principal.userId);
  if (!ok) return jsonError("Grant not found", 404);
  return jsonOk({ revoked: true });
};
