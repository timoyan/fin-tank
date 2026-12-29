import { jsonOk } from "#fn/auth";
import { requireSessionCapability } from "#fn/authz";
import { listRetirementDomain } from "#fn/personalDomain";

interface Env {
  DB: D1Database;
}

/** GET /api/retirement — personal retirement plan, external assets, and events (soft-deleted rows included). */
export const onRequestGet: PagesFunction<Env> = async (context) => {
  const principal = await requireSessionCapability(
    context.request,
    context.env,
    "portfolio.read",
  );
  if (principal instanceof Response) return principal;

  const payload = await listRetirementDomain(context.env.DB, principal.userId);
  return jsonOk(payload);
};
