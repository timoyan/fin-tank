import { jsonOk } from "#fn/auth";
import { requireSessionCapability } from "#fn/authz";
import { getInvestYearStats } from "#fn/mcp/investYearStats";

interface Env {
  DB: D1Database;
}

/**
 * GET /api/stats/invest-year — personal invest year aggregates.
 * Query: year=YYYY
 */
export const onRequestGet: PagesFunction<Env> = async (context) => {
  const principal = await requireSessionCapability(
    context.request,
    context.env,
    "portfolio.read",
  );
  if (principal instanceof Response) return principal;

  const url = new URL(context.request.url);
  const yearRaw = url.searchParams.get("year");
  const year = yearRaw != null ? Number(yearRaw) : Number.NaN;
  if (
    !Number.isInteger(year) ||
    year < 1970 ||
    year > 2100 ||
    yearRaw !== String(year)
  ) {
    return new Response(JSON.stringify({ error: "year 須為 1970–2100 整數" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const data = await getInvestYearStats(context.env.DB, principal.userId, year);
  return jsonOk(data);
};
