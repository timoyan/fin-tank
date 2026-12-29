import { jsonOk } from "#fn/auth";
import { requireSessionCapability } from "#fn/authz";
import { listInstruments } from "#fn/personalDomain";

interface Env {
  DB: D1Database;
}

/** GET /api/instruments — personal instruments (soft-deleted rows included). */
export const onRequestGet: PagesFunction<Env> = async (context) => {
  const principal = await requireSessionCapability(
    context.request,
    context.env,
    "portfolio.read",
  );
  if (principal instanceof Response) return principal;

  const instruments = await listInstruments(context.env.DB, principal.userId);
  return jsonOk({ instruments });
};
