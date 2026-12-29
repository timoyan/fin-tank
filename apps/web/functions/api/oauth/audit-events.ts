import { jsonError, jsonOk } from "#fn/auth";
import { listAuthzAuditEvents, requireSessionCapability } from "#fn/authz";

interface Env {
  DB: D1Database;
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const principal = await requireSessionCapability(
    request,
    env,
    "agent.grant.manage",
  );
  if (principal instanceof Response) return principal;

  const url = new URL(request.url);
  const rawDecision = url.searchParams.get("decision");
  let decision: "allow" | "deny" | undefined;
  if (rawDecision !== null && rawDecision !== "") {
    if (rawDecision !== "allow" && rawDecision !== "deny") {
      return jsonError("Invalid decision filter", 400);
    }
    decision = rawDecision;
  }

  const rawGrantId = url.searchParams.get("grant_id")?.trim();
  const grantId = rawGrantId ? rawGrantId : undefined;

  const rawLimit = url.searchParams.get("limit");
  let limit = 50;
  if (rawLimit !== null && rawLimit.trim() !== "") {
    const parsed = Number.parseInt(rawLimit, 10);
    if (Number.isFinite(parsed)) {
      limit = Math.min(100, Math.max(1, parsed));
    }
  }

  const events = await listAuthzAuditEvents(env.DB, principal.userId, {
    decision,
    grantId,
    limit,
  });

  return jsonOk({ events });
};
