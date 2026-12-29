import { jsonError, jsonOk } from "#fn/auth";
import { authorizeSession, requireSessionCapability } from "#fn/authz";
import { isMemberRow, requireMembership } from "#fn/ledgers";
import {
  clampExpenseLimit,
  decodeExpenseCursor,
  listSharedLedgerExpensesPage,
} from "#fn/sharedReads";

interface Env {
  DB: D1Database;
}

/**
 * GET /api/ledgers/:ledgerId/expenses — one keyset page ordered
 * `date DESC, id DESC`. `nextCursor` is omitted on the last page.
 */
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

  const url = new URL(context.request.url);
  const rawCursor = url.searchParams.get("cursor");
  const cursor = rawCursor ? decodeExpenseCursor(rawCursor) : null;
  if (rawCursor && !cursor) return jsonError("Invalid cursor", 400);

  const page = await listSharedLedgerExpensesPage(context.env.DB, ledgerId, {
    limit: clampExpenseLimit(url.searchParams.get("limit")),
    cursor,
  });
  return jsonOk(page);
};
