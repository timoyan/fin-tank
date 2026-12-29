import { jsonOk } from "#fn/auth";
import { requireSessionCapability } from "#fn/authz";
import { listSharedLedgers } from "#fn/sharedReads";

interface Env {
  DB: D1Database;
}

/** GET /api/ledgers — accessible shared ledgers (soft-deleted rows included). */
export const onRequestGet: PagesFunction<Env> = async (context) => {
  const principal = await requireSessionCapability(
    context.request,
    context.env,
    "ledger.read",
  );
  if (principal instanceof Response) return principal;

  const ledgers = await listSharedLedgers(context.env.DB, principal.userId);
  return jsonOk({ ledgers });
};
