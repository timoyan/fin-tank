import { PENDING_STORAGE_KEY } from "@/shared/auth/purgeLegacyLocalState";
import {
  normalizeLedgerReceipts,
  receiptUrlFromReceipts,
} from "@/shared/ledger/receiptHelpers";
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
  DEFAULT_TANK_TYPES,
  mergeTankTypesWithDefaults,
  normalizeTankTypeDef,
} from "@/shared/model/finance/tankTypes";
import type {
  Bank,
  BankBillPayment,
  CategoryGroup,
  CategoryItem,
  ExchangeRates,
  FundingLocation,
  Instrument,
  Ledger,
  LedgerCategory,
  LedgerCategoryTemplate,
  LedgerExpense,
  LedgerMember,
  LedgerMemberRole,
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
  SystemState,
  TankTypeDefinition,
  Transaction,
} from "@/shared/model/finance/types";
import {
  normalizeLedgerStatus,
  normalizeRetirementCashflowEvent,
  normalizeRetirementExternalAsset,
  normalizeRetirementPlan,
  seedDefaultLedgerCategories,
} from "@/shared/model/finance/types";
import { saneSyncWatermark } from "@/shared/sync/syncWatermark";

type RawRecord = Record<string, unknown>;

function asRecord(v: unknown): RawRecord | null {
  return v !== null && typeof v === "object" && !Array.isArray(v)
    ? (v as RawRecord)
    : null;
}

function asRecords(v: unknown): RawRecord[] {
  return Array.isArray(v)
    ? v.filter(
        (item): item is RawRecord =>
          item !== null && typeof item === "object" && !Array.isArray(item),
      )
    : [];
}
/** @deprecated Use storageKeyForUser; kept for purge detection */
export const STORAGE_KEY = "fin_tank_state";

export { PENDING_STORAGE_KEY as PERSIST_PENDING_KEY };

export const DEFAULT_STATE: SystemState = {
  banks: [],
  fundingLocations: [],
  tankTypes: [...DEFAULT_TANK_TYPES],
  groups: [],
  categories: [],
  transactions: [],
  schedules: [],
  instruments: [],
  positions: [],
  loans: [],
  loanRatePeriods: [],
  ledgers: [],
  ledgerCategories: [],
  ledgerCategoryTemplates: [],
  ledgerExpenses: [],
  ledgerMembers: [],
  ledgerParticipants: [],
  portfolioBooks: [],
  portfolioMembers: [],
  portfolioParticipants: [],
  portfolioCapitalEvents: [],
  portfolioInstruments: [],
  portfolioPositions: [],
  portfolioTrades: [],
  bankBillPayments: [],
  retirementPlans: [],
  retirementExternalAssets: [],
  retirementCashflowEvents: [],
  rates: {
    rates: { TWD: 1.0, USD: 0.0307, JPY: 4.65, EUR: 0.0285, CAD: 0.0428 },
    updated_at: Date.now(),
  },
  last_sync_time: 0,
  sync_cursor: null,
  sync_domain_versions: {},
};

/** Empty defaults — mock_data is harness-only, not loaded for anonymous/boot */
export const INITIAL_STATE: SystemState = DEFAULT_STATE;

function normalizeLedgerRole(r: unknown): LedgerMemberRole {
  if (r === "owner" || r === "editor" || r === "viewer") return r;
  return "viewer";
}

function normalizeLedger(t: RawRecord): Ledger {
  return {
    id: String(t.id ?? ""),
    name: String(t.name || "未命名共享帳本"),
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
    updated_at: Number(t.updated_at) || Date.now(),
    is_deleted: t.is_deleted === 1 ? 1 : 0,
  };
}

function normalizeLedgerCategory(c: RawRecord): LedgerCategory | null {
  const ledgerId = String(c.ledger_id || c.trip_id || "");
  const id = String(c.id || "");
  if (!ledgerId || !id) return null;
  return {
    id,
    ledger_id: ledgerId,
    name: String(c.name || "未命名"),
    updated_at: Number(c.updated_at) || Date.now(),
    is_deleted: c.is_deleted === 1 ? 1 : 0,
  };
}

