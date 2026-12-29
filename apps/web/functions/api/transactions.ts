import { jsonOk } from "#fn/auth";
import { requireSessionCapability } from "#fn/authz";
import {
  listTransactions,
  parseExcludeBuySell,
} from "#fn/mcp/transactionsList";

interface Env {
  DB: D1Database;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function optionalDate(raw: string | null): string | undefined {
  if (raw == null || raw === "") return undefined;
  return DATE_RE.test(raw) ? raw : undefined;
}

/**
 * GET /api/transactions — filtered personal list (sync unchanged).
 * Query: from, to, category_id, funding_id, position_id, limit, cursor, exclude_buy_sell
 */
export const onRequestGet: PagesFunction<Env> = async (context) => {
  const principal = await requireSessionCapability(
    context.request,
    context.env,
    "personal.read",
  );
  if (principal instanceof Response) return principal;

  const url = new URL(context.request.url);
  const from = optionalDate(url.searchParams.get("from"));
  const to = optionalDate(url.searchParams.get("to"));
  if (url.searchParams.get("from") && !from) {
    return new Response(JSON.stringify({ error: "from 須為 YYYY-MM-DD" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }
  if (url.searchParams.get("to") && !to) {
    return new Response(JSON.stringify({ error: "to 須為 YYYY-MM-DD" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const category_id = url.searchParams.get("category_id") || undefined;
  const funding_id = url.searchParams.get("funding_id") || undefined;
  const position_id = url.searchParams.get("position_id") || undefined;
  const cursor = url.searchParams.get("cursor") || undefined;
  const limitRaw = url.searchParams.get("limit");
  const limit = limitRaw != null ? Number(limitRaw) : undefined;
  const exclude_buy_sell = position_id
    ? false
    : parseExcludeBuySell(url.searchParams.get("exclude_buy_sell"));

  const data = await listTransactions(context.env.DB, principal.userId, {
    from,
    to,
    category_id: category_id || undefined,
    funding_id: funding_id || undefined,
    position_id: position_id || undefined,
    cursor: cursor || undefined,
    limit,
    exclude_buy_sell,
  });

  return jsonOk(data);
};
