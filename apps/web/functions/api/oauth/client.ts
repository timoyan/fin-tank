import { jsonError, jsonOk } from "#fn/auth";
import { requireSessionCapability } from "#fn/authz";
import { parseResourceConstraints } from "#fn/oauth/constraints";
import { parseScopes } from "#fn/oauth/scopes";
import { getActiveGrant, getClient } from "#fn/oauth/store";

interface Env {
  DB: D1Database;
}

/** Session-gated client metadata + existing grant + selectable resources for consent UI. */
export const onRequestGet: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const principal = await requireSessionCapability(
    request,
    env,
    "account.session",
  );
  if (principal instanceof Response) return principal;

  const clientId = new URL(request.url).searchParams.get("client_id")?.trim();
  if (!clientId) return jsonError("client_id required", 400);
  const client = await getClient(env.DB, clientId);
  if (!client?.is_active) return jsonError("Unknown client", 404);

  const [existing, fundingRes, ledgersRes, portfolioBooksRes] =
    await Promise.all([
      getActiveGrant(env.DB, principal.userId, clientId),
      env.DB.prepare(
        `SELECT f.id, f.name, f.kind, f.currency, b.name AS bank_name
         FROM funding_locations f
         LEFT JOIN banks b
           ON b.user_id = f.user_id AND b.id = f.bank_id AND b.is_deleted = 0
         WHERE f.user_id = ? AND f.is_deleted = 0
         ORDER BY COALESCE(b.name, '') COLLATE NOCASE, f.name COLLATE NOCASE`,
      )
        .bind(principal.userId)
        .all<{
          id: string;
          name: string;
          kind: string;
          currency: string | null;
          bank_name: string | null;
        }>(),
      env.DB.prepare(
        `SELECT DISTINCT l.id, l.name,
                CASE
                  WHEN l.user_id = ? THEN 'owner'
                  ELSE COALESCE(m.role, 'viewer')
                END AS role
         FROM ledgers l
         LEFT JOIN ledger_members m
           ON m.ledger_id = l.id AND m.user_id = ?
         WHERE l.is_deleted = 0
           AND (l.user_id = ? OR m.user_id IS NOT NULL)
         ORDER BY l.name COLLATE NOCASE`,
      )
        .bind(principal.userId, principal.userId, principal.userId)
        .all<{ id: string; name: string; role: string }>(),
      env.DB.prepare(
        `SELECT DISTINCT b.id, b.name, b.allow_mcp_access,
                CASE
                  WHEN b.user_id = ? THEN 'owner'
                  ELSE COALESCE(m.role, 'viewer')
                END AS role
         FROM portfolio_books b
         LEFT JOIN portfolio_members m
           ON m.book_id = b.id AND m.user_id = ?
         WHERE b.is_deleted = 0
           AND (b.user_id = ? OR m.user_id IS NOT NULL)
         ORDER BY b.name COLLATE NOCASE`,
      )
        .bind(principal.userId, principal.userId, principal.userId)
        .all<{
          id: string;
          name: string;
          role: string;
          allow_mcp_access: number;
        }>(),
    ]);

  return jsonOk({
    client_id: client.client_id,
    name: client.name,
    existing_grant: existing
      ? {
          id: existing.id,
          scopes: parseScopes(existing.scopes),
          resource_constraints: parseResourceConstraints(
            existing.resource_constraints,
          ),
        }
      : null,
    available_resources: {
      funding_locations: fundingRes.results ?? [],
      shared_ledgers: ledgersRes.results ?? [],
      shared_portfolio_books: portfolioBooksRes.results ?? [],
    },
  });
};