function normalizeLedgerEntryType(v: unknown): "expense" | "income" {
  return v === "income" ? "income" : "expense";
}

function normalizeLedgerExpense(e: RawRecord): LedgerExpense {
  const entryType = normalizeLedgerEntryType(e.entry_type);
  const amountTwd = Number(e.amount_twd) || 0;
  const feeTwd = entryType === "income" ? 0 : Number(e.fee_twd) || 0;
  const legacyPayerId =
    typeof e.payer_user_id === "string" && e.payer_user_id
      ? e.payer_user_id
      : null;
  const { pay_splits, cost_shares } = hydrateLedgerSplits({
    entry_type: entryType,
    amount_twd: amountTwd,
    fee_twd: feeTwd,
    payer_user_id: legacyPayerId,
    pay_splits: e.pay_splits,
    cost_shares: e.cost_shares,
    pay_splits_json: e.pay_splits_json,
    cost_shares_json: e.cost_shares_json,
  });
  const primaryId = primaryPayerUserId(pay_splits) || legacyPayerId;
  const ledgerId = String(e.ledger_id || e.trip_id || "");
  const id = String(e.id ?? "");
  const updatedAt = Number(e.updated_at) || Date.now();
  const receipts = normalizeLedgerReceipts({
    receipts: e.receipts,
    receipts_json: e.receipts_json,
    receipt_url: e.receipt_url,
    updated_at: updatedAt,
  });
  const receipt_url =
    receiptUrlFromReceipts(ledgerId, id, receipts) ??
    (typeof e.receipt_url === "string" && e.receipt_url.trim()
      ? e.receipt_url.trim()
      : null);
  return {
    id,
    ledger_id: ledgerId,
    date: String(e.date ?? ""),
    category_id: String(e.category_id ?? ""),
    entry_type: entryType,
    amount_twd: amountTwd,
    amount_foreign: Number(e.amount_foreign) || 0,
    foreign_currency:
      typeof e.foreign_currency === "string" && e.foreign_currency
        ? e.foreign_currency
        : null,
    fee_twd: feeTwd,
    description: typeof e.description === "string" ? e.description : null,
    payer:
      typeof e.payer === "string" && e.payer.trim() ? e.payer.trim() : null,
    payer_user_id: primaryId,
    pay_splits,
    cost_shares,
    created_by:
      typeof e.created_by === "string" && e.created_by ? e.created_by : null,
    receipts,
    receipt_url,
    voice_note_url:
      typeof e.voice_note_url === "string" ? e.voice_note_url : null,
    source:
      receipts.length > 0
        ? "receipt"
        : e.source === "voice"
          ? "voice"
          : "manual",
    settled_tx_id: typeof e.settled_tx_id === "string" ? e.settled_tx_id : null,
    updated_at: updatedAt,
    is_deleted: e.is_deleted === 1 ? 1 : 0,
  };
}

function normalizeLedgerMember(m: RawRecord): LedgerMember {
  return {
    ledger_id: String(m.ledger_id || m.trip_id || ""),
    user_id: String(m.user_id ?? ""),
    role: normalizeLedgerRole(m.role),
    nickname: typeof m.nickname === "string" ? m.nickname : null,
    updated_at: Number(m.updated_at) || Date.now(),
  };
}

function normalizeLedgerParticipant(p: RawRecord): LedgerParticipant {
  return {
    ledger_id: String(p.ledger_id || ""),
    id: String(p.id || ""),
    display_name: String(p.display_name || "").trim() || "未命名",
    linked_user_id:
      typeof p.linked_user_id === "string" ? p.linked_user_id : null,
    updated_at: Number(p.updated_at) || Date.now(),
    is_deleted: p.is_deleted === 1 ? 1 : 0,
  };
}

/**
 * 舊 tripCategories 無 ledger_id：依每個 ledger 展開一份（新 id），
 * 並把費用 category_id 對應到展開後的 id；若無 ledger 則丟棄科目改靠 pull。
 */
