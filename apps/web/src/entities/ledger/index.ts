/**
 * Ledger entity — shared-ledger types + membership/receipt helpers.
 * Helpers live in `@/shared/ledger` so sync (shared) can use them without
 * shared → entities imports (FSD).
 */

export {
  canEditLedger,
  canManageLedger,
  ledgerMembersFor,
  ledgerParticipantsFor,
  memberLabel,
} from "@/shared/ledger/ledgerMembership";
export {
  getLedgerSettlement,
  getLedgerTotals,
} from "@/shared/model/finance/projections";
export type {
  Ledger,
  LedgerExpense,
  LedgerMember,
} from "@/shared/model/finance/types";
export { isLedgerStatusClosed } from "@/shared/model/finance/types";
