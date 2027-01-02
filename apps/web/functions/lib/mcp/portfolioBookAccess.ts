/**
 * Membership lookup for shared portfolio books (MCP). Does not insert a member row.
 * Missing, deleted, and non-member share one not-found result.
 */
import {
  authorize,
  type OAuthGrantPrincipal,
  recordAuthzAuditEvent,
} from "#fn/authz";
import { toolError } from "#fn/mcp/errors";
import type { McpToolResult } from "#fn/mcp/types";
import {
  findPortfolioBookById,
  getPortfolioMembership,
  type PortfolioBookRow,
  type PortfolioRole,
} from "#fn/portfolioBooks";

export const PORTFOLIO_BOOK_NOT_FOUND_MESSAGE = "共享投資簿不存在";

export type ResolvedPortfolioBookAccess = {
  book: PortfolioBookRow;
  role: PortfolioRole;
};

export async function resolvePortfolioBookAccess(
  db: D1Database,
  bookId: string,
  userIdOrPrincipal: string | OAuthGrantPrincipal,
): Promise<McpToolResult<ResolvedPortfolioBookAccess>> {
  const id = typeof bookId === "string" ? bookId.trim() : "";
  if (!id) return toolError("invalid_input", "book_id 必填");

  const userId =
    typeof userIdOrPrincipal === "string"
      ? userIdOrPrincipal
      : userIdOrPrincipal.userId;

  const book = await findPortfolioBookById(db, id);
  if (!book || book.is_deleted === 1) {
    return toolError("not_found", PORTFOLIO_BOOK_NOT_FOUND_MESSAGE);
  }

  const member = await getPortfolioMembership(db, id, userId);
  let role: PortfolioRole | null = null;
  if (member) {
    role = member.role;
  } else if (book.user_id === userId) {
    role = "owner";
  }

  if (typeof userIdOrPrincipal !== "string") {
    const decision = authorize(userIdOrPrincipal, "portfolio.read", {
      kind: "shared_container",
      containerKind: "portfolio_book",
      containerId: book.id,
      role,
      status: book.status,
      sharingPaused: book.sharing_paused,
      allowExternalAgent: book.allow_mcp_access !== 0,
    });
    if (!decision.allow) {
      await recordAuthzAuditEvent(db, {
        userId: userIdOrPrincipal.userId,
        principalKind: userIdOrPrincipal.kind,
        grantId: userIdOrPrincipal.grantId,
        capability: "portfolio.read",
        resourceType: "portfolio_book",
        resourceId: book.id,
        decision: "deny",
        reason: decision.reason,
      });
      if (decision.reason === "external_agent_disabled") {
        return toolError("forbidden", "此共享投資簿未開放外部 Agent 存取");
      }
      return toolError("not_found", PORTFOLIO_BOOK_NOT_FOUND_MESSAGE);
    }
  }

  if (!role) {
    return toolError("not_found", PORTFOLIO_BOOK_NOT_FOUND_MESSAGE);
  }

  return { ok: true, data: { book, role } };
}