function migrateCategoriesForLedgers(
  rawCats: RawRecord[],
  ledgers: Ledger[],
  expenses: LedgerExpense[],
): { categories: LedgerCategory[]; expenses: LedgerExpense[] } {
  const now = Date.now();
  const withLedgerId = rawCats
    .map(normalizeLedgerCategory)
    .filter((c): c is LedgerCategory => c != null);

  const missingLedgerId = rawCats.filter(
    (c) => Boolean(c.id) && !(c.ledger_id || c.trip_id),
  );

  if (missingLedgerId.length === 0) {
    return { categories: withLedgerId, expenses };
  }

  // 全域舊科目（無 ledger_id）→ 每個 ledger 複製一份
  if (ledgers.length === 0) {
    // 無法掛載：清空本地科目，等 sync pull（避免白屏／錯掛）
    return { categories: withLedgerId, expenses };
  }

  const idMapByLedger = new Map<string, Map<string, string>>();
  const expanded: LedgerCategory[] = [...withLedgerId];

  for (const ledger of ledgers) {
    if (ledger.is_deleted === 1) continue;
    const map = new Map<string, string>();
    for (const old of missingLedgerId) {
      const oldId = String(old.id ?? "");
      const newId = `ledcat_mig_${ledger.id.slice(0, 8)}_${oldId}_${Math.random().toString(36).slice(2, 6)}`;
      map.set(oldId, newId);
      expanded.push({
        id: newId,
        ledger_id: ledger.id,
        name: String(old.name || "未命名"),
        updated_at: typeof old.updated_at === "number" ? old.updated_at : now,
        is_deleted: old.is_deleted === 1 ? 1 : 0,
      });
    }
    idMapByLedger.set(ledger.id, map);
  }

  const remappedExpenses = expenses.map((e) => {
    const map = idMapByLedger.get(e.ledger_id);
    if (!map) return e;
    const nextId = map.get(e.category_id);
    return nextId ? { ...e, category_id: nextId } : e;
  });

  return { categories: expanded, expenses: remappedExpenses };
}

/**
 * Zustand persist `merge`：補齊欄位、v0→v1 科目遷移、tankTypes 預設注入。
 * 硬清舊旅行掛鉤：丟棄 transaction.trip_id；trips* → ledgers* 遷移。
 */
