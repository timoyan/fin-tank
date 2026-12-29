import {
  isLedgerRole,
  isMemberRow,
  jsonError,
  normalizeInviteEmail,
  requireMembership,
} from "#fn/ledgers";
import { createInviteHandlers } from "#fn/sharing/inviteHandlers";

const DEFAULT_EXPIRY_MS = 7 * 24 * 60 * 60 * 1000;

const handlers = createInviteHandlers({
  kind: "ledger",
  paramKey: "ledgerId",
  idRequiredMessage: "ledgerId required",
  table: "ledger_invites",
  idColumn: "ledger_id",
  inviteIdPrefix: "linv",
  rejectInvalidEmail: true,
  requireMembership,
  isMemberRow: (v) => isMemberRow(v as Parameters<typeof isMemberRow>[0]),
  resolveRole: (bodyRole) =>
    bodyRole && isLedgerRole(bodyRole) && bodyRole !== "owner"
      ? bodyRole
      : "editor",
  normalizeEmail: normalizeInviteEmail,
  resolveMaxUses: (body) =>
    Math.min(Math.max(Number(body.max_uses) || 1, 1), 10),
  resolveExpiresAt: (now, body) => {
    const expiresIn =
      typeof body.expires_in_ms === "number" && body.expires_in_ms > 0
        ? Math.min(body.expires_in_ms, 30 * 24 * 60 * 60 * 1000)
        : DEFAULT_EXPIRY_MS;
    return now + expiresIn;
  },
  jsonError: (message, status = 400) => jsonError(message, status),
});

export const onRequestGet = handlers.onRequestGet;
export const onRequestPost = handlers.onRequestPost;
