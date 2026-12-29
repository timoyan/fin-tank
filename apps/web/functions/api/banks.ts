import { jsonOk } from "#fn/auth";
import { requireSessionCapability } from "#fn/authz";
import { listBanks } from "#fn/personalCatalog";

interface Env {
  DB: D1Database;
}

/** GET /api/banks — personal bank catalog (soft-deleted rows included). */
export const onRequestGet: PagesFunction<Env> = async (context) => {
  const principal = await requireSessionCapability(
    context.request,
    context.env,
    "personal.read",
  );
  if (principal instanceof Response) return principal;

  const banks = await listBanks(context.env.DB, principal.userId);
  return jsonOk({ banks });
};
