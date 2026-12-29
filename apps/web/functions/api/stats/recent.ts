import { jsonOk } from "#fn/auth";
import { requireSessionCapability } from "#fn/authz";
import { listDashboardRecent, parseRecentLimit } from "#fn/mcp/dashboardRecent";

interface Env {
  DB: D1Database;
}

/**
 * GET /api/stats/recent — Dashboard recent cash + invest strips.
 * Query: limit (optional, default 5, max 20)
 */
export const onRequestGet: PagesFunction<Env> = async (context) => {
  const principal = await requireSessionCapability(
    context.request,
    context.env,
    "personal.read",
  );
  if (principal instanceof Response) return principal;

  const url = new URL(context.request.url);
  const limit = parseRecentLimit(url.searchParams.get("limit"));
  if (limit == null) {
    return new Response(JSON.stringify({ error: "limit 須為 1–20 整數" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const data = await listDashboardRecent(
    context.env.DB,
    principal.userId,
    limit,
  );
  return jsonOk(data);
};
