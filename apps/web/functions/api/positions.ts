import { jsonOk } from "#fn/auth";
import { requireSessionCapability } from "#fn/authz";
import { listPositions } from "#fn/personalDomain";

interface Env {
  DB: D1Database;
}

/** GET /api/positions — personal positions (soft-deleted rows included). */
export const onRequestGet: PagesFunction<Env> = async (context) => {
  const principal = await requireSessionCapability(
    context.request,
    context.env,
    "portfolio.read",
  );
  if (principal instanceof Response) return principal;

  const positions = await listPositions(context.env.DB, principal.userId);
  return jsonOk({ positions });
};
