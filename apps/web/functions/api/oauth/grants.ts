import { jsonOk } from "#fn/auth";
import { requireSessionCapability } from "#fn/authz";
import { parseResourceConstraints } from "#fn/oauth/constraints";
import { parseScopes } from "#fn/oauth/scopes";
import { listActiveGrantsForUser } from "#fn/oauth/store";

interface Env {
  DB: D1Database;
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const principal = await requireSessionCapability(
    request,
    env,
    "agent.grant.manage",
  );
  if (principal instanceof Response) return principal;

  const grants = await listActiveGrantsForUser(env.DB, principal.userId);
  const parsed = grants.map((g) => ({
    grant: g,
    constraints: parseResourceConstraints(g.resource_constraints),
  }));

  const ledgerIdSet = new Set<string>();
  const fundingIdSet = new Set<string>();
  const portfolioBookIdSet = new Set<string>();
  for (const item of parsed) {
    for (const id of item.constraints?.ledgerIds ?? []) ledgerIdSet.add(id);
    for (const id of item.constraints?.fundingIds ?? []) fundingIdSet.add(id);
    for (const id of item.constraints?.portfolioBookIds ?? [])
      portfolioBookIdSet.add(id);
  }

  const ledgerNameMap = new Map<string, string>();
  const fundingNameMap = new Map<string, string>();
  const portfolioBookNameMap = new Map<string, string>();

  const queries: Promise<void>[] = [];
  if (ledgerIdSet.size > 0) {
    const ids = [...ledgerIdSet];
    const placeholders = ids.map(() => "?").join(",");
    queries.push(
      env.DB.prepare(
        `SELECT id, name FROM ledgers
         WHERE id IN (${placeholders})
           AND is_deleted = 0
           AND (
             user_id = ?
             OR EXISTS (
               SELECT 1 FROM ledger_members m
               WHERE m.ledger_id = ledgers.id AND m.user_id = ?
             )
           )`,
      )
        .bind(...ids, principal.userId, principal.userId)
        .all<{ id: string; name: string }>()
        .then((res) => {
          for (const row of res.results ?? []) {
            ledgerNameMap.set(row.id, row.name);
          }
        }),
    );
  }
  if (fundingIdSet.size > 0) {
    const ids = [...fundingIdSet];
    const placeholders = ids.map(() => "?").join(",");
    queries.push(
      env.DB.prepare(
        `SELECT id, name FROM funding_locations WHERE user_id = ? AND id IN (${placeholders}) AND is_deleted = 0`,
      )
        .bind(principal.userId, ...ids)
        .all<{ id: string; name: string }>()
        .then((res) => {
          for (const row of res.results ?? []) {
            fundingNameMap.set(row.id, row.name);
          }
        }),
    );
  }
  if (portfolioBookIdSet.size > 0) {
    const ids = [...portfolioBookIdSet];
    const placeholders = ids.map(() => "?").join(",");
    queries.push(
      env.DB.prepare(
        `SELECT b.id, b.name FROM portfolio_books b
         WHERE b.id IN (${placeholders})
           AND b.is_deleted = 0
           AND (
             b.user_id = ?
             OR EXISTS (
               SELECT 1 FROM portfolio_members m
               WHERE m.book_id = b.id AND m.user_id = ?
             )
           )`,
      )
        .bind(...ids, principal.userId, principal.userId)
        .all<{ id: string; name: string }>()
        .then((res) => {
          for (const row of res.results ?? []) {
            portfolioBookNameMap.set(row.id, row.name);
          }
        }),
    );
  }
  if (queries.length > 0) {
    await Promise.all(queries);
  }

  return jsonOk({
    grants: parsed.map(({ grant: g, constraints }) => ({
      id: g.id,
      client_id: g.client_id,
      client_name: g.client_name,
      scopes: parseScopes(g.scopes),
      resource_constraints: constraints,
      constraint_labels: constraints
        ? {
            ledgers: (constraints.ledgerIds ?? []).map((id) => ({
              id,
              name: ledgerNameMap.get(id) ?? id,
            })),
            fundings: (constraints.fundingIds ?? []).map((id) => ({
              id,
              name: fundingNameMap.get(id) ?? id,
            })),
            portfolio_books: (constraints.portfolioBookIds ?? []).map((id) => ({
              id,
              name: portfolioBookNameMap.get(id) ?? id,
            })),
          }
        : null,
      created_at: g.created_at,
    })),
  });
};
