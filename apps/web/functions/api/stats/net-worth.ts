import { jsonOk } from "#fn/auth";
import { requireSessionCapability } from "#fn/authz";
import { getNetWorthSnapshot } from "#fn/mcp/netWorth";

interface Env {
  DB: D1Database;
}

/**
 * GET /api/stats/net-worth — Dashboard net worth parts (TWD).
 */
export const onRequestGet: PagesFunction<Env> = async (context) => {
  const principal = await requireSessionCapability(
    context.request,
    context.env,
    "portfolio.read",
  );
  if (principal instanceof Response) return principal;

  const data = await getNetWorthSnapshot(context.env.DB, principal.userId);
  return jsonOk(data);
};
