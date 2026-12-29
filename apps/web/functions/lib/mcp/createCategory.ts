/**
 * MCP create_category_group & create_category — validate + insert personal rows.
 */
import { toolError } from "#fn/mcp/errors";
import {
  hashIdempotencyPayload,
  lookupIdempotency,
  storeIdempotency,
} from "#fn/mcp/idempotency";
import type { McpToolResult } from "#fn/mcp/types";
import {
  notifyPersonalDirty,
  type PersonalNotifyEnv,
} from "#fn/personalNotify";
import {
  domainsFromOutboundChanges,
  type SyncInvalidateDomain,
} from "#fn/syncInvalidate";

export const MAX_CATEGORY_NAME_LENGTH = 60;

/** Personal read domains invalidated after MCP category/group create. */
export const MCP_CREATE_CATEGORY_DIRTY_DOMAINS: readonly SyncInvalidateDomain[] =
  domainsFromOutboundChanges({ categories: [{}] });

export type CreateCategoryGroupInput = {
  name?: string;
  idempotency_key?: string | null;
};

export type CreatedCategoryGroup = {
  id: string;
  name: string;
  updated_at: number;
};

export type CreateCategoryInput = {
  group_id?: string;
  name?: string;
  type?: string;
  idempotency_key?: string | null;
};

export type CreatedCategory = {
  id: string;
  group_id: string;
  group_name: string;
  name: string;
  type: "income" | "expense";
  updated_at: number;
};

function normalizeIdempotencyKey(
  raw: string | null | undefined,
): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  return trimmed ? trimmed : null;
}

function validateName(
  raw: unknown,
  label: string,
): { ok: true; value: string } | { ok: false; message: string } {
  const trimmed = typeof raw === "string" ? raw.trim() : "";
  if (!trimmed) {
    return { ok: false, message: `${label} 必填` };
  }
  if (trimmed.length > MAX_CATEGORY_NAME_LENGTH) {
    return {
      ok: false,
      message: `${label} 長度不可超過 ${MAX_CATEGORY_NAME_LENGTH} 字元`,
    };
  }
  return { ok: true, value: trimmed };
}

async function loadCategoryGroup(
  db: D1Database,
  userId: string,
  id: string,
): Promise<CreatedCategoryGroup | null> {
  const row = await db
    .prepare(
      `SELECT id, name, updated_at
       FROM category_groups
       WHERE user_id = ? AND id = ? AND is_deleted = 0
       LIMIT 1`,
    )
    .bind(userId, id)
    .first<CreatedCategoryGroup>();
  return row || null;
}

async function loadCategory(
  db: D1Database,
  userId: string,
  id: string,
): Promise<CreatedCategory | null> {
  const row = await db
    .prepare(
      `SELECT c.id, c.group_id, g.name AS group_name, c.name, c.type, c.updated_at
       FROM categories c
       LEFT JOIN category_groups g
         ON g.user_id = c.user_id AND g.id = c.group_id AND g.is_deleted = 0
       WHERE c.user_id = ? AND c.id = ? AND c.is_deleted = 0
       LIMIT 1`,
    )
    .bind(userId, id)
    .first<{
      id: string;
      group_id: string;
      group_name: string | null;
      name: string;
      type: string;
      updated_at: number;
    }>();
  if (!row) return null;
  return {
    id: row.id,
    group_id: row.group_id,
    group_name: row.group_name || "",
    name: row.name,
    type: row.type === "income" ? "income" : "expense",
    updated_at: row.updated_at,
  };
}

