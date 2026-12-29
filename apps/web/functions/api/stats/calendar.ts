import { jsonOk } from "#fn/auth";
import { requireSessionCapability } from "#fn/authz";
import {
  listSpendCalendarMonth,
  parseCalendarMonth,
  SpendCalendarOverflowError,
} from "#fn/mcp/spendCalendar";

interface Env {
  DB: D1Database;
}

/**
 * GET /api/stats/calendar — personal spend-calendar rows for one month.
 * Query: month=YYYY-MM
 */
export const onRequestGet: PagesFunction<Env> = async (context) => {
  const principal = await requireSessionCapability(
    context.request,
    context.env,
    "personal.read",
  );
  if (principal instanceof Response) return principal;

  const url = new URL(context.request.url);
  const monthRaw = url.searchParams.get("month");
  if (!parseCalendarMonth(monthRaw)) {
    return new Response(
      JSON.stringify({ error: "month 須為 YYYY-MM（1970–2100）" }),
      {
        status: 400,
        headers: { "Content-Type": "application/json" },
      },
    );
  }

  try {
    const data = await listSpendCalendarMonth(
      context.env.DB,
      principal.userId,
      monthRaw as string,
    );
    return jsonOk(data);
  } catch (e) {
    if (e instanceof SpendCalendarOverflowError) {
      return new Response(
        JSON.stringify({ error: "該月筆數過多，無法一次載入日曆" }),
        {
          status: 413,
          headers: { "Content-Type": "application/json" },
        },
      );
    }
    throw e;
  }
};
