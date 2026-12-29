import { jsonOk } from "#fn/auth";
import { requireSessionCapability } from "#fn/authz";
import {
  listNetWorthSnapshots,
  refreshCurrentNetWorthSnapshot,
} from "#fn/mcp/netWorthHistory";
import { currentTaipeiMonth } from "#fn/mcp/projections";

interface Env {
  DB: D1Database;
}

/**
 * GET /api/stats/net-worth-history — strictly pure read of stored snapshots ordered ASC.
 * Monthly auto-archiving runs via POST /api/internal/cron/net-worth-snapshot;
 * manual current-month capture runs via POST /api/stats/net-worth-history.
 */
export const onRequestGet: PagesFunction<Env> = async (context) => {
  const principal = await requireSessionCapability(
    context.request,
    context.env,
    "portfolio.read",
  );
  if (principal instanceof Response) return principal;

  const snapshots = await listNetWorthSnapshots(
    context.env.DB,
    principal.userId,
  );
  return jsonOk({
    current_month: currentTaipeiMonth(),
    snapshots,
  });
};

/**
 * POST /api/stats/net-worth-history — force refresh/capture current Taipei month snapshot.
 * Overwrites existing row (including 'manual') and sets source = 'auto'.
 */
export const onRequestPost: PagesFunction<Env> = async (context) => {
  const principal = await requireSessionCapability(
    context.request,
    context.env,
    "portfolio.read",
  );
  if (principal instanceof Response) return principal;

  const data = await refreshCurrentNetWorthSnapshot(
    context.env.DB,
    principal.userId,
    Date.now(),
  );
  return jsonOk(data);
};
