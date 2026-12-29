import { notifyLedgerDirty } from "#fn/ledgerNotify";
import {
  isLedgerRole,
  isMemberRow,
  jsonError,
  requireMembership,
} from "#fn/ledgers";
import { createMemberHandlers } from "#fn/sharing/memberHandlers";

const handlers = createMemberHandlers({
  paramKey: "ledgerId",
  idRequiredMessage: "ledgerId required",
  membersTable: "ledger_members",
  containerTable: "ledgers",
  idColumn: "ledger_id",
  requireMembership,
  isMemberRow,
  isValidRole: isLedgerRole,
  notifyDirty: notifyLedgerDirty,
  jsonError: (message, status = 400) => jsonError(message, status),
});

/** GET members (any member). PATCH change role / DELETE remove (owner). */
export const onRequestGet = handlers.onRequestGet;
export const onRequestPatch = handlers.onRequestPatch;
export const onRequestDelete = handlers.onRequestDelete;
