import {
  isPortfolioMemberRow,
  isPortfolioRole,
  jsonError,
  requirePortfolioMembership,
} from "#fn/portfolioBooks";
import { notifyPortfolioBookDirty } from "#fn/portfolioNotify";
import { createMemberHandlers } from "#fn/sharing/memberHandlers";

const handlers = createMemberHandlers({
  paramKey: "bookId",
  idRequiredMessage: "bookId required",
  membersTable: "portfolio_members",
  containerTable: "portfolio_books",
  idColumn: "book_id",
  requireMembership: requirePortfolioMembership,
  isMemberRow: isPortfolioMemberRow,
  isValidRole: isPortfolioRole,
  notifyDirty: notifyPortfolioBookDirty,
  jsonError: (message, status = 400) => jsonError(message, status),
});

/** GET members (any member). PATCH change role / DELETE remove (owner). */
export const onRequestGet = handlers.onRequestGet;
export const onRequestPatch = handlers.onRequestPatch;
export const onRequestDelete = handlers.onRequestDelete;
