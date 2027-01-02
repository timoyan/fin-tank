import { authorizeSession, requireSessionCapability } from "#fn/authz";
import { notifyLedgersDirty } from "#fn/ledgerNotify";
import { notifyPersonalDirty } from "#fn/personalNotify";
import { notifyPortfolioBooksDirty } from "#fn/portfolioNotify";
import {
  listFundingBalanceRows,
  reconcileFundingBalancesFromLedger,
  syncPushNeedsBalanceReconcile,
} from "#fn/reconcileFundingBalances";
import {
  computeSyncInvalidate,
  parseSyncDomainVersions,
  personalDomainsFromOutboundChanges,
  type SyncInvalidateScope,
} from "#fn/syncInvalidate";
import { probeCoveredInvalidate } from "#fn/syncInvalidateProbes";
import { applySyncPushChanges } from "#fn/syncPush/applySyncPushChanges";
import {
  filterChangesByScope,
  includesLedgersScope,
  parseSyncScope,
} from "#fn/syncScope";
import type { UserPresenceBinding } from "#fn/userPresence";
import {
  accessibleBookIds,
  accessibleLedgerIds,
} from "../lib/syncPull/accessible";
import {
  getSortKeyForTable,
  parseSyncCursor,
  serializeSyncCursor,
} from "../lib/syncPull/cursor";
import { resolveSyncCursorForRequest } from "../lib/syncPull/resolveCursor";

interface Env {
  DB: D1Database;
  USER_PRESENCE?: UserPresenceBinding;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

type QueryDef = {
  key: string;
  scope: string;
  query: string;
  params: unknown[];
  mapper?: (row: Record<string, unknown>) => Record<string, unknown>;
  sortKeyExpr?: string;
  updatedAtCol?: string;
};

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const { env, request } = context;
  const principal = await requireSessionCapability(
    request,
    env,
    "personal.read",
  );
  if (principal instanceof Response) return principal;
  const userId = principal.userId;

