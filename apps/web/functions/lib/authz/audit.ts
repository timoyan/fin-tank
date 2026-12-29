/**
 * Best-effort authorization audit event writer (156-agent-grant-hardening).
 * Mirrors `#fn/authn/audit.ts`: logs all denials and all `oauth_grant` write
 * decisions, while skipping routine allowed reads to avoid D1 bloat.
 */

import type { Capability } from "./capabilities";
import type {
  AuthorizationDecision,
  AuthzDenyReason,
  Principal,
} from "./types";

export const AUTHZ_AUDIT_RETENTION_MS = 90 * 24 * 60 * 60 * 1000;

export type AuthzAuditResourceType =
  "personal" | "ledger" | "portfolio_book" | "account" | "capability_only";

export type RecordAuthzAuditEventInput = {
  userId: string;
  principalKind: Principal["kind"];
  grantId?: string | null;
  capability: Capability;
  resourceType: AuthzAuditResourceType;
  resourceId?: string | null;
  decision: "allow" | "deny";
  reason?: AuthzDenyReason | null;
  now?: number;
};

export type AuthzAuditEventView = {
  id: string;
  principal_kind: Principal["kind"];
  grant_id: string | null;
  client_name: string | null;
  grant_revoked: boolean | null;
  capability: Capability;
  resource_type: AuthzAuditResourceType;
  resource_id: string | null;
  resource_label: string | null;
  decision: "allow" | "deny";
  reason: AuthzDenyReason | null;
  created_at: number;
};

export type ListAuthzAuditEventsOptions = {
  decision?: "allow" | "deny";
  grantId?: string;
  limit?: number;
};

type AuthzAuditEventRow = {
  id: string;
  principal_kind: Principal["kind"];
  grant_id: string | null;
  capability: Capability;
  resource_type: AuthzAuditResourceType;
  resource_id: string | null;
  decision: "allow" | "deny";
  reason: AuthzDenyReason | null;
  created_at: number;
};

const ENRICH_CHUNK_SIZE = 80;

function placeholdersFor(count: number): string {
  return Array.from({ length: count }, () => "?").join(",");
}

function chunkIds(ids: string[], size = ENRICH_CHUNK_SIZE): string[][] {
  const chunks: string[][] = [];
  for (let i = 0; i < ids.length; i += size) {
    chunks.push(ids.slice(i, i + size));
  }
  return chunks;
}

