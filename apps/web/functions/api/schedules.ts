import { jsonOk } from "#fn/auth";
import { requireSessionCapability } from "#fn/authz";
import { listSchedules } from "#fn/personalDomain";

interface Env {
  DB: D1Database;
}

/** GET /api/schedules — personal schedules (soft-deleted rows included). */
export const onRequestGet: PagesFunction<Env> = async (context) => {
  const principal = await requireSessionCapability(
    context.request,
    context.env,
    "personal.read",
  );
  if (principal instanceof Response) return principal;

  const schedules = await listSchedules(context.env.DB, principal.userId);
  return jsonOk({ schedules });
};
