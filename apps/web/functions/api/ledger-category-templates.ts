import { jsonOk } from "#fn/auth";
import { requireSessionCapability } from "#fn/authz";
import { listLedgerCategoryTemplates } from "#fn/personalCatalog";

interface Env {
  DB: D1Database;
}

/** GET /api/ledger-category-templates — personal ledger category templates. */
export const onRequestGet: PagesFunction<Env> = async (context) => {
  const principal = await requireSessionCapability(
    context.request,
    context.env,
    "personal.read",
  );
  if (principal instanceof Response) return principal;

  const ledgerCategoryTemplates = await listLedgerCategoryTemplates(
    context.env.DB,
    principal.userId,
  );
  return jsonOk({ ledgerCategoryTemplates });
};
