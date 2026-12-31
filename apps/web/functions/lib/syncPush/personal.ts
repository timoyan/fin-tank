import {
  pushBanks,
  pushCategories,
  pushCategoryGroups,
  pushFundingLocations,
  pushLedgerCategoryTemplates,
  pushTankTypes,
  pushTransactions,
} from "#fn/syncPush/personal/core";
import {
  pushBankBillPayments,
  pushLoanRatePeriods,
  pushLoans,
  pushSchedules,
} from "#fn/syncPush/personal/extended";
import {
  pushInstruments,
  pushPositions,
} from "#fn/syncPush/personal/instruments";
import {
  pushRetirementCashflowEvents,
  pushRetirementExternalAssets,
  pushRetirementPlans,
} from "#fn/syncPush/personal/retirement";
import type { ChangeRow, SyncPushContext } from "#fn/syncPush/types";

/** Personal entities that run before ledger writes (preserves original statement order). */
export function applyPersonalCoreSyncPush(
  ctx: SyncPushContext,
  changes: Record<string, unknown>,
): void {
  // 008: ignore legacy `tanks` push (table may be dropped); funding_locations is truth.
  if (Array.isArray(changes.banks)) {
    pushBanks(ctx, changes.banks as ChangeRow[]);
  }
  if (Array.isArray(changes.fundingLocations)) {
    pushFundingLocations(ctx, changes.fundingLocations as ChangeRow[]);
  }
  if (Array.isArray(changes.tankTypes)) {
    pushTankTypes(ctx, changes.tankTypes as ChangeRow[]);
  }
  if (Array.isArray(changes.groups)) {
    pushCategoryGroups(ctx, changes.groups as ChangeRow[]);
  }
  if (Array.isArray(changes.categories)) {
    pushCategories(ctx, changes.categories as ChangeRow[]);
  }
  if (Array.isArray(changes.ledgerCategoryTemplates)) {
    pushLedgerCategoryTemplates(
      ctx,
      changes.ledgerCategoryTemplates as ChangeRow[],
    );
  }
  if (Array.isArray(changes.transactions)) {
    pushTransactions(ctx, changes.transactions as ChangeRow[]);
  }
}

/** Personal entities that run after ledger writes (preserves original statement order). */
export function applyPersonalExtendedSyncPush(
  ctx: SyncPushContext,
  changes: Record<string, unknown>,
): void {
  if (Array.isArray(changes.schedules)) {
    pushSchedules(ctx, changes.schedules as ChangeRow[]);
  }
  if (Array.isArray(changes.loans)) {
    pushLoans(ctx, changes.loans as ChangeRow[]);
  }
  if (Array.isArray(changes.instruments)) {
    pushInstruments(ctx, changes.instruments as ChangeRow[]);
  }
  if (Array.isArray(changes.positions)) {
    pushPositions(ctx, changes.positions as ChangeRow[]);
  }
  if (Array.isArray(changes.loanRatePeriods)) {
    pushLoanRatePeriods(ctx, changes.loanRatePeriods as ChangeRow[]);
  }
  if (Array.isArray(changes.bankBillPayments)) {
    pushBankBillPayments(ctx, changes.bankBillPayments as ChangeRow[]);
  }
  if (Array.isArray(changes.retirementPlans)) {
    pushRetirementPlans(ctx, changes.retirementPlans as ChangeRow[]);
  }
  if (Array.isArray(changes.retirementExternalAssets)) {
    pushRetirementExternalAssets(
      ctx,
      changes.retirementExternalAssets as ChangeRow[],
    );
  }
  if (Array.isArray(changes.retirementCashflowEvents)) {
    pushRetirementCashflowEvents(
      ctx,
      changes.retirementCashflowEvents as ChangeRow[],
    );
  }
}
