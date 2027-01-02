import type {
  FinanceActions,
  StoreGet,
  StoreSet,
} from "@/shared/model/finance/financeActions/types";
import {
  normalizeBank,
  normalizeFundingLocation,
  parseStatementDay,
} from "@/shared/model/finance/fundingKinds";
import {
  hydrateLedgerSplits,
  primaryPayerUserId,
} from "@/shared/model/finance/ledgerSplits";
import {
  normalizeLoan,
  normalizeLoanRatePeriod,
} from "@/shared/model/finance/loanEngine";
import {
  isPersonalInvestmentTransaction,
  normalizeInstrument,
  normalizePosition,
} from "@/shared/model/finance/portfolio";
import {
  normalizePortfolioInstrument,
  normalizePortfolioPosition,
  normalizePortfolioTrade,
} from "@/shared/model/finance/portfolioBookHoldings";
import { normalizeSchedules } from "@/shared/model/finance/scheduleNormalize";
import {
  mergeTankTypesWithDefaults,
  normalizeTankTypeDef,
} from "@/shared/model/finance/tankTypes";
import type {
  Bank,
  BankBillPayment,
  CategoryGroup,
  CategoryItem,
  FundingLocation,
  Instrument,
  Ledger,
  LedgerCategory,
  LedgerCategoryTemplate,
  LedgerExpense,
  LedgerMember,
  LedgerParticipant,
  Loan,
  LoanRatePeriod,
  PortfolioBook,
  PortfolioBookInstrument,
  PortfolioBookPosition,
  PortfolioBookTrade,
  PortfolioCapitalEvent,
  PortfolioMember,
  PortfolioParticipant,
  Position,
  ScheduleRule,
  TankTypeDefinition,
  Transaction,
} from "@/shared/model/finance/types";
import {
  normalizeLedgerStatus,
  normalizeRetirementCashflowEvent,
  normalizeRetirementExternalAsset,
  normalizeRetirementPlan,
} from "@/shared/model/finance/types";

type RawRow = Record<string, unknown>;

function asRows(v: unknown): RawRow[] {
  return Array.isArray(v)
    ? v.filter(
        (item): item is RawRow =>
          item !== null && typeof item === "object" && !Array.isArray(item),
      )
    : [];
}

function normalizeLedgerRow(t: RawRow): Ledger {
  return {
    id: String(t.id ?? ""),
    name: String(t.name ?? ""),
    start_date: String(t.start_date ?? ""),
    end_date: typeof t.end_date === "string" ? t.end_date : null,
    note: typeof t.note === "string" ? t.note : null,
    status: normalizeLedgerStatus(t.status),
    owner_user_id:
      typeof t.owner_user_id === "string" && t.owner_user_id
        ? t.owner_user_id
        : typeof t.user_id === "string" && t.user_id
          ? t.user_id
          : null,
    sharing_paused: t.sharing_paused === 1 ? 1 : 0,
    sharing_paused_at:
      typeof t.sharing_paused_at === "number" ? t.sharing_paused_at : null,
    updated_at: Number(t.updated_at) || 0,
    is_deleted: t.is_deleted === 1 ? 1 : 0,
  };
}

function mergeList<T extends { id: string; updated_at: number }>(
  localList: T[],
  serverList: T[] | undefined,
): T[] {
  if (!serverList || serverList.length === 0) return localList;
  const map = new Map(localList.map((item) => [item.id, item]));
  for (const sItem of serverList) {
    const lItem = map.get(sItem.id);
    if (!lItem || sItem.updated_at > lItem.updated_at) {
      map.set(sItem.id, sItem);
    }
  }
  return Array.from(map.values());
}