  try {
    const url = new URL(request.url);
    const sinceParam = url.searchParams.get("since");
    const lastSyncTime = sinceParam ? Number.parseInt(sinceParam, 10) : 0;
    const scope = parseSyncScope(url.searchParams.get("scope"));
    const serverTime = Date.now();
    const cursorStr = url.searchParams.get("cursor");

    const queries: QueryDef[] = [];

    // P4＋105–107: covered personal／shared entities are omitted from pull
    // (empty arrays built below, then stripped in 113). Invalidate via EXISTS
    // probes (or full scope set when since === 0). No residual LIMIT dumps.
    let accessibleLedgers: string[] = [];
    let accessibleBooks: string[] = [];

    if (includesLedgersScope(scope)) {
      const ledgerDenied = authorizeSession(principal, "ledger.read");
      if (ledgerDenied) return ledgerDenied;
      accessibleLedgers = await accessibleLedgerIds(env.DB, userId);
      accessibleBooks = await accessibleBookIds(env.DB, userId);
    }

    const LIMIT = 1000;
    let totalFetched = 0;
    let hasMore = false;
    let nextCursor = "";

    const cursor = resolveSyncCursorForRequest(
      parseSyncCursor(cursorStr),
      scope,
      queries.length,
    );
    const startTableIndex = cursor ? cursor.i : 0;

    const data: Record<string, Record<string, unknown>[]> = {
      banks: [],
      fundingLocations: [],
      groups: [],
      categories: [],
      ledgerCategoryTemplates: [],
      transactions: [],
      schedules: [],
      tankTypes: [],
      loans: [],
      loanRatePeriods: [],
      instruments: [],
      positions: [],
      bankBillPayments: [],
      retirementPlans: [],
      retirementExternalAssets: [],
      retirementCashflowEvents: [],
      ledgers: [],
      ledgerCategories: [],
      ledgerExpenses: [],
      ledgerMembers: [],
      ledgerParticipants: [],
      portfolioBooks: [],
      portfolioMembers: [],
      portfolioParticipants: [],
      portfolioCapitalEvents: [],
      portfolioInstruments: [],
      portfolioPositions: [],
      portfolioTrades: [],
    };

    let activeCursor = cursor;

    const hasDataIndexSet = new Set<number>();
    let useProbe = lastSyncTime > 0 && cursor === null && queries.length > 0;

    if (useProbe) {
      try {
        const probeStatements = queries.map((q) => {
          return env.DB.prepare(`${q.query} LIMIT 1`).bind(...q.params);
        });
        const batchResults = await env.DB.batch(probeStatements);
        batchResults.forEach((res, idx) => {
          if (res.results && res.results.length > 0) {
            hasDataIndexSet.add(idx);
          }
        });
      } catch {
        useProbe = false;
      }
    }

    for (let i = startTableIndex; i < queries.length; i++) {
      if (useProbe && !hasDataIndexSet.has(i)) {
        continue;
      }

      const qDef = queries[i];
      const limitToFetch = LIMIT - totalFetched;

      if (limitToFetch <= 0) {
        break;
      }

      const sortKeyExpr = qDef.sortKeyExpr ?? "id";
      const updatedAtCol = qDef.updatedAtCol ?? "updated_at";

      let sql = qDef.query;
      const params = [...qDef.params];

      if (activeCursor && activeCursor.i === i) {
        sql += ` AND ((${updatedAtCol} > ?) OR (${updatedAtCol} = ? AND ${sortKeyExpr} > ?))`;
        params.push(activeCursor.u, activeCursor.u, activeCursor.id);
      }

      sql += ` ORDER BY ${updatedAtCol} ASC, ${sortKeyExpr} ASC LIMIT ${limitToFetch}`;

      const res = await env.DB.prepare(sql)
        .bind(...params)
        .all();
      const rows = res.results || [];

      // Process rows: Map, and filter out soft-deleted data payloads
      const processedRows = rows.map((row) => {
        // T001b: Soft Delete Payload Reduction
        // If a row is deleted, we only return { id, is_deleted, updated_at }.
        // Not all tables have 'id' (e.g., members), but for those, is_deleted is not used in sync queries.
        if (row.is_deleted === 1) {
          return { id: row.id, is_deleted: 1, updated_at: row.updated_at };
        }
        return qDef.mapper ? qDef.mapper(row) : row;
      });

      if (!data[qDef.key]) data[qDef.key] = [];
      data[qDef.key].push(...processedRows);

      totalFetched += rows.length;

      if (rows.length === limitToFetch) {
        hasMore = true;
        const lastRow = rows[rows.length - 1];
        const sortKey = getSortKeyForTable(qDef.key, lastRow);
        nextCursor = serializeSyncCursor({
          v: 2,
          i,
          u: Number(lastRow.updated_at),
          id: sortKey,
          s: scope,
        });
        break;
      }

      activeCursor = null;
    }

    const invalidateScope: SyncInvalidateScope =
      scope === "personal" || scope === "ledgers" || scope === "all"
        ? scope
        : "all";
    const probes =
      lastSyncTime === 0
        ? []
        : await probeCoveredInvalidate({
            db: env.DB,
            userId,
            since: lastSyncTime,
            scope: invalidateScope,
            ledgerIds: accessibleLedgers,
            bookIds: accessibleBooks,
          });
    const clientVersions = parseSyncDomainVersions(
      url.searchParams.get("versions"),
    );
    const { invalidate, versions } = computeSyncInvalidate({
      scope: invalidateScope,
      since: lastSyncTime,
      probes,
      clientVersions,
      healTimestamp: serverTime,
    });

    // 113: omit empty-array entity keys (P4–107 dumps are normally empty).
    const sparseData: Record<string, unknown[]> = {};
    for (const [key, rows] of Object.entries(data)) {
      if (Array.isArray(rows) && rows.length > 0) {
        sparseData[key] = rows;
      }
    }

    return json({
      timestamp: serverTime,
      has_more: hasMore,
      ...(hasMore && { next_cursor: nextCursor }),
      invalidate,
      versions,
      data: sparseData,
    });
  } catch (err) {
    console.error("GET /api/sync failed:", err);
    return json({ error: "sync failed" }, 500);
  }
};

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const { env, request } = context;
  const principal = await requireSessionCapability(
    request,
    env,
    "personal.tx.write",
  );
  if (principal instanceof Response) return principal;
  const userId = principal.userId;

  try {
    const url = new URL(request.url);
    const scope = parseSyncScope(url.searchParams.get("scope"));
    const body = (await request.json()) as {
      changes?: Record<string, unknown>;
    };
    const changes = filterChangesByScope(body.changes || {}, scope);

    const hasSharedChanges =
      (Array.isArray(changes.ledgers) && changes.ledgers.length > 0) ||
      (Array.isArray(changes.ledgerCategories) &&
        changes.ledgerCategories.length > 0) ||
      (Array.isArray(changes.ledgerExpenses) &&
        changes.ledgerExpenses.length > 0) ||
      (Array.isArray(changes.portfolioBooks) &&
        changes.portfolioBooks.length > 0) ||
      (Array.isArray(changes.portfolioInstruments) &&
        changes.portfolioInstruments.length > 0) ||
      (Array.isArray(changes.portfolioPositions) &&
        changes.portfolioPositions.length > 0) ||
      (Array.isArray(changes.portfolioTrades) &&
        changes.portfolioTrades.length > 0) ||
      (Array.isArray(changes.portfolioCapitalEvents) &&
        changes.portfolioCapitalEvents.length > 0);
    if (hasSharedChanges) {
      const sharedDenied = authorizeSession(principal, "shared.write");
      if (sharedDenied) return sharedDenied;
    }

    const {
      statements,
      processedCount,
      dirtyLedgerIds,
      dirtyBookIds,
      rejected,
      skippedRows,
    } = await applySyncPushChanges(env.DB, userId, changes);

    // ledger_members / ledger_invites / ledger_participants / portfolio_members / portfolio_participants are server-authoritative; ignore client push

    if (statements.length > 0) {
      await env.DB.batch(statements);
    }

    // 089/096: LWW can land a wrong client `balance`; rebuild from D1 ledger.
    // Return full balance snap so client store is not stuck on a newer wrong LWW row
    // (pull watermark can skip the reconcile write).
    let funding_locations_balances:
      | Array<{ id: string; balance: number; updated_at: number }>
      | undefined;
    if (syncPushNeedsBalanceReconcile(changes)) {
      await reconcileFundingBalancesFromLedger(env.DB, userId);
      funding_locations_balances = await listFundingBalanceRows(env.DB, userId);
    }

    const notifyJobs: Promise<void>[] = [];
    if (dirtyLedgerIds.size > 0) {
      notifyJobs.push(notifyLedgersDirty(env, dirtyLedgerIds));
    }
    if (dirtyBookIds.size > 0) {
      notifyJobs.push(notifyPortfolioBooksDirty(env, dirtyBookIds));
    }
    const personalDomains = personalDomainsFromOutboundChanges(
      changes as Record<string, readonly unknown[]>,
    );
    if (personalDomains.length > 0 && processedCount > 0) {
      notifyJobs.push(notifyPersonalDirty(env, userId, personalDomains));
    }
    if (notifyJobs.length > 0) {
      const notifyPromise = Promise.all(notifyJobs).then(() => undefined);
      if (typeof context.waitUntil === "function") {
        context.waitUntil(notifyPromise);
      } else {
        await notifyPromise;
      }
    }

    return json({
      success: true,
      processed_count: processedCount,
      rejected,
      server_timestamp: Date.now(),
      ...(funding_locations_balances ? { funding_locations_balances } : {}),
      ...(skippedRows > 0 ? { meta: { skipped_rows: skippedRows } } : {}),
    });
  } catch (err) {
    console.error("POST /api/sync failed:", err);
    return json({ error: "sync failed" }, 500);
  }
};
