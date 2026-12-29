import { jsonOk } from "#fn/auth";
import { requireSessionCapability } from "#fn/authz";
import { listCategoryCatalog } from "#fn/personalCatalog";

interface Env {
  DB: D1Database;
}

/** GET /api/categories — personal category groups + categories in one payload. */
export const onRequestGet: PagesFunction<Env> = async (context) => {
  const principal = await requireSessionCapability(
    context.request,
    context.env,
    "personal.read",
  );
  if (principal instanceof Response) return principal;

  const data = await listCategoryCatalog(context.env.DB, principal.userId);
  return jsonOk(data);
};