export function mergePersistedState(
  persistedState: unknown,
  initialState: SystemState,
): SystemState {
  const parsed = asRecord(persistedState);
  if (!parsed) return initialState;

  const rawGroups = asRecords(parsed.groups);
  let groups: CategoryGroup[] = rawGroups.map((g) => ({
    ...(g as unknown as CategoryGroup),
    updated_at: Number(g.updated_at) || Date.now(),
    is_deleted: g.is_deleted === 1 ? 1 : 0,
  }));

  const rawCategories = asRecords(parsed.categories);
  let categories: CategoryItem[] = rawCategories.map((c) => ({
    ...(c as unknown as CategoryItem),
    type:
      c.type === "income" || c.type === "expense"
        ? c.type
        : c.name === "月薪" || c.name === "額外收入"
          ? "income"
          : "expense",
    updated_at: Number(c.updated_at) || Date.now(),
    is_deleted: c.is_deleted === 1 ? 1 : 0,
  }));

  const banks: Bank[] = asRecords(parsed.banks).map((b) =>
    normalizeBank({
      id: String(b.id || ""),
      name: typeof b.name === "string" ? b.name : undefined,
      typical_statement_day: parseStatementDay(b.typical_statement_day),
      updated_at: Number(b.updated_at) || Date.now(),
      is_deleted: b.is_deleted === 1 ? 1 : 0,
    }),
  );

  // 008: 丟棄 localStorage 殘留 tanks；帳戶真相僅 fundingLocations
  const fundingLocations: FundingLocation[] = asRecords(
    parsed.fundingLocations,
  ).map((f) =>
    normalizeFundingLocation({
      ...(f as Partial<FundingLocation>),
      id: String(f.id || ""),
      updated_at: Number(f.updated_at) || Date.now(),
      is_deleted: f.is_deleted === 1 ? 1 : 0,
    }),
  );

  // 硬清：丟棄 trip_id；舊測試旅行交易不遷移；相容舊 *_tank_id
  let transactions: Transaction[] = asRecords(parsed.transactions)
    .filter((t) => !t.trip_id)
    .map((t) => {
      const { trip_id: _drop, source_tank_id, dest_tank_id, ...rest } = t;
      return {
        ...(rest as unknown as Transaction),
        source_funding_id: String(t.source_funding_id || source_tank_id || ""),
        dest_funding_id:
          t.dest_funding_id !== undefined
            ? (t.dest_funding_id as string | null)
            : dest_tank_id !== undefined
              ? (dest_tank_id as string | null)
              : null,
        kind: (t.kind as Transaction["kind"]) || "cash",
        position_id: typeof t.position_id === "string" ? t.position_id : null,
        quantity: typeof t.quantity === "number" ? t.quantity : null,
      };
    });

  let schedules: ScheduleRule[] = normalizeSchedules(
    asRecords(parsed.schedules) as unknown as ScheduleRule[],
  );

  // Personal instruments / positions（含 asset_class）
  const instruments: Instrument[] = asRecords(parsed.instruments).map((i) =>
    normalizeInstrument(i as Partial<Instrument>),
  );
  const positions: Position[] = asRecords(parsed.positions).map((p) =>
    normalizePosition(p as Partial<Position>),
  );
  const loans: Loan[] = asRecords(parsed.loans).map((l) =>
    normalizeLoan(l as Partial<Loan>),
  );
  const loanRatePeriods: LoanRatePeriod[] = asRecords(
    parsed.loanRatePeriods,
  ).map((p) => normalizeLoanRatePeriod(p as Partial<LoanRatePeriod>));
  const tankTypes: TankTypeDefinition[] = mergeTankTypesWithDefaults(
    asRecords(parsed.tankTypes).map((d) =>
      normalizeTankTypeDef({
        ...(d as Partial<TankTypeDefinition>),
        id: String(d.id ?? ""),
      }),
    ),
  );

  // trips* → ledgers*（相容舊 localStorage）
  const rawLedgers = asRecords(parsed.ledgers ?? parsed.trips);
  const rawCats = asRecords(parsed.ledgerCategories ?? parsed.tripCategories);
  const rawExpenses = asRecords(parsed.ledgerExpenses ?? parsed.tripExpenses);
  const rawMembers = asRecords(parsed.ledgerMembers ?? parsed.tripMembers);
  const rawParticipants = asRecords(parsed.ledgerParticipants);

  const ledgers: Ledger[] = rawLedgers.map(normalizeLedger);
  let ledgerExpenses: LedgerExpense[] = rawExpenses.map(normalizeLedgerExpense);
  const ledgerMembers: LedgerMember[] = rawMembers.map(normalizeLedgerMember);
  const ledgerParticipants: LedgerParticipant[] = rawParticipants
    .map(normalizeLedgerParticipant)
    .filter((p) => Boolean(p.ledger_id && p.id));

  const migrated = migrateCategoriesForLedgers(
    rawCats,
    ledgers,
    ledgerExpenses,
  );
  let ledgerCategories = migrated.categories;
  ledgerExpenses = migrated.expenses;

  // 有帳本卻完全沒科目（且非「清掉等 pull」的空帳本情境）：本地種子避免白屏
  const activeLedgers = ledgers.filter((l) => l.is_deleted !== 1);
  if (activeLedgers.length > 0 && ledgerCategories.length === 0) {
    const now = Date.now();
    ledgerCategories = activeLedgers.flatMap((l) =>
      seedDefaultLedgerCategories(l.id, now),
    );
  }

  // v0 → v1（舊巢狀 group/items → ID 關聯）
  if (
    !parsed.groups &&
    rawCategories.length > 0 &&
    typeof rawCategories[0].group === "string"
  ) {
    const newGroups: CategoryGroup[] = [];
    const newCategories: CategoryItem[] = [];

    for (const oldGroup of rawCategories) {
      const groupId = `group_${Math.random().toString(36).substring(2, 9)}`;
      newGroups.push({
        id: groupId,
        name: String(oldGroup.group ?? ""),
        updated_at: Date.now(),
        is_deleted: 0,
      });
      if (Array.isArray(oldGroup.items)) {
        for (const itemVal of oldGroup.items) {
          const itemStr = String(itemVal);
          const itemId = `cat_${Math.random().toString(36).substring(2, 9)}`;
          newCategories.push({
            id: itemId,
            group_id: groupId,
            name: itemStr,
            type:
              itemStr === "月薪" || itemStr === "額外收入"
                ? "income"
                : "expense",
            updated_at: Date.now(),
            is_deleted: 0,
          });
        }
      }
    }

    transactions = transactions.map((t) => {
      const legacy = t as Transaction & { category?: string };
      let catId = "unknown";
      const found = newCategories.find((c) => c.name === legacy.category);
      if (found) catId = found.id;
      const { category: _dropCat, ...rest } = legacy;
      return { ...rest, category_id: catId };
    });

    schedules = normalizeSchedules(
      schedules.map((s) => {
        const legacy = s as ScheduleRule & { category?: string };
        let catId = "unknown";
        const found = newCategories.find((c) => c.name === legacy.category);
        if (found) catId = found.id;
        const { category: _dropCat, ...rest } = legacy;
        return { ...rest, category_id: catId };
      }),
    );

    groups = newGroups;
    categories = newCategories;
  }

  // 去掉舊 trip*／tanks 鍵，避免 persist 再寫回
  const {
    trips: _t,
    tripCategories: _tc,
    tripExpenses: _te,
    tripMembers: _tm,
    tanks: _legacyTanks,
    bankStatementProfiles: _legacyProfiles,
    cathayDropRulesCarriedForward: _legacyCathayFlag,
    ...restParsed
  } = parsed;

  const rawRatesObj = asRecord(parsed.rates);
  const rawRatesMap = rawRatesObj ? asRecord(rawRatesObj.rates) : null;
  const mergedRates: ExchangeRates =
    rawRatesObj && rawRatesMap
      ? {
          ...(rawRatesObj as unknown as ExchangeRates),
          rates: {
            ...initialState.rates.rates,
            ...(rawRatesMap as Record<string, number>),
          },
        }
      : initialState.rates;

  const domainVersionsRecord = asRecord(parsed.sync_domain_versions);
  const syncDomainVersions: Record<string, number> = {};
  if (domainVersionsRecord) {
    for (const [k, v] of Object.entries(domainVersionsRecord)) {
      if (typeof v === "number") syncDomainVersions[k] = v;
    }
  }

  return {
    ...initialState,
    ...(restParsed as Partial<SystemState>),
    rates: mergedRates,
    last_sync_time: saneSyncWatermark(parsed.last_sync_time),
    sync_cursor:
      typeof parsed.sync_cursor === "string" ? parsed.sync_cursor : null,
    sync_domain_versions: syncDomainVersions,
    banks,
    fundingLocations,
    tankTypes,
    groups,
    categories,
    transactions,
    schedules,
    instruments,
    positions,
    loans,
    loanRatePeriods,
    ledgers,
    ledgerCategories,
    ledgerCategoryTemplates: asRecords(parsed.ledgerCategoryTemplates).map(
      (t): LedgerCategoryTemplate => ({
        id: String(t.id || ""),
        name: String(t.name || ""),
        names: Array.isArray(t.names)
          ? t.names.map((n: unknown) => String(n ?? ""))
          : typeof t.names_json === "string"
            ? (() => {
                try {
                  const parsedNames = JSON.parse(t.names_json);
                  return Array.isArray(parsedNames)
                    ? parsedNames.map((n: unknown) => String(n ?? ""))
                    : [];
                } catch {
                  return [];
                }
              })()
            : [],
        updated_at: Number(t.updated_at) || 0,
        is_deleted: t.is_deleted === 1 ? 1 : 0,
      }),
    ),
    ledgerExpenses,
    ledgerMembers,
    ledgerParticipants,
    portfolioBooks: asRecords(parsed.portfolioBooks).map((b) => ({
      ...(b as unknown as PortfolioBook),
      currency: b.currency === "USD" ? "USD" : "TWD",
    })),
    portfolioMembers: asRecords(
      parsed.portfolioMembers,
    ) as unknown as PortfolioMember[],
    portfolioParticipants: asRecords(
      parsed.portfolioParticipants,
    ) as unknown as PortfolioParticipant[],
    portfolioCapitalEvents: asRecords(
      parsed.portfolioCapitalEvents,
    ) as unknown as PortfolioCapitalEvent[],
    portfolioInstruments: asRecords(parsed.portfolioInstruments).map((i) =>
      normalizePortfolioInstrument(i),
    ) as PortfolioBookInstrument[],
    portfolioPositions: asRecords(parsed.portfolioPositions).map((p) =>
      normalizePortfolioPosition(p),
    ) as PortfolioBookPosition[],
    portfolioTrades: asRecords(parsed.portfolioTrades).map((t) =>
      normalizePortfolioTrade(t),
    ) as PortfolioBookTrade[],
    bankBillPayments: asRecords(
      parsed.bankBillPayments,
    ) as unknown as BankBillPayment[],
    retirementPlans: asRecords(parsed.retirementPlans).map((p) =>
      normalizeRetirementPlan(p),
    ),
    retirementExternalAssets: asRecords(parsed.retirementExternalAssets).map(
      (a) => normalizeRetirementExternalAsset(a),
    ),
    retirementCashflowEvents: asRecords(parsed.retirementCashflowEvents).map(
      (e) => normalizeRetirementCashflowEvent(e),
    ),
  };
}

