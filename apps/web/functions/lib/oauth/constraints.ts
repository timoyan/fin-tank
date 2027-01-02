/** Parsing, normalization, and ownership validation for OAuth grant resource_constraints. */

import type { GrantResourceConstraints } from "#fn/authz/types";

export type ResourceConstraintsParseResult =
  | { ok: true; value: GrantResourceConstraints | null }
  | { ok: false; error: string };

function normalizeIdArray(raw: unknown): string[] | null {
  if (!Array.isArray(raw)) return null;
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== "string") return null;
    const trimmed = item.trim();
    if (!trimmed) return null;
    if (!seen.has(trimmed)) {
      seen.add(trimmed);
      out.push(trimmed);
    }
  }
  return out;
}

/**
 * Normalize an untrusted JSON value into `GrantResourceConstraints | null`.
 * - `null` / `undefined` → `null` (unrestricted).
 * - Unknown keys are rejected.
 * - Explicit empty arrays (`[]`) are preserved (zero resources permitted).
 * - If no constraint keys are present, normalizes to `null`.
 */
export function normalizeResourceConstraints(
  input: unknown,
): ResourceConstraintsParseResult {
  if (input === null || input === undefined) {
    return { ok: true, value: null };
  }
  if (typeof input !== "object" || Array.isArray(input)) {
    return { ok: false, error: "Invalid resource_constraints" };
  }

  const record = input as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    if (
      key !== "ledgerIds" &&
      key !== "fundingIds" &&
      key !== "portfolioBookIds"
    ) {
      return { ok: false, error: "Invalid resource_constraints" };
    }
  }

  const out: {
    ledgerIds?: string[];
    fundingIds?: string[];
    portfolioBookIds?: string[];
  } = {};

  if ("ledgerIds" in record && record.ledgerIds !== undefined) {
    const ledgerIds = normalizeIdArray(record.ledgerIds);
    if (ledgerIds === null) {
      return { ok: false, error: "Invalid resource_constraints" };
    }
    out.ledgerIds = ledgerIds;
  }

  if ("fundingIds" in record && record.fundingIds !== undefined) {
    const fundingIds = normalizeIdArray(record.fundingIds);
    if (fundingIds === null) {
      return { ok: false, error: "Invalid resource_constraints" };
    }
    out.fundingIds = fundingIds;
  }

  if ("portfolioBookIds" in record && record.portfolioBookIds !== undefined) {
    const portfolioBookIds = normalizeIdArray(record.portfolioBookIds);
    if (portfolioBookIds === null) {
      return { ok: false, error: "Invalid resource_constraints" };
    }
    out.portfolioBookIds = portfolioBookIds;
  }

  if (
    out.ledgerIds === undefined &&
    out.fundingIds === undefined &&
    out.portfolioBookIds === undefined
  ) {
    return { ok: true, value: null };
  }

  return { ok: true, value: out };
}

/** Parse persisted JSON from `oauth_grants.resource_constraints`. */
export function parseResourceConstraints(
  raw: string | null | undefined,
): GrantResourceConstraints | null {
  if (!raw || typeof raw !== "string") return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    const normalized = normalizeResourceConstraints(parsed);
    return normalized.ok ? normalized.value : null;
  } catch {
    return null;
  }
}

/** Serialize normalized constraints for D1 persistence (`null` when unrestricted). */
export function serializeResourceConstraints(
  value: GrantResourceConstraints | null | undefined,
): string | null {
  if (!value) return null;
  const normalized = normalizeResourceConstraints(value);
  if (!normalized.ok || !normalized.value) return null;
  return JSON.stringify(normalized.value);
}

/**
 * Validate `resource_constraints` shape and verify every referenced `fundingId`
 * is owned by `userId` and every `ledgerId` is accessible to `userId`.
 */
export async function validateResourceConstraintsForUser(
  db: D1Database,
  userId: string,
  raw: unknown,
): Promise<ResourceConstraintsParseResult> {
  const normalized = normalizeResourceConstraints(raw);
  if (!normalized.ok || !normalized.value) return normalized;

  const { fundingIds, ledgerIds, portfolioBookIds } = normalized.value;

  if (fundingIds && fundingIds.length > 0) {
    const placeholders = fundingIds.map(() => "?").join(",");
    const res = await db
      .prepare(
        `SELECT id FROM funding_locations
         WHERE user_id = ? AND is_deleted = 0 AND id IN (${placeholders})`,
      )
      .bind(userId, ...fundingIds)
      .all<{ id: string }>();
    const found = new Set((res.results ?? []).map((r) => r.id));
    if (found.size !== fundingIds.length) {
      return { ok: false, error: "Invalid resource_constraints" };
    }
  }

  if (ledgerIds && ledgerIds.length > 0) {
    const placeholders = ledgerIds.map(() => "?").join(",");
    const res = await db
      .prepare(
        `SELECT DISTINCT l.id
         FROM ledgers l
         WHERE l.is_deleted = 0
           AND l.id IN (${placeholders})
           AND (
             l.user_id = ?
             OR EXISTS (
               SELECT 1 FROM ledger_members m
               WHERE m.ledger_id = l.id AND m.user_id = ?
             )
           )`,
      )
      .bind(...ledgerIds, userId, userId)
      .all<{ id: string }>();
    const found = new Set((res.results ?? []).map((r) => r.id));
    if (found.size !== ledgerIds.length) {
      return { ok: false, error: "Invalid resource_constraints" };
    }
  }

  if (portfolioBookIds && portfolioBookIds.length > 0) {
    const placeholders = portfolioBookIds.map(() => "?").join(",");
    const res = await db
      .prepare(
        `SELECT DISTINCT b.id
         FROM portfolio_books b
         WHERE b.is_deleted = 0
           AND b.id IN (${placeholders})
           AND (
             b.user_id = ?
             OR EXISTS (
               SELECT 1 FROM portfolio_members m
               WHERE m.book_id = b.id AND m.user_id = ?
             )
           )`,
      )
      .bind(...portfolioBookIds, userId, userId)
      .all<{ id: string }>();
    const found = new Set((res.results ?? []).map((r) => r.id));
    if (found.size !== portfolioBookIds.length) {
      return { ok: false, error: "Invalid resource_constraints" };
    }
  }

  return normalized;
}
