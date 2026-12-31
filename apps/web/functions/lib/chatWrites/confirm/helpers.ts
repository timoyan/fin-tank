/** Shared helpers and types for confirmed chat draft writers. */
import type { Principal } from "#fn/authz";
import type { ChatDraftKind, ConfirmedRef } from "#fn/chatWrites/types";
import { notifyPersonalDirty } from "#fn/personalNotify";
import { notifyPortfolioBookDirty } from "#fn/portfolioNotify";

export const CHAT_OAUTH_CLIENT_ID = "chat-session";

export type EnvBits = { DB: D1Database; USER_PRESENCE?: unknown };

export type ConfirmWriteResult =
  | { ok: true; ref: ConfirmedRef }
  | { ok: false; message: string; status: number };

export type ConfirmWriteContext = {
  env: EnvBits;
  db: D1Database;
  userId: string;
  kind: ChatDraftKind;
  fields: Record<string, unknown>;
  description: string | null;
  nowMs: number;
  draftId: string;
  actor: Principal;
};

export function loanPrepayTxId(
  loanId: string,
  prepayId: string,
  part: "principal" | "fee",
): string {
  return `loantx-${loanId}-prepay-${prepayId}-${part}`;
}

export function bumpFundingStatement(
  db: D1Database,
  userId: string,
  fundingId: string,
  deltaNative: number,
  nowMs: number,
): D1PreparedStatement | null {
  if (!Number.isFinite(deltaNative) || deltaNative === 0) return null;
  return db
    .prepare(
      `UPDATE funding_locations
       SET balance = balance + ?, updated_at = ?
       WHERE user_id = ? AND id = ? AND is_deleted = 0`,
    )
    .bind(deltaNative, nowMs, userId, fundingId);
}

export async function runAtomicBatch(
  db: D1Database,
  statements: Array<D1PreparedStatement | null>,
): Promise<void> {
  const ready = statements.filter(
    (statement): statement is D1PreparedStatement => statement != null,
  );
  if (ready.length === 0) return;
  await db.batch(ready);
}

export async function notifyPersonalSafe(
  env: EnvBits,
  userId: string,
  domains: readonly string[],
  nowMs: number,
): Promise<void> {
  try {
    await notifyPersonalDirty(
      { USER_PRESENCE: env.USER_PRESENCE as never },
      userId,
      domains,
      nowMs,
    );
  } catch {
    // 財務寫入已提交；通知失敗不回滾，避免草稿回到 pending 後重寫。
  }
}

export async function notifyPortfolioSafe(
  env: EnvBits,
  bookId: string,
  nowMs: number,
): Promise<void> {
  try {
    await notifyPortfolioBookDirty(
      { DB: env.DB, USER_PRESENCE: env.USER_PRESENCE as never },
      bookId,
      nowMs,
    );
  } catch {
    // 財務寫入已提交；通知失敗不回滾，避免草稿回到 pending 後重寫。
  }
}

export async function loadFeeCategoryId(
  db: D1Database,
  userId: string,
): Promise<string | null> {
  const row = await db
    .prepare(
      `SELECT id FROM categories
        WHERE user_id = ? AND is_deleted = 0 AND type = 'expense'
        ORDER BY CASE WHEN name LIKE '%手續費%' THEN 0 ELSE 1 END
        LIMIT 1`,
    )
    .bind(userId)
    .first<{ id: string }>();
  return row?.id ?? null;
}

export function feeStatements(
  db: D1Database,
  userId: string,
  positionId: string,
  tankId: string,
  date: string,
  fee: number,
  feeCategoryId: string,
  nowMs: number,
): Array<D1PreparedStatement | null> {
  const feeId = `fee-${positionId}-${nowMs}`;
  return [
    db
      .prepare(
        `INSERT INTO transactions
           (user_id, id, date, category_id, amount, source_funding_id, dest_funding_id,
            description, currency, exchange_rate, updated_at, is_deleted, kind, position_id, quantity)
         VALUES (?, ?, ?, ?, ?, ?, NULL, '投資手續費', 'TWD', 1, ?, 0, 'fee', ?, NULL)`,
      )
      .bind(
        userId,
        feeId,
        date,
        feeCategoryId,
        -Math.abs(fee),
        tankId,
        nowMs,
        positionId,
      ),
    bumpFundingStatement(db, userId, tankId, -Math.abs(fee), nowMs),
  ];
}

function chatGrantId(userId: string): string {
  return `chat:${userId}`;
}

export async function ensureChatGrant(
  db: D1Database,
  userId: string,
): Promise<string> {
  const nowMs = Date.now();
  await db
    .prepare(
      `INSERT OR IGNORE INTO oauth_clients
         (client_id, name, redirect_uris, is_active, created_at)
       VALUES (?, '聊聊內部寫入', '[]', 0, ?)`,
    )
    .bind(CHAT_OAUTH_CLIENT_ID, nowMs)
    .run();
  const existing = await db
    .prepare(
      `SELECT id FROM oauth_grants
        WHERE user_id = ? AND client_id = ? AND revoked_at IS NULL
        LIMIT 1`,
    )
    .bind(userId, CHAT_OAUTH_CLIENT_ID)
    .first<{ id: string }>();
  if (existing?.id) return existing.id;
  const grantId = `${chatGrantId(userId)}:${crypto.randomUUID()}`;
  // 並發首次確認可能撞上 idx_oauth_grants_user_client_active；忽略後改讀贏家那筆。
  await db
    .prepare(
      `INSERT OR IGNORE INTO oauth_grants
         (id, user_id, client_id, scopes, created_at, revoked_at)
       VALUES (?, ?, ?, ?, ?, NULL)`,
    )
    .bind(
      grantId,
      userId,
      CHAT_OAUTH_CLIENT_ID,
      "finance:transactions:create finance:ledger-expenses:create",
      nowMs,
    )
    .run();
  const active = await db
    .prepare(
      `SELECT id FROM oauth_grants
        WHERE user_id = ? AND client_id = ? AND revoked_at IS NULL
        LIMIT 1`,
    )
    .bind(userId, CHAT_OAUTH_CLIENT_ID)
    .first<{ id: string }>();
  if (!active?.id) throw new Error("chat grant missing");
  return active.id;
}

export async function findIdempotentWrite(
  db: D1Database,
  userId: string,
  draftId: string,
): Promise<string | null> {
  const grant = await db
    .prepare(
      `SELECT id FROM oauth_grants
        WHERE user_id = ? AND client_id = ? AND revoked_at IS NULL
        LIMIT 1`,
    )
    .bind(userId, CHAT_OAUTH_CLIENT_ID)
    .first<{ id: string }>();
  if (!grant) return null;
  const row = await db
    .prepare(
      `SELECT transaction_id FROM oauth_idempotency_keys
        WHERE user_id = ? AND grant_id = ? AND idempotency_key = ?`,
    )
    .bind(userId, grant.id, draftId)
    .first<{ transaction_id: string }>();
  return row?.transaction_id ?? null;
}
