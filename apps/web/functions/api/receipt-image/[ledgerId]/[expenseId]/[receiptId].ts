import { authorizeSession, requireSessionCapability } from "#fn/authz";
import { isMemberRow, jsonError, requireMembership } from "#fn/ledgers";
import { receiptImageResponse, receiptObjectKey } from "#fn/receipts";

interface Env {
  DB: D1Database;
  RECEIPTS: R2Bucket;
}

/**
 * GET /api/receipt-image/:ledgerId/:expenseId/:receiptId
 * Canonical view URL (any ledger member). Prefer over nested receipts path.
 */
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
