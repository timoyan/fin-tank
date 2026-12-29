/**
 * Membership lookup for MCP. Does not insert a member row.
 * Missing, deleted, and non-member share one not-found result.
 */
import {
  authorize,
  type OAuthGrantPrincipal,
  recordAuthzAuditEvent,
} from "#fn/authz";
import {
  findLedgerById,
  getMembership,
  type LedgerRole,
  type LedgerRow,
} from "#fn/ledgers";
import { toolError } from "#fn/mcp/errors";
import type { McpToolResult } from "#fn/mcp/types";

export const LEDGER_NOT_FOUND_MESSAGE = "共享帳本不存在";

export type ResolvedLedgerAccess = {
  ledger: LedgerRow;
  role: LedgerRole;
};

export async function resolveLedgerAccess(
  db: D1Database,
  ledgerId: string,
  userIdOrPrincipal: string | OAuthGrantPrincipal,
): Promise<McpToolResult<ResolvedLedgerAccess>> {
  const id = typeof ledgerId === "string" ? ledgerId.trim() : "";
  if (!id) return toolError("invalid_input", "ledger_id 必填");

  const userId =
    typeof userIdOrPrincipal === "string"
      ? userIdOrPrincipal
      : userIdOrPrincipal.userId;

  const ledger = await findLedgerById(db, id);
  if (!ledger || ledger.is_deleted === 1) {
    return toolError("not_found", LEDGER_NOT_FOUND_MESSAGE);
  }

  const member = await getMembership(db, id, userId);
  let role: LedgerRole | null = null;
  if (member) {
    role = member.role;
  } else if (ledger.user_id === userId) {
    // Legacy owner: ledgers.user_id with no member row. Do not backfill.
    role = "owner";
  }

  if (typeof userIdOrPrincipal !== "string") {
    const decision = authorize(userIdOrPrincipal, "ledger.read", {
      kind: "shared_container",
      containerKind: "ledger",
      containerId: ledger.id,
      role,
      status: ledger.status,
      sharingPaused: ledger.sharing_paused,
      allowExternalAgent: ledger.allow_mcp_access !== 0,
    });
    if (!decision.allow) {
      await recordAuthzAuditEvent(db, {
        userId: userIdOrPrincipal.userId,
        principalKind: userIdOrPrincipal.kind,
        grantId: userIdOrPrincipal.grantId,
        capability: "ledger.read",
        resourceType: "ledger",
        resourceId: ledger.id,
        decision: "deny",
        reason: decision.reason,
      });
      if (decision.reason === "external_agent_disabled") {
        return toolError("forbidden", "此共享帳本未開放外部 Agent 存取");
      }
      return toolError("not_found", LEDGER_NOT_FOUND_MESSAGE);
    }
  }

  if (!role) {
    return toolError("not_found", LEDGER_NOT_FOUND_MESSAGE);
  }

  return { ok: true, data: { ledger, role } };
}
