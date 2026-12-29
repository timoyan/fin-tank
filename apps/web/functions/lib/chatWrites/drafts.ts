/** D1 persistence for chat_event_drafts. Only pending + unexpired drafts may change. */
import {
  type ChatDraftKind,
  type ChatDraftPayload,
  type ChatDraftRow,
  type ChatDraftStatus,
  type ChatDraftView,
  DRAFT_CLEANUP_AGE_MS,
  DRAFT_PENDING_CAP,
  DRAFT_TTL_MS,
  isChatDraftKind,
  isChatDraftStatus,
} from "./types";

function parsePayload(raw: string): ChatDraftPayload {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { fields: {}, missing: [], choices: {} };
    }
    const row = parsed as Record<string, unknown>;
    const fields =
      row.fields && typeof row.fields === "object" && !Array.isArray(row.fields)
        ? (row.fields as Record<string, unknown>)
        : {};
    const missing = Array.isArray(row.missing)
      ? row.missing.filter((v): v is string => typeof v === "string")
      : [];
    const choices: ChatDraftPayload["choices"] = {};
    if (
      row.choices &&
      typeof row.choices === "object" &&
      !Array.isArray(row.choices)
    ) {
      for (const [key, value] of Object.entries(
        row.choices as Record<string, unknown>,
      )) {
        if (!Array.isArray(value)) continue;
        choices[key] = value
          .filter(
            (item): item is { id: string; name: string } =>
              !!item &&
              typeof item === "object" &&
              typeof (item as { id?: unknown }).id === "string" &&
              typeof (item as { name?: unknown }).name === "string",
          )
          .map((item) => ({ id: item.id, name: item.name }));
      }
    }
    return { fields, missing, choices };
  } catch {
    return { fields: {}, missing: [], choices: {} };
  }
}

export function toDraftView(row: ChatDraftRow): ChatDraftView {
  const payload = parsePayload(row.payload);
  return {
    id: row.id,
    kind: row.kind,
    status: row.status,
    expires_at: row.expires_at,
    fields: payload.fields,
    missing: payload.missing,
    choices: payload.choices,
  };
}

function asRow(raw: Record<string, unknown> | null): ChatDraftRow | null {
  if (!raw) return null;
  if (typeof raw.id !== "string" || typeof raw.user_id !== "string")
    return null;
  if (!isChatDraftKind(raw.kind) || !isChatDraftStatus(raw.status)) return null;
  return {
    id: raw.id,
    user_id: raw.user_id,
    kind: raw.kind,
    payload: typeof raw.payload === "string" ? raw.payload : "{}",
    status: raw.status,
    created_at: Number(raw.created_at) || 0,
    expires_at: Number(raw.expires_at) || 0,
    confirmed_ref:
      typeof raw.confirmed_ref === "string" ? raw.confirmed_ref : null,
  };
}

export async function markExpiredDrafts(
  db: D1Database,
  userId: string,
  nowMs = Date.now(),
): Promise<void> {
  await db
    .prepare(
      `UPDATE chat_event_drafts
          SET status = 'expired'
        WHERE user_id = ? AND status = 'pending' AND expires_at <= ?`,
    )
    .bind(userId, nowMs)
    .run();
}

export async function cleanupOldDrafts(
  db: D1Database,
  userId: string,
  nowMs = Date.now(),
): Promise<void> {
  await db
    .prepare(
      `DELETE FROM chat_event_drafts
        WHERE id IN (
          SELECT id FROM chat_event_drafts
           WHERE user_id = ?
             AND status IN ('expired', 'cancelled', 'confirmed')
             AND created_at <= ?
           LIMIT 50
        )`,
    )
    .bind(userId, nowMs - DRAFT_CLEANUP_AGE_MS)
    .run();
}

export async function expireStaleDrafts(
  db: D1Database,
  userId: string,
  nowMs = Date.now(),
): Promise<void> {
  await markExpiredDrafts(db, userId, nowMs);
  await cleanupOldDrafts(db, userId, nowMs);
}