/**
 * Persist write buffer only: rows with `updated_at > last_sync_time` plus sync
 * meta／rates. Read truth lives in RQ after slim pull; full array dumps bloat
 * localStorage and rehydrate as stale overlays.
 *
 * # ponytail: loses unsynced edits if `updated_at` was not bumped past
 * last_sync_time (same rule as outbound push).
 */
export const FINANCE_PERSIST_ENTITY_KEYS = [
  "banks",
  "fundingLocations",
  "tankTypes",
  "groups",
  "categories",
  "transactions",
  "schedules",
  "instruments",
  "positions",
  "loans",
  "loanRatePeriods",
  "ledgers",
  "ledgerCategories",
  "ledgerCategoryTemplates",
  "ledgerExpenses",
  "ledgerMembers",
  "ledgerParticipants",
  "portfolioBooks",
  "portfolioMembers",
  "portfolioParticipants",
  "portfolioCapitalEvents",
  "portfolioInstruments",
  "portfolioPositions",
  "portfolioTrades",
  "bankBillPayments",
  "retirementPlans",
  "retirementExternalAssets",
  "retirementCashflowEvents",
] as const;

export function partializeFinancePersist(
  state: SystemState,
): Partial<SystemState> {
  const since = state.last_sync_time || 0;
  const out: Partial<SystemState> = {
    last_sync_time: state.last_sync_time,
    sync_cursor: state.sync_cursor ?? null,
    rates: state.rates,
  };
  if (state.sync_domain_versions) {
    out.sync_domain_versions = state.sync_domain_versions;
  }
  for (const key of FINANCE_PERSIST_ENTITY_KEYS) {
    const rows = state[key];
    if (!Array.isArray(rows) || rows.length === 0) continue;
    const dirty = rows.filter(
      (r: { updated_at?: number }) => (r.updated_at || 0) > since,
    );
    if (dirty.length > 0) {
      (out as Record<string, unknown>)[key] = dirty;
    }
  }
  return out;
}
