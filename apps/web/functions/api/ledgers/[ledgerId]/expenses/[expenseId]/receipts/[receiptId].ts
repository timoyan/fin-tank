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
import { receiptImageResponse, receiptObjectKey } from "#fn/receipts";

interface Env {
  DB: D1Database;
  RECEIPTS: R2Bucket;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

/** GET one receipt image (any member). */
export const onRequestGet: PagesFunction<Env> = async (context) => {
  const { env, request, params } = context;
  if (!env.RECEIPTS) {
    return jsonError("Receipts storage not configured", 503);
  }

  const principal = await requireSessionCapability(request, env, "ledger.read");
  if (principal instanceof Response) return principal;

  const ledgerId = String(params.ledgerId || "");
  const expenseId = String(params.expenseId || "");
  const receiptId = String(params.receiptId || "");
  if (!ledgerId || !expenseId || !receiptId) {
    return jsonError("ledgerId, expenseId, receiptId required", 400);
  }

  const memberOrRes = await requireMembership(
    env.DB,
    ledgerId,
    principal,
    "viewer",
  );
  if (!isMemberRow(memberOrRes)) return memberOrRes;

  const denied = authorizeSession(principal, "ledger.read", {
    kind: "shared_container",
    containerKind: "ledger",
    containerId: ledgerId,
    role: memberOrRes.role,
  });
  if (denied) return denied;

  const key = receiptObjectKey(ledgerId, expenseId, receiptId);
  const obj = await env.RECEIPTS.get(key);
  if (!obj) return jsonError("Receipt not found", 404);

  return receiptImageResponse(obj);
};

/** DELETE one receipt object from R2. */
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
  const receiptId = String(params.receiptId || "");
  if (!ledgerId || !expenseId || !receiptId) {
    return jsonError("ledgerId, expenseId, receiptId required", 400);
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

  const key = receiptObjectKey(ledgerId, expenseId, receiptId);
  await env.RECEIPTS.delete(key);
  return json({ success: true, id: receiptId });
};