export async function countPendingDrafts(
  db: D1Database,
  userId: string,
  nowMs = Date.now(),
): Promise<number> {
  await markExpiredDrafts(db, userId, nowMs);
  const row = await db
    .prepare(
      `SELECT COUNT(*) AS n FROM chat_event_drafts
        WHERE user_id = ? AND status = 'pending' AND expires_at > ?`,
    )
    .bind(userId, nowMs)
    .first<{ n: number }>();
  return Number(row?.n || 0);
}

export async function createDraft(
  db: D1Database,
  input: {
    userId: string;
    kind: ChatDraftKind;
    payload: ChatDraftPayload;
    nowMs?: number;
  },
): Promise<ChatDraftView> {
  const nowMs = input.nowMs ?? Date.now();
  await expireStaleDrafts(db, input.userId, nowMs);
  const pending = await countPendingDrafts(db, input.userId, nowMs);
  if (pending >= DRAFT_PENDING_CAP) {
    throw new Error("draft pending cap");
  }
  const id = crypto.randomUUID();
  await db
    .prepare(
      `INSERT INTO chat_event_drafts
         (id, user_id, kind, payload, status, created_at, expires_at, confirmed_ref)
       VALUES (?, ?, ?, ?, 'pending', ?, ?, NULL)`,
    )
    .bind(
      id,
      input.userId,
      input.kind,
      JSON.stringify(input.payload),
      nowMs,
      nowMs + DRAFT_TTL_MS,
    )
    .run();
  const row = await loadOwnedDraft(db, input.userId, id, nowMs);
  if (!row) throw new Error("draft insert failed");
  return toDraftView(row);
}

export async function loadOwnedDraft(
  db: D1Database,
  userId: string,
  draftId: string,
  nowMs = Date.now(),
): Promise<ChatDraftRow | null> {
  await markExpiredDrafts(db, userId, nowMs);
  const raw = await db
    .prepare(
      `SELECT id, user_id, kind, payload, status, created_at, expires_at, confirmed_ref
         FROM chat_event_drafts
        WHERE id = ? AND user_id = ?
        LIMIT 1`,
    )
    .bind(draftId, userId)
    .first<Record<string, unknown>>();
  return asRow(raw);
}

export function isMutableDraft(row: ChatDraftRow, nowMs = Date.now()): boolean {
  return row.status === "pending" && row.expires_at > nowMs;
}

export async function updateDraftPayload(
  db: D1Database,
  userId: string,
  draftId: string,
  payload: ChatDraftPayload,
  nowMs = Date.now(),
): Promise<ChatDraftView | null> {
  const raw = await db
    .prepare(
      `UPDATE chat_event_drafts
          SET payload = ?
        WHERE id = ? AND user_id = ? AND status = 'pending' AND expires_at > ?
       RETURNING id, user_id, kind, payload, status, created_at, expires_at, confirmed_ref`,
    )
    .bind(JSON.stringify(payload), draftId, userId, nowMs)
    .first<Record<string, unknown>>();
  const next = asRow(raw);
  return next ? toDraftView(next) : null;
}

export async function markDraftStatus(
  db: D1Database,
  userId: string,
  draftId: string,
  status: ChatDraftStatus,
  confirmedRef: string | null,
  nowMs = Date.now(),
): Promise<ChatDraftRow | null> {
  await db
    .prepare(
      `UPDATE chat_event_drafts
          SET status = ?, confirmed_ref = ?
        WHERE id = ? AND user_id = ?`,
    )
    .bind(status, confirmedRef, draftId, userId)
    .run();
  return loadOwnedDraft(db, userId, draftId, nowMs);
}

export function parseConfirmedRef(raw: string | null): {
  kind: string;
  id: string;
  view_path: string;
} | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const row = parsed as Record<string, unknown>;
    if (
      typeof row.kind !== "string" ||
      typeof row.id !== "string" ||
      typeof row.view_path !== "string"
    ) {
      return null;
    }
    return { kind: row.kind, id: row.id, view_path: row.view_path };
  } catch {
    return null;
  }
}
