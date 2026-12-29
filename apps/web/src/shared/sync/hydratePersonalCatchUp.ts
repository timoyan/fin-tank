import { api } from "@/shared/api/apiClient";
import { mergeLwwRows } from "@/shared/lib/mergeLwwRows";
import {
  normalizeFundingKind,
  normalizeFundingLocation,
} from "@/shared/model/finance/fundingKinds";
import {
  normalizeLoan,
  normalizeLoanRatePeriod,
} from "@/shared/model/finance/loanEngine";
import {
  normalizeInstrument,
  normalizePosition,
} from "@/shared/model/finance/portfolio";
import { normalizeSchedules } from "@/shared/model/finance/scheduleNormalize";
import { todayLocalYmd } from "@/shared/model/finance/scheduleTime";
import { useFinanceStore } from "@/shared/model/finance/store";
import { normalizeTankTypeDef } from "@/shared/model/finance/tankTypes";
import type {
  CategoryItem,
  FundingLocation,
  Instrument,
  Loan,
  LoanRatePeriod,
  Position,
  ScheduleRule,
  TankTypeDefinition,
  Transaction,
  TransactionKind,
} from "@/shared/model/finance/types";

type RawRow = Record<string, unknown>;

async function getJson<T>(path: string): Promise<T | null> {
  try {
    return await api.get(path).json<T>();
  } catch (e) {
    console.warn(`Catch-up hydrate ${path} failed:`, e);
    return null;
  }
}

function updatedAt(raw: RawRow): number {
  return Number(raw.updated_at) || 0;
}

function deletedFlag(raw: RawRow): number {
  return raw.is_deleted === 1 ? 1 : 0;
}

function withServerTimestamp<T extends { updated_at: number }>(
  normalized: T,
  raw: RawRow,
): T {
  return { ...normalized, updated_at: updatedAt(raw) };
}

function minYmd(dates: string[]): string | null {
  let min: string | null = null;
  for (const d of dates) {
    if (!d || !/^\d{4}-\d{2}-\d{2}$/.test(d)) continue;
    if (min == null || d < min) min = d;
  }
  return min;
}

function itemToTx(row: RawRow): Transaction {
  return {
    id: String(row.id ?? ""),
    date: String(row.date ?? ""),
    amount: Number(row.amount) || 0,
    currency: (row.currency as Transaction["currency"]) || "TWD",
    exchange_rate: Number(row.exchange_rate) || 1,
    category_id: row.category_id == null ? "" : String(row.category_id),
    source_funding_id: String(row.source_funding_id ?? ""),
    dest_funding_id:
      row.dest_funding_id == null ? null : String(row.dest_funding_id),
    description: row.description == null ? null : String(row.description),
    kind: (row.kind as TransactionKind) || "cash",
    updated_at: updatedAt(row),
    is_deleted: deletedFlag(row),
    position_id: row.position_id == null ? null : String(row.position_id),
    quantity: row.quantity == null ? null : Number(row.quantity),
  };
}

/** Cap pages so a huge history cannot hang boot sync. */
const TX_PAGE_LIMIT = 100;
const TX_MAX_PAGES = 50;

async function fetchTransactionsRange(
  from: string,
  to: string,
): Promise<Transaction[]> {
  const out: Transaction[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < TX_MAX_PAGES; page += 1) {
    const cursorParam = cursor ? `&cursor=${encodeURIComponent(cursor)}` : "";
    const data = await getJson<{
      items?: RawRow[];
      next_cursor?: string;
    }>(
      `transactions?from=${from}&to=${to}&limit=${TX_PAGE_LIMIT}&exclude_buy_sell=0${cursorParam}`,
    );
    if (!data) break;
    for (const row of data.items || []) {
      const tx = itemToTx(row);
      if (tx.id) out.push(tx);
    }
    if (!data.next_cursor) break;
    cursor = data.next_cursor;
  }
  return out;
}

/**
 * After logout, Zustand is empty while sync pull omits personal entities
 * (P4). Catch-up engines only read the store — hydrate from dedicated GETs
 * first so re-login still posts due schedule／loan rows.
 */
