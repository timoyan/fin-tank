import { jsonError, jsonOk } from "#fn/auth";
import { authorizeSession, requireSessionCapability } from "#fn/authz";
import { isMemberRow, requireMembership } from "#fn/ledgers";
import { listSharedLedgerCategories } from "#fn/sharedReads";

interface Env {
  DB: D1Database;
}

/** GET /api/ledgers/:ledgerId/categories — full per-ledger taxonomy. */
export const onRequestGet: PagesFunction<Env> = async (context) => {
  const principal = await requireSessionCapability(
    context.request,
    context.env,
    "ledger.read",
  );
  if (principal instanceof Response) return principal;

  const ledgerId = String(context.params.ledgerId || "");
  if (!ledgerId) return jsonError("Ledger not found", 404);

  const member = await requireMembership(
    context.env.DB,
    ledgerId,
    principal,
    "viewer",
  );
  if (!isMemberRow(member)) return member;

  const denied = authorizeSession(principal, "ledger.read", {
    kind: "shared_container",
    containerKind: "ledger",
    containerId: ledgerId,
    role: member.role,
  });
  if (denied) return denied;

  const ledgerCategories = await listSharedLedgerCategories(
    context.env.DB,
    ledgerId,
  );
  return jsonOk({ ledgerCategories });
};
