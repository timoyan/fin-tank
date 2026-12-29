import { newId } from "#fn/auth";
import { authorizeSession, requireSessionCapability } from "#fn/authz";
import {
  canWriteLedgerWhenPaused,
  findLedgerById,
  isLedgerClosed,
  isMemberRow,
  jsonError,
  requireMembership,
  roleAtLeast,
} from "#fn/ledgers";
import {
  checkReceiptUploadQuota,
  isReceiptsEnabled,
  recordReceiptUploadBytes,
} from "#fn/receiptQuota";
import {
  ALLOWED_RECEIPT_TYPES,
  countReceiptObjects,
  deleteReceiptPrefix,
  MAX_RECEIPT_BYTES,
  MAX_RECEIPTS_PER_EXPENSE,
  normalizeContentType,
  receiptGetPath,
  receiptObjectKey,
} from "#fn/receipts";

interface Env {
  DB: D1Database;
  RECEIPTS: R2Bucket;
  RECEIPTS_ENABLED?: string;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

/**
 * POST multipart one image → R2; DELETE prefix clears all receipts for expense.
 * D1 receipts_json is updated by client sync (not here).
 */
export const onRequestPost: PagesFunction<Env> = async (context) => {
  const { env, request, params } = context;
  if (!env.RECEIPTS) {
    return jsonError("Receipts storage not configured", 503);
  }
  if (!isReceiptsEnabled(env.RECEIPTS_ENABLED)) {
    return jsonError("Receipt uploads temporarily disabled", 503);
  }

  const principal = await requireSessionCapability(
    request,
    env,
    "shared.write",
  );
  if (principal instanceof Response) return principal;

  const ledgerId = String(params.ledgerId || "");
  const expenseId = String(params.expenseId || "");
  if (!ledgerId || !expenseId) {
    return jsonError("ledgerId and expenseId required", 400);
  }

  const memberOrRes = await requireMembership(
    env.DB,
    ledgerId,
    principal,
    "editor",
  );
  if (!isMemberRow(memberOrRes)) return memberOrRes;

  const ledger = await findLedgerById(env.DB, ledgerId);
  if (!ledger || ledger.is_deleted === 1) {
    return jsonError("Ledger not found", 404);
  }
  const writeDenied = authorizeSession(principal, "shared.write", {
    kind: "shared_container",
    containerKind: "ledger",
    containerId: ledgerId,
    role: memberOrRes.role,
    status: ledger.status,
    sharingPaused: ledger.sharing_paused,
  });
  if (writeDenied) {
    if (isLedgerClosed(ledger)) return jsonError("ledger closed", 403);
    if (!canWriteLedgerWhenPaused(memberOrRes.role, ledger)) {
      return jsonError("sharing paused", 403);
    }
    if (!roleAtLeast(memberOrRes.role, "editor")) {
      return jsonError("need editor or owner", 403);
    }
    return writeDenied;
  }

  const existing = await countReceiptObjects(env.RECEIPTS, ledgerId, expenseId);
  if (existing >= MAX_RECEIPTS_PER_EXPENSE) {
    return jsonError(`最多 ${MAX_RECEIPTS_PER_EXPENSE} 張收據`, 400);
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return jsonError("Invalid multipart body", 400);
  }

  const file = form.get("file");
  const isBlobLike =
    file != null &&
    typeof file === "object" &&
    typeof (file as Blob).arrayBuffer === "function" &&
    typeof (file as Blob).size === "number";
  if (!isBlobLike) {
    return jsonError("file required", 400);
  }
  const blob = file as Blob;
  const contentType = normalizeContentType(
    blob.type ||
      (typeof (file as { type?: string }).type === "string"
        ? (file as { type: string }).type
        : ""),
  );
  if (!contentType || !ALLOWED_RECEIPT_TYPES.has(contentType)) {
    return jsonError("僅支援 jpeg／png／webp", 400);
  }
  if (blob.size <= 0) return jsonError("empty file", 400);
  if (blob.size > MAX_RECEIPT_BYTES) {
    return jsonError("檔案超過 5 MiB 上限", 400);
  }

  const quota = await checkReceiptUploadQuota(
    env.DB,
    principal.userId,
    blob.size,
  );
  if (!quota.ok) {
    return jsonError("本月收據上傳額度已用完", 429);
  }

  const receiptId = newId("rcp");
  const key = receiptObjectKey(ledgerId, expenseId, receiptId);
  const updated_at = Date.now();

  await env.RECEIPTS.put(key, blob.stream(), {
    httpMetadata: { contentType },
    customMetadata: {
      ledger_id: ledgerId,
      expense_id: expenseId,
      uploaded_by: principal.userId,
    },
  });

  await recordReceiptUploadBytes(env.DB, principal.userId, blob.size);

  const meta = {
    id: receiptId,
    content_type: contentType,
    updated_at,
    url: receiptGetPath(ledgerId, expenseId, receiptId),
  };

  return json({ receipt: meta }, 201);
};

/** DELETE all R2 objects under {ledger}/{expense}/ (soft-delete cascade). */
export const onRequestDelete: PagesFunction<Env> = async (context) => {
  const { env, request, params } = context;
  if (!env.RECEIPTS) {
    return jsonError("Receipts storage not configured", 503);
  }

  const principal = await requireSessionCapability(
    request,
    env,
    "shared.write",
  );
  if (principal instanceof Response) return principal;

  const ledgerId = String(params.ledgerId || "");
  const expenseId = String(params.expenseId || "");
  if (!ledgerId || !expenseId) {
    return jsonError("ledgerId and expenseId required", 400);
  }

  const memberOrRes = await requireMembership(
    env.DB,
    ledgerId,
    principal,
    "editor",
  );
  if (!isMemberRow(memberOrRes)) return memberOrRes;

  const ledger = await findLedgerById(env.DB, ledgerId);
  if (!ledger || ledger.is_deleted === 1) {
    return jsonError("Ledger not found", 404);
  }
  const writeDenied = authorizeSession(principal, "shared.write", {
    kind: "shared_container",
    containerKind: "ledger",
    containerId: ledgerId,
    role: memberOrRes.role,
    status: ledger.status,
    sharingPaused: ledger.sharing_paused,
  });
  if (writeDenied) {
    if (isLedgerClosed(ledger)) return jsonError("ledger closed", 403);
    if (!canWriteLedgerWhenPaused(memberOrRes.role, ledger)) {
      return jsonError("sharing paused", 403);
    }
    return writeDenied;
  }

  const result = await deleteReceiptPrefix(env.RECEIPTS, ledgerId, expenseId);
  return json({ success: true, ...result });
};
