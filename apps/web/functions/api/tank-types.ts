import { jsonOk } from "#fn/auth";
import { requireSessionCapability } from "#fn/authz";
import { listTankTypes } from "#fn/personalCatalog";

interface Env {
  DB: D1Database;
}

/** GET /api/tank-types — persisted tank types only; defaults merge client-side. */
export const onRequestGet: PagesFunction<Env> = async (context) => {
  const principal = await requireSessionCapability(
    context.request,
    context.env,
    "personal.read",
  );
  if (principal instanceof Response) return principal;

  const tankTypes = await listTankTypes(context.env.DB, principal.userId);
  return jsonOk({ tankTypes });
};
