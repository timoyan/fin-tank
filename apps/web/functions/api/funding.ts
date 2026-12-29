import { jsonOk } from "#fn/auth";
import { requireSessionCapability } from "#fn/authz";
import { listFundingLocations } from "#fn/personalCatalog";

interface Env {
  DB: D1Database;
}

/** GET /api/funding — personal funding locations with materialized balance. */
export const onRequestGet: PagesFunction<Env> = async (context) => {
  const principal = await requireSessionCapability(
    context.request,
    context.env,
    "personal.read",
  );
  if (principal instanceof Response) return principal;

  const fundingLocations = await listFundingLocations(
    context.env.DB,
    principal.userId,
  );
  return jsonOk({ fundingLocations });
};