export async function listAuthzAuditEvents(
  db: D1Database,
  userId: string,
  options?: ListAuthzAuditEventsOptions,
): Promise<AuthzAuditEventView[]> {
  const rawLimit = options?.limit;
  const limit =
    typeof rawLimit === "number" && Number.isFinite(rawLimit)
      ? Math.min(100, Math.max(1, Math.trunc(rawLimit)))
      : 50;

  const clauses: string[] = ["user_id = ?"];
  const params: Array<string | number> = [userId];

  if (options?.decision === "allow" || options?.decision === "deny") {
    clauses.push("decision = ?");
    params.push(options.decision);
  }
  const grantId = options?.grantId?.trim();
  if (grantId) {
    clauses.push("grant_id = ?");
    params.push(grantId);
  }
  params.push(limit);

  const res = await db
    .prepare(
      `SELECT id, principal_kind, grant_id, capability,
              resource_type, resource_id, decision, reason, created_at
       FROM authz_audit_events
       WHERE ${clauses.join(" AND ")}
       ORDER BY created_at DESC
       LIMIT ?`,
    )
    .bind(...params)
    .all<AuthzAuditEventRow>();

  const rows = res.results ?? [];
  if (rows.length === 0) return [];

  const grantIds = new Set<string>();
  const ledgerIds = new Set<string>();
  const portfolioBookIds = new Set<string>();
  const personalFundingIds = new Set<string>();

  for (const row of rows) {
    if (row.grant_id) grantIds.add(row.grant_id);
    if (!row.resource_id) continue;
    if (row.resource_type === "ledger") {
      ledgerIds.add(row.resource_id);
    } else if (row.resource_type === "portfolio_book") {
      portfolioBookIds.add(row.resource_id);
    } else if (row.resource_type === "personal") {
      personalFundingIds.add(row.resource_id);
    }
  }

  const grantInfoMap = new Map<
    string,
    { clientName: string | null; revoked: boolean }
  >();
  const ledgerLabelMap = new Map<string, string>();
  const portfolioBookLabelMap = new Map<string, string>();
  const personalLabelMap = new Map<string, string>();

  const enrichQueries: Promise<void>[] = [];

  for (const chunk of chunkIds([...grantIds])) {
    enrichQueries.push(
      db
        .prepare(
          `SELECT g.id, c.name AS client_name, g.revoked_at
           FROM oauth_grants g
           LEFT JOIN oauth_clients c ON c.client_id = g.client_id
           WHERE g.user_id = ? AND g.id IN (${placeholdersFor(chunk.length)})`,
        )
        .bind(userId, ...chunk)
        .all<{
          id: string;
          client_name: string | null;
          revoked_at: number | null;
        }>()
        .then((qRes) => {
          for (const g of qRes.results ?? []) {
            grantInfoMap.set(g.id, {
              clientName: g.client_name ?? null,
              revoked: g.revoked_at !== null,
            });
          }
        }),
    );
  }

  for (const chunk of chunkIds([...ledgerIds])) {
    enrichQueries.push(
      db
        .prepare(
          `SELECT l.id, l.name
           FROM ledgers l
           WHERE l.is_deleted = 0
             AND (
               l.user_id = ?
               OR EXISTS (
                 SELECT 1 FROM ledger_members m
                 WHERE m.ledger_id = l.id AND m.user_id = ?
               )
             )
             AND l.id IN (${placeholdersFor(chunk.length)})`,
        )
        .bind(userId, userId, ...chunk)
        .all<{ id: string; name: string }>()
        .then((qRes) => {
          for (const item of qRes.results ?? []) {
            ledgerLabelMap.set(item.id, item.name);
          }
        }),
    );
  }

  for (const chunk of chunkIds([...portfolioBookIds])) {
    enrichQueries.push(
      db
        .prepare(
          `SELECT b.id, b.name
           FROM portfolio_books b
           WHERE b.is_deleted = 0
             AND (
               b.user_id = ?
               OR EXISTS (
                 SELECT 1 FROM portfolio_members m
                 WHERE m.book_id = b.id AND m.user_id = ?
               )
             )
             AND b.id IN (${placeholdersFor(chunk.length)})`,
        )
        .bind(userId, userId, ...chunk)
        .all<{ id: string; name: string }>()
        .then((qRes) => {
          for (const item of qRes.results ?? []) {
            portfolioBookLabelMap.set(item.id, item.name);
          }
        }),
    );
  }

  for (const chunk of chunkIds([...personalFundingIds])) {
    enrichQueries.push(
      db
        .prepare(
          `SELECT id, name
           FROM funding_locations
           WHERE user_id = ? AND is_deleted = 0 AND id IN (${placeholdersFor(chunk.length)})`,
        )
        .bind(userId, ...chunk)
        .all<{ id: string; name: string }>()
        .then((qRes) => {
          for (const item of qRes.results ?? []) {
            personalLabelMap.set(item.id, item.name);
          }
        }),
    );
  }

  if (enrichQueries.length > 0) {
    await Promise.all(enrichQueries);
  }

  return rows.map((row) => {
    const grantInfo = row.grant_id ? grantInfoMap.get(row.grant_id) : undefined;
    let resourceLabel: string | null = null;
    if (row.resource_id) {
      if (row.resource_type === "ledger") {
        resourceLabel = ledgerLabelMap.get(row.resource_id) ?? null;
      } else if (row.resource_type === "portfolio_book") {
        resourceLabel = portfolioBookLabelMap.get(row.resource_id) ?? null;
      } else if (row.resource_type === "personal") {
        resourceLabel = personalLabelMap.get(row.resource_id) ?? null;
      }
    }

    return {
      id: row.id,
      principal_kind: row.principal_kind,
      grant_id: row.grant_id,
      client_name: grantInfo?.clientName ?? null,
      grant_revoked: grantInfo ? grantInfo.revoked : null,
      capability: row.capability,
      resource_type: row.resource_type,
      resource_id: row.resource_id,
      resource_label: resourceLabel,
      decision: row.decision,
      reason: row.reason,
      created_at: row.created_at,
    };
  });
}

const WRITE_CAPABILITIES = new Set<Capability>([
  "personal.tx.write",
  "personal.tx.update",
  "personal.categories.write",
  "ledger.expense.write",
  "shared.write",
  "shared.invite.manage",
]);

function newAuthzAuditId(): string {
  return `aza_${crypto.randomUUID()}`;
}

/**
 * Policy filter for `authz_audit_events`:
 * - Always log denials (`!decision.allow`).
 * - Always log `oauth_grant` write decisions (allow & deny).
 * - Skip allowed routine reads.
 */
export function shouldAuditAuthzDecision(
  principal: Pick<Principal, "kind">,
  capability: Capability,
  decision: AuthorizationDecision,
): boolean {
  if (!decision.allow) return true;
  return principal.kind === "oauth_grant" && WRITE_CAPABILITIES.has(capability);
}

/**
 * Best-effort audit write. Never throws so a transient DB error cannot break
 * active authorization or request availability.
 */
export async function recordAuthzAuditEvent(
  db: D1Database,
  input: RecordAuthzAuditEventInput,
): Promise<void> {
  const now = input.now ?? Date.now();
  const id = newAuthzAuditId();
  const grantId = input.grantId ?? null;
  const resourceId = input.resourceId ?? null;
  const reason = input.decision === "deny" ? (input.reason ?? null) : null;

  try {
    await db
      .prepare(
        `INSERT INTO authz_audit_events (
          id, user_id, principal_kind, grant_id, capability,
          resource_type, resource_id, decision, reason, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        id,
        input.userId,
        input.principalKind,
        grantId,
        input.capability,
        input.resourceType,
        resourceId,
        input.decision,
        reason,
        now,
      )
      .run();

    // Opportunistic retention cleanup (~2% of writes).
    if (Math.random() < 0.02) {
      await db
        .prepare("DELETE FROM authz_audit_events WHERE created_at < ?")
        .bind(now - AUTHZ_AUDIT_RETENTION_MS)
        .run();
    }
  } catch (err) {
    console.warn("authz audit event write failed", input.capability, err);
  }
}
