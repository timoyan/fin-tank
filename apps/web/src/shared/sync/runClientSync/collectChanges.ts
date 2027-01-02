import {
  canEditLedger,
  canManageLedger,
} from "@/shared/ledger/ledgerMembership";
import { scheduleDatesToUtcPayload } from "@/shared/model/finance/scheduleTime";
import { isLedgerStatusClosed } from "@/shared/model/finance/types";
import type { FinanceStoreState } from "@/shared/sync/runClientSync/types";

function filterUpdatedSince<T extends { updated_at: number }>(
  rows: readonly T[] | undefined,
  pushSince: number,
): T[] {
  if (!rows) return [];
  return rows.filter((row) => row.updated_at > pushSince);
}

function collectSchedulesForPush(
  schedules: FinanceStoreState["schedules"],
  pushSince: number,
) {
  return schedules
    .filter((s) => s.updated_at > pushSince)
    .map((s) => {
      const utc = scheduleDatesToUtcPayload(s);
      return {
        ...s,
        timezone: utc.timezone,
        start_date: utc.start_date,
        end_date: utc.end_date,
        startDate: utc.start_date,
        endDate: utc.end_date,
      };
    });
}

function collectPersonalChanges(
  storeState: FinanceStoreState,
  pushSince: number,
) {
  return {
    banks: filterUpdatedSince(storeState.banks, pushSince),
    fundingLocations: filterUpdatedSince(
      storeState.fundingLocations,
      pushSince,
    ),
    tankTypes: filterUpdatedSince(storeState.tankTypes, pushSince),
    groups: filterUpdatedSince(storeState.groups, pushSince),
    categories: filterUpdatedSince(storeState.categories, pushSince),
    ledgerCategoryTemplates: filterUpdatedSince(
      storeState.ledgerCategoryTemplates,
      pushSince,
    ),
    transactions: filterUpdatedSince(storeState.transactions, pushSince),
    schedules: collectSchedulesForPush(storeState.schedules, pushSince),
    loans: filterUpdatedSince(storeState.loans, pushSince),
    loanRatePeriods: filterUpdatedSince(storeState.loanRatePeriods, pushSince),
    instruments: filterUpdatedSince(storeState.instruments, pushSince),
    positions: filterUpdatedSince(storeState.positions, pushSince),
    bankBillPayments: filterUpdatedSince(
      storeState.bankBillPayments,
      pushSince,
    ),
    retirementPlans: filterUpdatedSince(storeState.retirementPlans, pushSince),
    retirementExternalAssets: filterUpdatedSince(
      storeState.retirementExternalAssets,
      pushSince,
    ),
    retirementCashflowEvents: filterUpdatedSince(
      storeState.retirementCashflowEvents,
      pushSince,
    ),
  };
}

function canPushLedger(
  storeState: FinanceStoreState,
  userId: string,
  ledger: FinanceStoreState["ledgers"][number],
): boolean {
  return (
    canManageLedger(
      storeState.ledgerMembers,
      ledger.id,
      userId,
      ledger.owner_user_id,
    ) ||
    canEditLedger(
      storeState.ledgerMembers,
      ledger.id,
      userId,
      ledger.owner_user_id,
      ledger.sharing_paused,
      ledger.status,
    )
  );
}

function canPushLedgerCategory(
  storeState: FinanceStoreState,
  userId: string,
  category: FinanceStoreState["ledgerCategories"][number],
): boolean {
  const ledger = (storeState.ledgers || []).find(
    (t) => t.id === category.ledger_id,
  );
  if (isLedgerStatusClosed(ledger?.status)) return false;
  return canManageLedger(
    storeState.ledgerMembers,
    category.ledger_id,
    userId,
    ledger?.owner_user_id,
  );
}

function canPushLedgerExpense(
  storeState: FinanceStoreState,
  userId: string,
  expense: FinanceStoreState["ledgerExpenses"][number],
): boolean {
  const ledger = (storeState.ledgers || []).find(
    (t) => t.id === expense.ledger_id,
  );
  return canEditLedger(
    storeState.ledgerMembers,
    expense.ledger_id,
    userId,
    ledger?.owner_user_id,
    ledger?.sharing_paused,
    ledger?.status,
  );
}

function collectLedgerChanges(
  storeState: FinanceStoreState,
  pushSince: number,
  userId: string,
) {
  return {
    ledgers: filterUpdatedSince(storeState.ledgers, pushSince).filter((t) =>
      canPushLedger(storeState, userId, t),
    ),
    ledgerCategories: filterUpdatedSince(
      storeState.ledgerCategories,
      pushSince,
    ).filter((c) => canPushLedgerCategory(storeState, userId, c)),
    ledgerExpenses: filterUpdatedSince(
      storeState.ledgerExpenses,
      pushSince,
    ).filter((e) => canPushLedgerExpense(storeState, userId, e)),
    portfolioBooks: filterUpdatedSince(storeState.portfolioBooks, pushSince),
    portfolioCapitalEvents: filterUpdatedSince(
      storeState.portfolioCapitalEvents,
      pushSince,
    ),
    portfolioInstruments: filterUpdatedSince(
      storeState.portfolioInstruments,
      pushSince,
    ),
    portfolioPositions: filterUpdatedSince(
      storeState.portfolioPositions,
      pushSince,
    ),
    portfolioTrades: filterUpdatedSince(storeState.portfolioTrades, pushSince),
  };
}

const EMPTY_PERSONAL_CHANGES: ReturnType<typeof collectPersonalChanges> = {
  banks: [],
  fundingLocations: [],
  tankTypes: [],
  groups: [],
  categories: [],
  ledgerCategoryTemplates: [],
  transactions: [],
  schedules: [],
  loans: [],
  loanRatePeriods: [],
  instruments: [],
  positions: [],
  bankBillPayments: [],
  retirementPlans: [],
  retirementExternalAssets: [],
  retirementCashflowEvents: [],
};

const EMPTY_LEDGER_CHANGES: ReturnType<typeof collectLedgerChanges> = {
  ledgers: [],
  ledgerCategories: [],
  ledgerExpenses: [],
  portfolioBooks: [],
  portfolioCapitalEvents: [],
  portfolioInstruments: [],
  portfolioPositions: [],
  portfolioTrades: [],
};

export function collectLocalChanges(
  storeState: FinanceStoreState,
  options: {
    pushSince: number;
    userId: string;
    wantPersonal: boolean;
    wantLedgers: boolean;
  },
) {
  const personal = options.wantPersonal
    ? collectPersonalChanges(storeState, options.pushSince)
    : EMPTY_PERSONAL_CHANGES;
  const ledgers = options.wantLedgers
    ? collectLedgerChanges(storeState, options.pushSince, options.userId)
    : EMPTY_LEDGER_CHANGES;
  return { ...personal, ...ledgers };
}

export type LocalSyncChanges = ReturnType<typeof collectLocalChanges>;

export function hasAnyLocalChanges(localChanges: LocalSyncChanges): boolean {
  return Object.values(localChanges).some((rows) => rows.length > 0);
}

export function getMaxOutboundUpdatedAt(
  localChanges: LocalSyncChanges,
): number {
  let max = 0;
  for (const rows of Object.values(localChanges)) {
    for (const row of rows as { updated_at?: number }[]) {
      const u = Number(row?.updated_at) || 0;
      if (u > max) max = u;
    }
  }
  return max;
}