export async function hydratePersonalCatchUpSources(): Promise<void> {
  const [
    schedulesData,
    loansData,
    fundingData,
    categoriesData,
    tankTypesData,
    instrumentsData,
    positionsData,
  ] = await Promise.all([
    getJson<{ schedules?: unknown[] }>("schedules"),
    getJson<{ loans?: RawRow[]; loanRatePeriods?: RawRow[] }>("loans"),
    getJson<{ fundingLocations?: RawRow[] }>("funding"),
    getJson<{ categories?: RawRow[] }>("categories"),
    getJson<{ tankTypes?: RawRow[] }>("tank-types"),
    getJson<{ instruments?: RawRow[] }>("instruments"),
    getJson<{ positions?: RawRow[] }>("positions"),
  ]);

  const remoteSchedules: ScheduleRule[] = schedulesData
    ? normalizeSchedules(schedulesData.schedules || [])
    : [];
  const remoteLoans: Loan[] = (loansData?.loans || []).map((raw) =>
    withServerTimestamp(normalizeLoan(raw), raw),
  );
  const remoteLoanRates: LoanRatePeriod[] = (
    loansData?.loanRatePeriods || []
  ).map((raw) => withServerTimestamp(normalizeLoanRatePeriod(raw), raw));
  const remoteFunding: FundingLocation[] = (
    fundingData?.fundingLocations || []
  ).map((raw) =>
    withServerTimestamp(
      normalizeFundingLocation({
        id: String(raw.id ?? ""),
        name: String(raw.name ?? ""),
        kind: normalizeFundingKind(raw.kind),
        bank_id: raw.bank_id == null ? null : String(raw.bank_id),
        currency: raw.currency == null ? "TWD" : String(raw.currency),
        balance: Number(raw.balance) || 0,
        card_last4: raw.card_last4 == null ? null : String(raw.card_last4),
        can_pay: raw.can_pay ? 1 : 0,
        updated_at: updatedAt(raw),
        is_deleted: deletedFlag(raw),
      }),
      raw,
    ),
  );
  const remoteCategories: CategoryItem[] = (
    categoriesData?.categories || []
  ).map((raw) => ({
    id: String(raw.id ?? ""),
    group_id: String(raw.group_id ?? ""),
    name: String(raw.name ?? ""),
    type: raw.type === "income" ? "income" : "expense",
    updated_at: updatedAt(raw),
    is_deleted: deletedFlag(raw),
  }));
  const remoteTankTypes: TankTypeDefinition[] = (
    tankTypesData?.tankTypes || []
  ).map((raw) =>
    withServerTimestamp(
      normalizeTankTypeDef({
        id: String(raw.id ?? ""),
        name: String(raw.name ?? ""),
        classification:
          raw.classification === "liability" ? "liability" : "asset",
        can_payoff: raw.can_payoff ? 1 : 0,
        can_use_for_investment: raw.can_use_for_investment ? 1 : 0,
        updated_at: updatedAt(raw),
        is_deleted: deletedFlag(raw),
      }),
      raw,
    ),
  );
  const remoteInstruments: Instrument[] = (
    instrumentsData?.instruments || []
  ).map((raw) => withServerTimestamp(normalizeInstrument(raw), raw));
  const remotePositions: Position[] = (positionsData?.positions || []).map(
    (raw) => withServerTimestamp(normalizePosition(raw), raw),
  );

  const state = useFinanceStore.getState();
  const schedules = mergeLwwRows(remoteSchedules, state.schedules);
  const loans = mergeLwwRows(remoteLoans, state.loans);
  const loanRatePeriods = mergeLwwRows(remoteLoanRates, state.loanRatePeriods);

  const today = todayLocalYmd();
  const rangeStarts: string[] = [];
  for (const s of schedules) {
    if (s.is_deleted === 1 || s.rule_model !== "v2" || s.is_paused === 1)
      continue;
    if (s.startDate) rangeStarts.push(s.startDate);
  }
  for (const l of loans) {
    if (l.is_deleted === 1 || l.status !== "open") continue;
    rangeStarts.push(l.debit_from_date || l.start_date || today);
  }
  const from = minYmd(rangeStarts);
  const remoteTxs =
    from != null ? await fetchTransactionsRange(from, today) : [];

  useFinanceStore.setState({
    schedules,
    loans,
    loanRatePeriods,
    fundingLocations: mergeLwwRows(remoteFunding, state.fundingLocations),
    categories: mergeLwwRows(remoteCategories, state.categories),
    tankTypes:
      remoteTankTypes.length > 0
        ? mergeLwwRows(remoteTankTypes, state.tankTypes)
        : state.tankTypes,
    instruments: mergeLwwRows(remoteInstruments, state.instruments),
    positions: mergeLwwRows(remotePositions, state.positions),
    transactions:
      remoteTxs.length > 0
        ? mergeLwwRows(remoteTxs, state.transactions)
        : state.transactions,
  });
}
