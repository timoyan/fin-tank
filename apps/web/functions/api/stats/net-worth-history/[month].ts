import { jsonOk } from "#fn/auth";
import { requireSessionCapability } from "#fn/authz";
import {
  deleteNetWorthSnapshot,
  isFutureYearMonth,
  isValidYearMonth,
  upsertManualNetWorthSnapshot,
  validateSnapshotInput,
} from "#fn/mcp/netWorthHistory";

interface Env {
  DB: D1Database;
}

function jsonError(error: string, status: number): Response {
  return new Response(JSON.stringify({ error }), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function readMonthParam(params: Record<string, string | string[]>): string {
  const raw = params.month;
  if (typeof raw !== "string") return "";
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

/**
 * PUT /api/stats/net-worth-history/:month — manual upsert snapshot (source = 'manual').
 */
export const onRequestPut: PagesFunction<Env> = async (context) => {
  const principal = await requireSessionCapability(
    context.request,
    context.env,
    "portfolio.read",
  );
  if (principal instanceof Response) return principal;

  const month = readMonthParam(context.params);
  if (!isValidYearMonth(month)) {
    return jsonError("月份格式須為合法的 YYYY-MM（1970-01 至 2100-12）", 400);
  }
  const nowMs = Date.now();
  if (isFutureYearMonth(month, nowMs)) {
    return jsonError("不可建立或編輯未來月份快照", 400);
  }

  let body: unknown;
  try {
    body = await context.request.json();
  } catch {
    return jsonError("請求內容須為合法 JSON", 400);
  }

  const parsed = validateSnapshotInput(body);
  if (!parsed.ok) {
    return jsonError(parsed.error, 400);
  }

  const snapshot = await upsertManualNetWorthSnapshot(
    context.env.DB,
    principal.userId,
    month,
    parsed.value,
    nowMs,
  );
  return jsonOk({ snapshot });
};

/**
 * DELETE /api/stats/net-worth-history/:month — delete snapshot owned by current user.
 */
export const onRequestDelete: PagesFunction<Env> = async (context) => {
  const principal = await requireSessionCapability(
    context.request,
    context.env,
    "portfolio.read",
  );
  if (principal instanceof Response) return principal;

  const month = readMonthParam(context.params);
  if (!isValidYearMonth(month)) {
    return jsonError("月份格式須為合法的 YYYY-MM（1970-01 至 2100-12）", 400);
  }

  const deleted = await deleteNetWorthSnapshot(
    context.env.DB,
    principal.userId,
    month,
  );
  if (!deleted) {
    return jsonError("找不到該月份快照", 404);
  }
  return jsonOk({ ok: true });
};