export async function createCategoryGroup(
  db: D1Database,
  userId: string,
  grantId: string,
  input: CreateCategoryGroupInput,
  opts?: {
    nowMs?: number;
    notifyEnv?: PersonalNotifyEnv;
  },
): Promise<McpToolResult<CreatedCategoryGroup>> {
  const nameResult = validateName(input.name, "群組名稱");
  if (!nameResult.ok) {
    return toolError("invalid_input", nameResult.message);
  }
  const trimmedName = nameResult.value;
  const nowMs = opts?.nowMs ?? Date.now();

  const rawIdemKey = normalizeIdempotencyKey(input.idempotency_key);
  const idemKey = rawIdemKey ? `cat_group:${rawIdemKey}` : null;
  let requestHash: string | null = null;

  if (idemKey) {
    requestHash = await hashIdempotencyPayload({
      kind: "create_category_group",
      name: trimmedName,
    });
    const looked = await lookupIdempotency(
      db,
      userId,
      grantId,
      idemKey,
      requestHash,
      nowMs,
    );
    if (looked.status === "conflict") {
      return toolError("conflict", "冪等鍵衝突：內容與先前請求不同");
    }
    if (looked.status === "hit") {
      const existing = await loadCategoryGroup(
        db,
        userId,
        looked.transaction_id,
      );
      if (existing) return { ok: true, data: existing };
      return toolError("conflict", "冪等鍵指向的科目群組不存在");
    }
  }

  const dup = await db
    .prepare(
      `SELECT id FROM category_groups
       WHERE user_id = ? AND is_deleted = 0 AND LOWER(TRIM(name)) = LOWER(?)
       LIMIT 1`,
    )
    .bind(userId, trimmedName)
    .first<{ id: string }>();

  if (dup) {
    return toolError("conflict", "科目群組名稱已存在");
  }

  const id = crypto.randomUUID();
  await db
    .prepare(
      `INSERT INTO category_groups (user_id, id, name, updated_at, is_deleted)
       VALUES (?, ?, ?, ?, 0)`,
    )
    .bind(userId, id, trimmedName, nowMs)
    .run();

  if (idemKey && requestHash) {
    await storeIdempotency(db, {
      userId,
      grantId,
      idempotencyKey: idemKey,
      requestHash,
      transactionId: id,
      nowMs,
    });
  }

  const created = await loadCategoryGroup(db, userId, id);
  if (!created) {
    return toolError("internal", "建立後無法讀取科目群組");
  }

  await notifyPersonalDirty(
    opts?.notifyEnv ?? {},
    userId,
    MCP_CREATE_CATEGORY_DIRTY_DOMAINS,
    nowMs,
  );

  return { ok: true, data: created };
}

export async function createCategory(
  db: D1Database,
  userId: string,
  grantId: string,
  input: CreateCategoryInput,
  opts?: {
    nowMs?: number;
    notifyEnv?: PersonalNotifyEnv;
  },
): Promise<McpToolResult<CreatedCategory>> {
  const nameResult = validateName(input.name, "科目名稱");
  if (!nameResult.ok) {
    return toolError("invalid_input", nameResult.message);
  }
  const trimmedName = nameResult.value;

  const groupId =
    typeof input.group_id === "string" ? input.group_id.trim() : "";
  if (!groupId) {
    return toolError("invalid_input", "group_id 必填");
  }

  const catType = input.type;
  if (catType !== "income" && catType !== "expense") {
    return toolError("invalid_input", "type 須為 income 或 expense");
  }

  const nowMs = opts?.nowMs ?? Date.now();
  const rawIdemKey = normalizeIdempotencyKey(input.idempotency_key);
  const idemKey = rawIdemKey ? `cat:${rawIdemKey}` : null;
  let requestHash: string | null = null;

  if (idemKey) {
    requestHash = await hashIdempotencyPayload({
      kind: "create_category",
      group_id: groupId,
      name: trimmedName,
      type: catType,
    });
    const looked = await lookupIdempotency(
      db,
      userId,
      grantId,
      idemKey,
      requestHash,
      nowMs,
    );
    if (looked.status === "conflict") {
      return toolError("conflict", "冪等鍵衝突：內容與先前請求不同");
    }
    if (looked.status === "hit") {
      const existing = await loadCategory(db, userId, looked.transaction_id);
      if (existing) return { ok: true, data: existing };
      return toolError("conflict", "冪等鍵指向的科目不存在");
    }
  }

  const group = await db
    .prepare(
      `SELECT id, name FROM category_groups
       WHERE user_id = ? AND id = ? AND is_deleted = 0
       LIMIT 1`,
    )
    .bind(userId, groupId)
    .first<{ id: string; name: string }>();

  if (!group) {
    return toolError("not_found", "科目群組不存在");
  }

  const dup = await db
    .prepare(
      `SELECT id FROM categories
       WHERE user_id = ? AND group_id = ? AND type = ? AND is_deleted = 0
         AND LOWER(TRIM(name)) = LOWER(?)
       LIMIT 1`,
    )
    .bind(userId, groupId, catType, trimmedName)
    .first<{ id: string }>();

  if (dup) {
    return toolError("conflict", "此群組下已存在相同名稱與類型的科目");
  }

  const id = crypto.randomUUID();
  await db
    .prepare(
      `INSERT INTO categories (user_id, id, group_id, name, type, updated_at, is_deleted)
       VALUES (?, ?, ?, ?, ?, ?, 0)`,
    )
    .bind(userId, id, groupId, trimmedName, catType, nowMs)
    .run();

  if (idemKey && requestHash) {
    await storeIdempotency(db, {
      userId,
      grantId,
      idempotencyKey: idemKey,
      requestHash,
      transactionId: id,
      nowMs,
    });
  }

  const created = await loadCategory(db, userId, id);
  if (!created) {
    return toolError("internal", "建立後無法讀取科目");
  }

  await notifyPersonalDirty(
    opts?.notifyEnv ?? {},
    userId,
    MCP_CREATE_CATEGORY_DIRTY_DOMAINS,
    nowMs,
  );

  return { ok: true, data: created };
}
