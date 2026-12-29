/**
 * MCP list_transactions with opaque cursor pagination.
 */
import { type OAuthGrantPrincipal, recordAuthzAuditEvent } from "#fn/authz";

export type TransactionListItem = {
  id: string;
  date: string;
  amount: number;
  currency: string;
  exchange_rate: number;
  category_id: string | null;
  category_name: string | null;
  source_funding_id: string;
  dest_funding_id: string | null;
  description: string | null;
  kind: string;
  updated_at: number;
  position_id?: string | null;
  quantity?: number | null;
  is_deleted?: number;
};

export type ListTransactionsInput = {
  from?: string;
  to?: string;
  funding_id?: string;
  category_id?: string;
  /** Position trade history — includes tombstones and invest fields */
  position_id?: string;
  limit?: number;
  cursor?: string;
  /** Personal UI list: omit investment principal buy/sell rows */
  exclude_buy_sell?: boolean;
  /** Include soft-deleted rows（implied when position_id is set） */
  include_deleted?: boolean;
  /** Optional grant resource constraint restricting visible funding_locations. */
  allowedFundingIds?: readonly string[];
};

export type ListTransactionsResult = {
  items: TransactionListItem[];
  next_cursor?: string;
  /** Matching row count for current filters (first page only; no cursor). */
  total?: number;
};

