/**
 * OAuth-scoped idempotency for create_personal_transaction.
 */
import { IDEMPOTENCY_TTL_MS } from "#fn/oauth/tokens";

export type IdempotencyLookup =
  | { status: "miss" }
  | { status: "hit"; transaction_id: string }
  | { status: "conflict" };

function bytesToHex(bytes: ArrayBuffer | Uint8Array): string {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  return [...arr].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Stable hash of create-request body fields (excluding idempotency_key). */
export async function hashIdempotencyPayload(
  fields: Record<string, unknown>,
): Promise<string> {
  const keys = Object.keys(fields).sort();
  const normalized: Record<string, unknown> = {};
  for (const k of keys) {
    if (k === "idempotency_key") continue;
    const v = fields[k];
    if (v === undefined) continue;
    normalized[k] = v;
  }
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(JSON.stringify(normalized)),
  );
  return bytesToHex(digest);
}

export async function lookupIdempotency(
  db: D1Database,
  userId: string,
  grantId: string,
  idempotencyKey: string,
  requestHash: string,
  nowMs: number = Date.now(),
): Promise<IdempotencyLookup> {
  const row = await db
    .prepare(
      `SELECT request_hash, transaction_id, expires_at
       FROM oauth_idempotency_keys
       WHERE user_id = ? AND grant_id = ? AND idempotency_key = ?`,
    )
    .bind(userId, grantId, idempotencyKey)
    .first<{
      request_hash: string;
      transaction_id: string;
      expires_at: number;
    }>();

  if (!row) return { status: "miss" };
  if (row.expires_at < nowMs) {
    await db
      .prepare(
        `DELETE FROM oauth_idempotency_keys
         WHERE user_id = ? AND grant_id = ? AND idempotency_key = ?`,
      )
      .bind(userId, grantId, idempotencyKey)
      .run();
    return { status: "miss" };
  }
  if (row.request_hash !== requestHash) return { status: "conflict" };
  return { status: "hit", transaction_id: row.transaction_id };
}

export async function storeIdempotency(
  db: D1Database,
  input: {
    userId: string;
    grantId: string;
    idempotencyKey: string;
    requestHash: string;
    transactionId: string;
    nowMs?: number;
  },
): Promise<void> {
  const nowMs = input.nowMs ?? Date.now();
  await db
    .prepare(
      `INSERT INTO oauth_idempotency_keys
         (user_id, grant_id, idempotency_key, request_hash, transaction_id, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, grant_id, idempotency_key) DO NOTHING`,
    )
    .bind(
      input.userId,
      input.grantId,
      input.idempotencyKey,
      input.requestHash,
      input.transactionId,
      nowMs + IDEMPOTENCY_TTL_MS,
      nowMs,
    )
    .run();
}
