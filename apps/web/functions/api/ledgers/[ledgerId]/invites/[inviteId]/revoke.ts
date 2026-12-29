import { isMemberRow, jsonError, requireMembership } from "#fn/ledgers";
import { createInviteRevokeHandler } from "#fn/sharing/inviteHandlers";

/** POST: revoke invite (owner only). Immediate invalidate. */
export const onRequestPost = createInviteRevokeHandler({
  paramKey: "ledgerId",
  idsRequiredMessage: "ledgerId and inviteId required",
  table: "ledger_invites",
  idColumn: "ledger_id",
  requireMembership,
  isMemberRow,
  jsonError: (message, status = 400) => jsonError(message, status),
});
