import {
  isPortfolioMemberRow,
  jsonError,
  requirePortfolioMembership,
} from "#fn/portfolioBooks";
import { createInviteRevokeHandler } from "#fn/sharing/inviteHandlers";

/** POST: revoke invite (owner only). */
export const onRequestPost = createInviteRevokeHandler({
  paramKey: "bookId",
  idsRequiredMessage: "bookId and inviteId required",
  table: "portfolio_invites",
  idColumn: "book_id",
  requireMembership: requirePortfolioMembership,
  isMemberRow: isPortfolioMemberRow,
  jsonError: (message, status = 400) => jsonError(message, status),
});
