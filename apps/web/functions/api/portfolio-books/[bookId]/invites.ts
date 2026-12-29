import {
  isPortfolioMemberRow,
  isPortfolioRole,
  jsonError,
  normalizePortfolioInviteEmail,
  requirePortfolioMembership,
} from "#fn/portfolioBooks";
import { createInviteHandlers } from "#fn/sharing/inviteHandlers";

const DEFAULT_EXPIRY_MS = 7 * 24 * 60 * 60 * 1000;

const handlers = createInviteHandlers({
  kind: "portfolio",
  paramKey: "bookId",
  idRequiredMessage: "bookId required",
  table: "portfolio_invites",
  idColumn: "book_id",
  inviteIdPrefix: "pinv",
  rejectInvalidEmail: false,
  requireMembership: requirePortfolioMembership,
  isMemberRow: (v) =>
    isPortfolioMemberRow(v as Parameters<typeof isPortfolioMemberRow>[0]),
  resolveRole: (bodyRole) =>
    bodyRole && isPortfolioRole(bodyRole) && bodyRole !== "owner"
      ? bodyRole
      : "editor",
  normalizeEmail: normalizePortfolioInviteEmail,
  resolveMaxUses: (body) =>
    typeof body.max_uses === "number" && body.max_uses > 0
      ? Math.min(10, Math.floor(body.max_uses))
      : 1,
  resolveExpiresAt: (now, body) =>
    now +
    (typeof body.expires_in_ms === "number" && body.expires_in_ms > 0
      ? body.expires_in_ms
      : DEFAULT_EXPIRY_MS),
  jsonError: (message, status = 400) => jsonError(message, status),
});

export const onRequestGet = handlers.onRequestGet;
export const onRequestPost = handlers.onRequestPost;