type CursorPayload = {
  id: string;
  /** Keyset when browsing without date range */
  updated_at?: number;
  /** Keyset when browsing with from/to (date DESC） */
  date?: string;
};

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if (b === undefined) continue;
    binary += String.fromCharCode(b);
  }
  const b64 =
    typeof btoa === "function"
      ? btoa(binary)
      : Buffer.from(bytes).toString("base64");
  return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function base64UrlToBytes(s: string): Uint8Array {
  const pad = s.length % 4 === 0 ? "" : "=".repeat(4 - (s.length % 4));
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/") + pad;
  if (typeof atob === "function") {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  return new Uint8Array(Buffer.from(b64, "base64"));
}

export function encodeListCursor(payload: CursorPayload): string {
  const json = JSON.stringify(payload);
  return bytesToBase64Url(new TextEncoder().encode(json));
}

export function decodeListCursor(raw: string): CursorPayload | null {
  try {
    const json = new TextDecoder().decode(base64UrlToBytes(raw));
    const parsed = JSON.parse(json) as CursorPayload;
    if (typeof parsed?.id !== "string" || !parsed.id) return null;
    const hasDate = typeof parsed.date === "string" && parsed.date.length > 0;
    const hasUpdated =
      typeof parsed.updated_at === "number" &&
      Number.isFinite(parsed.updated_at);
    if (!hasDate && !hasUpdated) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clampListLimit(limit: number | undefined): number {
  if (limit == null || !Number.isFinite(limit)) return 50;
  return Math.min(100, Math.max(1, Math.floor(limit)));
}

/** Default true (090 personal list). Pass 0/false/no to include buy/sell. */
export function parseExcludeBuySell(raw: string | null | undefined): boolean {
  if (raw == null || raw === "") return true;
  const v = raw.trim().toLowerCase();
  if (v === "0" || v === "false" || v === "no") return false;
  return true;
}

export async function listTransactions(
  db: D1Database,
  userId: string,
  input: ListTransactionsInput = {},
): Promise<ListTransactionsResult> {
  const limit = clampListLimit(input.limit);
  const cursor = input.cursor ? decodeListCursor(input.cursor) : null;
  const positionId = input.position_id?.trim() || undefined;
  const includeDeleted = Boolean(input.include_deleted || positionId);
  // Position history needs buy/sell; ignore exclude_buy_sell when scoped.
  const excludeBuySell = positionId ? false : Boolean(input.exclude_buy_sell);
  // Date-range browsing stays ordered by date across pages (cursor must match).
  const byDate = Boolean(input.from || input.to);

  const allowedFundingIds = input.allowedFundingIds;
  if (allowedFundingIds !== undefined) {
    if (allowedFundingIds.length === 0) {
      return { items: [], total: 0 };
    }
    if (input.funding_id && !allowedFundingIds.includes(input.funding_id)) {
      return { items: [], total: 0 };
    }
  }

  const clauses: string[] = ["t.user_id = ?"];
  const binds: unknown[] = [userId];
  if (!includeDeleted) {
    clauses.push("t.is_deleted = 0");
  }
  if (allowedFundingIds !== undefined) {
    const placeholders = allowedFundingIds.map(() => "?").join(",");
    clauses.push(
      `(t.source_funding_id IN (${placeholders}) OR t.dest_funding_id IN (${placeholders}))`,
    );
    binds.push(...allowedFundingIds, ...allowedFundingIds);
  }

  if (input.from) {
    clauses.push("t.date >= ?");
    binds.push(input.from);
  }
  if (input.to) {
    clauses.push("t.date <= ?");
    binds.push(input.to);
  }
  if (input.funding_id) {
    clauses.push("(t.source_funding_id = ? OR t.dest_funding_id = ?)");
    binds.push(input.funding_id, input.funding_id);
  }
  if (input.category_id) {
    clauses.push("t.category_id = ?");
    binds.push(input.category_id);
  }
  if (positionId) {
    clauses.push("t.position_id = ?");
    binds.push(positionId);
  }
  if (excludeBuySell) {
    clauses.push("(t.kind IS NULL OR (t.kind != 'buy' AND t.kind != 'sell'))");
  }

  // Total for current filters (ignore cursor so the header count is stable).
  let total: number | undefined;
  if (!cursor) {
    const countRow = await db
      .prepare(
        `SELECT COUNT(*) AS c FROM transactions t WHERE ${clauses.join(" AND ")}`,
      )
      .bind(...binds)
      .first<{ c: number }>();
    const c = countRow?.c;
    total = typeof c === "number" && Number.isFinite(c) ? c : 0;
  }

  if (cursor) {
    if (byDate && typeof cursor.date === "string") {
      clauses.push("(t.date < ? OR (t.date = ? AND t.id < ?))");
      binds.push(cursor.date, cursor.date, cursor.id);
    } else if (
      typeof cursor.updated_at === "number" &&
      Number.isFinite(cursor.updated_at)
    ) {
      clauses.push("(t.updated_at < ? OR (t.updated_at = ? AND t.id < ?))");
      binds.push(cursor.updated_at, cursor.updated_at, cursor.id);
    }
  }

  const orderBy = byDate
    ? "t.date DESC, t.id DESC"
    : "t.updated_at DESC, t.id DESC";

  const sql = `SELECT t.id, t.date, t.amount, t.currency, t.exchange_rate,
                      t.category_id, c.name AS category_name,
                      t.source_funding_id, t.dest_funding_id,
                      t.description, t.kind, t.updated_at,
                      t.position_id, t.quantity, t.is_deleted
               FROM transactions t
               LEFT JOIN categories c
                 ON c.user_id = t.user_id AND c.id = t.category_id
               WHERE ${clauses.join(" AND ")}
               ORDER BY ${orderBy}
               LIMIT ?`;
  binds.push(limit + 1);

  const { results } = await db
    .prepare(sql)
    .bind(...binds)
    .all<{
      id: string;
      date: string;
      amount: number;
      currency: string;
      exchange_rate: number;
      category_id: string | null;
      category_name: string | null;
      source_funding_id: string;
      dest_funding_id: string | null;
      description: string | null;
      kind: string;
      updated_at: number;
      position_id: string | null;
      quantity: number | null;
      is_deleted: number;
    }>();

  const rows = results || [];
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  const items: TransactionListItem[] = page.map((r) => mapTransactionRow(r));

  const out: ListTransactionsResult = { items };
  if (total != null) out.total = total;
  const last = hasMore ? items[items.length - 1] : undefined;
  if (last) {
    out.next_cursor = encodeListCursor(
      byDate
        ? { date: last.date, id: last.id }
        : { updated_at: last.updated_at, id: last.id },
    );
  }
  return out;
}

type TransactionRow = {
  id: string;
  date: string;
  amount: number;
  currency: string;
  exchange_rate: number;
  category_id: string | null;
  category_name: string | null;
  source_funding_id: string;
  dest_funding_id: string | null;
  description: string | null;
  kind: string;
  updated_at: number;
  position_id: string | null;
  quantity: number | null;
  is_deleted: number;
};

function mapTransactionRow(r: TransactionRow): TransactionListItem {
  return {
    id: r.id,
    date: r.date,
    amount: r.amount,
    currency: r.currency || "TWD",
    exchange_rate: r.exchange_rate ?? 1,
    category_id: r.category_id,
    category_name: r.category_name,
    description: r.description,
    source_funding_id: r.source_funding_id,
    dest_funding_id: r.dest_funding_id,
    kind: r.kind || "cash",
    updated_at: r.updated_at,
    position_id: r.position_id,
    quantity: r.quantity,
    is_deleted: r.is_deleted === 1 ? 1 : 0,
  };
}

export type GetPersonalTransactionResult =
  { ok: true; item: TransactionListItem } | { ok: false; message: string };

/** Single active personal row by id (D1 only); blank/missing/deleted/constrained → uniform not found. */
export async function getPersonalTransaction(
  db: D1Database,
  userId: string,
  transactionId: string,
  opts?: {
    allowedFundingIds?: readonly string[];
    auth?: OAuthGrantPrincipal;
  },
): Promise<GetPersonalTransactionResult> {
  const id = transactionId.trim();
  if (!id) {
    return { ok: false, message: "transaction not found" };
  }
  const allowedFundingIds = opts?.allowedFundingIds;
  if (
    allowedFundingIds !== undefined &&
    allowedFundingIds.length === 0 &&
    !opts?.auth
  ) {
    return { ok: false, message: "transaction not found" };
  }
  const row = await db
    .prepare(
      `SELECT t.id, t.date, t.amount, t.currency, t.exchange_rate,
              t.category_id, c.name AS category_name,
              t.source_funding_id, t.dest_funding_id,
              t.description, t.kind, t.updated_at,
              t.position_id, t.quantity, t.is_deleted
       FROM transactions t
       LEFT JOIN categories c
         ON c.user_id = t.user_id AND c.id = t.category_id
       WHERE t.user_id = ? AND t.id = ? AND t.is_deleted = 0`,
    )
    .bind(userId, id)
    .first<TransactionRow>();
  if (!row) {
    return { ok: false, message: "transaction not found" };
  }
  if (allowedFundingIds !== undefined) {
    const sourceAllowed = allowedFundingIds.includes(row.source_funding_id);
    const destAllowed =
      row.dest_funding_id !== null &&
      allowedFundingIds.includes(row.dest_funding_id);
    if (!sourceAllowed && !destAllowed) {
      if (opts?.auth) {
        await recordAuthzAuditEvent(db, {
          userId: opts.auth.userId,
          principalKind: "oauth_grant",
          grantId: opts.auth.grantId,
          capability: "personal.read",
          resourceType: "personal",
          resourceId: row.source_funding_id,
          decision: "deny",
          reason: "resource_constrained",
        });
      }
      return { ok: false, message: "transaction not found" };
    }
  }
  return { ok: true, item: mapTransactionRow(row) };
}