export function createMergeServerActions(
  set: StoreSet,
  get: StoreGet,
): Partial<FinanceActions> {
  return {
    mergeServerData: (serverData, serverTimestamp, options) => {
      const state = get();
      const updateSyncTime = options?.updateSyncTime !== false;
      const updateCursor = options?.updateCursor === true;

      const serverBanks: Bank[] = asRows(serverData.banks).map((b) => {
        const updatedAt = Number(b.updated_at) || 0;
        return {
          ...normalizeBank({
            id: String(b.id || ""),
            name: typeof b.name === "string" ? b.name : undefined,
            typical_statement_day: parseStatementDay(b.typical_statement_day),
            updated_at: updatedAt,
            is_deleted: b.is_deleted === 1 ? 1 : 0,
          }),
          updated_at: updatedAt,
        };
      });
      const mergedBanks = mergeList(state.banks || [], serverBanks);

      const serverFunding: FundingLocation[] = asRows(
        serverData.fundingLocations,
      ).map((f) => {
        const updatedAt = Number(f.updated_at) || 0;
        return {
          ...normalizeFundingLocation({
            ...(f as Partial<FundingLocation>),
            id: String(f.id || ""),
            updated_at: updatedAt,
            is_deleted: f.is_deleted === 1 ? 1 : 0,
          }),
          updated_at: updatedAt,
        };
      });

      const serverTankTypes: TankTypeDefinition[] = asRows(
        serverData.tankTypes,
      ).map((d) => {
        const updatedAt = Number(d.updated_at) || 0;
        return {
          ...normalizeTankTypeDef({
            ...(d as Partial<TankTypeDefinition>),
            id: String(d.id ?? ""),
          }),
          updated_at: updatedAt,
        };
      });

      const serverTemplates: LedgerCategoryTemplate[] = asRows(
        serverData.ledgerCategoryTemplates,
      ).map((t) => {
        let names: string[] = [];
        if (Array.isArray(t.names)) {
          names = t.names.map((n: unknown) => String(n ?? ""));
        } else if (typeof t.names_json === "string" && t.names_json) {
          try {
            const parsed = JSON.parse(t.names_json);
            if (Array.isArray(parsed)) {
              names = parsed.map((n: unknown) => String(n ?? ""));
            }
          } catch {
            names = [];
          }
        }
        return {
          id: String(t.id || ""),
          name: String(t.name || ""),
          names,
          updated_at: Number(t.updated_at) || 0,
          is_deleted: t.is_deleted === 1 ? 1 : 0,
        };
      });

      const serverTransactions = asRows(serverData.transactions)
        .filter(
          (t) =>
            t.is_deleted === 1 ||
            isPersonalInvestmentTransaction(t as unknown as Transaction),
        )
        .map((t) => t as unknown as Transaction);

      const serverInstruments: Instrument[] = asRows(
        serverData.instruments,
      ).map((i) => normalizeInstrument(i as Partial<Instrument>));

      const serverPositions: Position[] = asRows(serverData.positions).map(
        (p) => normalizePosition(p as Partial<Position>),
      );

      const serverLoans: Loan[] = asRows(serverData.loans).map((l) =>
        normalizeLoan(l as Partial<Loan>),
      );

      const serverLoanPeriods: LoanRatePeriod[] = asRows(
        serverData.loanRatePeriods,
      ).map((p) => normalizeLoanRatePeriod(p as Partial<LoanRatePeriod>));

      const serverBillPayments: BankBillPayment[] = asRows(
        serverData.bankBillPayments,
      ).map((p) => ({
        id: String(p.id || ""),
        user_id: String(p.user_id || ""),
        bank_id: String(p.bank_id || ""),
        bill_year_month: String(p.bill_year_month || ""),
        amount: Number(p.amount) || 0,
        currency: "TWD" as const,
        debit_funding_id: String(p.debit_funding_id || ""),
        paid_at: Number(p.paid_at) || 0,
        note: p.note != null && p.note !== "" ? String(p.note) : undefined,
        updated_at: Number(p.updated_at) || 0,
        is_deleted: p.is_deleted === 1 ? 1 : 0,
      }));

      const serverLedgers: Ledger[] = asRows(
        serverData.ledgers || serverData.trips,
      ).map(normalizeLedgerRow);

      const serverLedgerCategories: LedgerCategory[] = asRows(
        serverData.ledgerCategories || serverData.tripCategories,
      ).map((c) => ({
        ...(c as unknown as LedgerCategory),
        ledger_id: String(c.ledger_id || c.trip_id || ""),
      }));

      const serverLedgerExpenses: LedgerExpense[] = asRows(
        serverData.ledgerExpenses || serverData.tripExpenses,
      ).map((e) => {
        const entryType = e.entry_type === "income" ? "income" : "expense";
        const amountTwd = Number(e.amount_twd) || 0;
        const feeTwd = entryType === "income" ? 0 : Number(e.fee_twd) || 0;
        const payerUserId =
          typeof e.payer_user_id === "string" && e.payer_user_id
            ? e.payer_user_id
            : null;
        const { pay_splits, cost_shares } = hydrateLedgerSplits({
          entry_type: entryType,
          amount_twd: amountTwd,
          fee_twd: feeTwd,
          payer_user_id: payerUserId,
          pay_splits: e.pay_splits,
          cost_shares: e.cost_shares,
          pay_splits_json: e.pay_splits_json,
          cost_shares_json: e.cost_shares_json,
        });
        return {
          ...(e as unknown as LedgerExpense),
          ledger_id: String(e.ledger_id || e.trip_id || ""),
          entry_type: entryType,
          amount_twd: amountTwd,
          fee_twd: feeTwd,
          payer_user_id: primaryPayerUserId(pay_splits) || payerUserId,
          pay_splits,
          cost_shares,
          created_by: typeof e.created_by === "string" ? e.created_by : null,
        };
      });

      const serverPortfolioBooks: PortfolioBook[] = asRows(
        serverData.portfolioBooks,
      ).map((b) => ({
        id: String(b.id ?? ""),
        name: String(b.name ?? ""),
        currency: b.currency === "USD" ? "USD" : "TWD",
        status: normalizeLedgerStatus(b.status),
        owner_user_id:
          typeof b.owner_user_id === "string" && b.owner_user_id
            ? b.owner_user_id
            : typeof b.user_id === "string" && b.user_id
              ? b.user_id
              : null,
        sharing_paused: (b.sharing_paused === 1 ? 1 : 0) as 0 | 1,
        sharing_paused_at:
          typeof b.sharing_paused_at === "number" ? b.sharing_paused_at : null,
        updated_at: Number(b.updated_at) || 0,
        is_deleted: b.is_deleted === 1 ? 1 : 0,
      }));

      const serverPortfolioEvents: PortfolioCapitalEvent[] = asRows(
        serverData.portfolioCapitalEvents,
      ).map((e) => ({
        id: String(e.id || ""),
        book_id: String(e.book_id || ""),
        kind: e.kind === "withdraw" || e.kind === "pnl" ? e.kind : "contribute",
        member_user_id: e.member_user_id ? String(e.member_user_id) : null,
        participant_id: e.participant_id ? String(e.participant_id) : null,
        amount: Number(e.amount) || 0,
        currency: e.currency === "USD" ? "USD" : "TWD",
        note: typeof e.note === "string" ? e.note : null,
        created_by: typeof e.created_by === "string" ? e.created_by : null,
        date: String(e.date || ""),
        updated_at: Number(e.updated_at) || 0,
        is_deleted: e.is_deleted === 1 ? 1 : 0,
      }));

      const serverPortfolioInstruments: PortfolioBookInstrument[] = asRows(
        serverData.portfolioInstruments,
      ).map((i) => normalizePortfolioInstrument(i));

      const serverPortfolioPositions: PortfolioBookPosition[] = asRows(
        serverData.portfolioPositions,
      ).map((p) => normalizePortfolioPosition(p));

      const serverPortfolioTrades: PortfolioBookTrade[] = asRows(
        serverData.portfolioTrades,
      ).map((t) => normalizePortfolioTrade(t));

      set({
        banks: mergedBanks,
        fundingLocations: mergeList(
          state.fundingLocations || [],
          serverFunding,
        ),
        tankTypes: mergeTankTypesWithDefaults(
          mergeList(state.tankTypes || [], serverTankTypes),
        ),
        groups: mergeList(
          state.groups,
          asRows(serverData.groups) as unknown as CategoryGroup[],
        ),
        categories: mergeList(
          state.categories,
          asRows(serverData.categories) as unknown as CategoryItem[],
        ),
        ledgerCategoryTemplates: mergeList(
          state.ledgerCategoryTemplates || [],
          serverTemplates,
        ),
        // 096＋106: sync pull no longer ships transactions（cash or invest）.
        // Keep local cash／optimistic invest; merge only if server rows present.
        transactions: mergeList(state.transactions, serverTransactions),
        schedules: normalizeSchedules(
          mergeList(
            state.schedules,
            asRows(serverData.schedules) as unknown as ScheduleRule[],
          ),
        ),
        instruments: mergeList(state.instruments || [], serverInstruments),
        positions: mergeList(state.positions || [], serverPositions),
        loans: mergeList(state.loans || [], serverLoans),
        loanRatePeriods: mergeList(
          state.loanRatePeriods || [],
          serverLoanPeriods,
        ),
        bankBillPayments: mergeList(
          state.bankBillPayments || [],
          serverBillPayments,
        ),
        retirementPlans: mergeList(
          state.retirementPlans || [],
          asRows(serverData.retirementPlans).map((p) =>
            normalizeRetirementPlan(p),
          ),
        ),
        retirementExternalAssets: mergeList(
          state.retirementExternalAssets || [],
          asRows(serverData.retirementExternalAssets).map((a) =>
            normalizeRetirementExternalAsset(a),
          ),
        ),
        retirementCashflowEvents: mergeList(
          state.retirementCashflowEvents || [],
          asRows(serverData.retirementCashflowEvents).map((e) =>
            normalizeRetirementCashflowEvent(e),
          ),
        ),
        ledgers: mergeList(
          (state.ledgers || []).map((l) =>
            normalizeLedgerRow(l as unknown as RawRow),
          ),
          serverLedgers,
        ),
        ledgerCategories: mergeList(
          state.ledgerCategories || [],
          serverLedgerCategories,
        ),
        ledgerExpenses: mergeList(
          state.ledgerExpenses || [],
          serverLedgerExpenses,
        ),
        ledgerMembers: (() => {
          const map = new Map(
            (state.ledgerMembers || []).map((m) => [
              `${m.ledger_id}:${m.user_id}`,
              m,
            ]),
          );
          for (const raw of asRows(
            serverData.ledgerMembers || serverData.tripMembers,
          )) {
            const ledgerId = String(raw.ledger_id || raw.trip_id || "");
            const userId = String(raw.user_id || "");
            const updatedAt = Number(raw.updated_at) || 0;
            const key = `${ledgerId}:${userId}`;
            const prev = map.get(key);
            if (!prev || updatedAt > prev.updated_at) {
              map.set(key, {
                ledger_id: ledgerId,
                user_id: userId,
                role:
                  raw.role === "owner" ||
                  raw.role === "editor" ||
                  raw.role === "viewer"
                    ? raw.role
                    : "viewer",
                nickname:
                  typeof raw.nickname === "string" ? raw.nickname : null,
                updated_at: updatedAt,
              } satisfies LedgerMember);
            }
          }
          return Array.from(map.values());
        })(),
        ledgerParticipants: (() => {
          const map = new Map(
            (state.ledgerParticipants || []).map((p) => [
              `${p.ledger_id}:${p.id}`,
              p,
            ]),
          );
          for (const raw of asRows(serverData.ledgerParticipants)) {
            const ledgerId =
              typeof raw.ledger_id === "string" ? raw.ledger_id : "";
            const id = typeof raw.id === "string" ? raw.id : "";
            if (!ledgerId || !id) continue;
            const updatedAt = Number(raw.updated_at) || 0;
            const key = `${ledgerId}:${id}`;
            const prev = map.get(key);
            if (!prev || updatedAt > prev.updated_at) {
              map.set(key, {
                ledger_id: ledgerId,
                id,
                display_name: String(raw.display_name || "").trim() || "未命名",
                linked_user_id:
                  typeof raw.linked_user_id === "string"
                    ? raw.linked_user_id
                    : null,
                updated_at: updatedAt,
                is_deleted: raw.is_deleted === 1 ? 1 : 0,
              } satisfies LedgerParticipant);
            }
          }
          return Array.from(map.values());
        })(),
        portfolioBooks: mergeList(
          state.portfolioBooks || [],
          serverPortfolioBooks,
        ),
        portfolioCapitalEvents: mergeList(
          state.portfolioCapitalEvents || [],
          serverPortfolioEvents,
        ),
        portfolioInstruments: mergeList(
          state.portfolioInstruments || [],
          serverPortfolioInstruments,
        ),
        portfolioPositions: mergeList(
          state.portfolioPositions || [],
          serverPortfolioPositions,
        ),
        portfolioTrades: mergeList(
          state.portfolioTrades || [],
          serverPortfolioTrades,
        ),
        portfolioMembers: (() => {
          const map = new Map(
            (state.portfolioMembers || []).map((m) => [
              `${m.book_id}:${m.user_id}`,
              m,
            ]),
          );
          for (const raw of asRows(serverData.portfolioMembers)) {
            const bookId = String(raw.book_id || "");
            const userId = String(raw.user_id || "");
            const updatedAt = Number(raw.updated_at) || 0;
            const key = `${bookId}:${userId}`;
            const prev = map.get(key);
            if (!prev || updatedAt > prev.updated_at) {
              map.set(key, {
                book_id: bookId,
                user_id: userId,
                role:
                  raw.role === "owner" ||
                  raw.role === "editor" ||
                  raw.role === "viewer"
                    ? raw.role
                    : "viewer",
                nickname:
                  typeof raw.nickname === "string" ? raw.nickname : null,
                updated_at: updatedAt,
              } satisfies PortfolioMember);
            }
          }
          return Array.from(map.values());
        })(),
        portfolioParticipants: (() => {
          const map = new Map(
            (state.portfolioParticipants || []).map((p) => [
              `${p.book_id}:${p.id}`,
              p,
            ]),
          );
          for (const raw of asRows(serverData.portfolioParticipants)) {
            const bookId = String(raw.book_id || "");
            const id = String(raw.id || "");
            const updatedAt = Number(raw.updated_at) || 0;
            const key = `${bookId}:${id}`;
            const prev = map.get(key);
            if (!prev || updatedAt > prev.updated_at) {
              map.set(key, {
                book_id: bookId,
                id,
                display_name: String(raw.display_name || ""),
                linked_user_id:
                  typeof raw.linked_user_id === "string"
                    ? raw.linked_user_id
                    : null,
                updated_at: updatedAt,
                is_deleted: raw.is_deleted === 1 ? 1 : 0,
              } satisfies PortfolioParticipant);
            }
          }
          return Array.from(map.values());
        })(),
        ...(updateSyncTime ? { last_sync_time: serverTimestamp } : {}),
        ...(updateCursor
          ? { sync_cursor: serverData.next_cursor ?? null }
          : {}),
      });
    },
  };
}
