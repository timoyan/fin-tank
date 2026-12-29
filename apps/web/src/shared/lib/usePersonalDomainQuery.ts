import { useMemo } from "react";
import { queryKeys } from "@/shared/api/queryKeys";
import { mergeLwwRows } from "@/shared/lib/mergeLwwRows";
import { useMergedReadQuery } from "@/shared/lib/useMergedReadQuery";
import { usePersonalGetQuery } from "@/shared/lib/usePersonalGetQuery";
import {
  normalizeLoan,
  normalizeLoanRatePeriod,
} from "@/shared/model/finance/loanEngine";
import {
  normalizeInstrument,
  normalizePosition,
} from "@/shared/model/finance/portfolio";
import { normalizeSchedules } from "@/shared/model/finance/scheduleNormalize";
import type {
  BankBillPayment,
  Instrument,
  Loan,
  LoanRatePeriod,
  Position,
  RetirementCashflowEvent,
  RetirementExternalAsset,
  RetirementPlan,
  ScheduleRule,
} from "@/shared/model/finance/types";
import {
  normalizeRetirementCashflowEvent,
  normalizeRetirementExternalAsset,
  normalizeRetirementPlan,
} from "@/shared/model/finance/types";

const EMPTY_INSTRUMENTS: Instrument[] = [];
const EMPTY_POSITIONS: Position[] = [];
const EMPTY_LOANS: Loan[] = [];
const EMPTY_LOAN_RATE_PERIODS: LoanRatePeriod[] = [];
const EMPTY_SCHEDULES: ScheduleRule[] = [];
const EMPTY_BANK_BILL_PAYMENTS: BankBillPayment[] = [];
const EMPTY_RETIREMENT_PLANS: RetirementPlan[] = [];
const EMPTY_RETIREMENT_EXTERNAL_ASSETS: RetirementExternalAsset[] = [];
const EMPTY_RETIREMENT_CASHFLOW_EVENTS: RetirementCashflowEvent[] = [];

export type RetirementDomainPayload = {
  retirementPlans: RetirementPlan[];
  retirementExternalAssets: RetirementExternalAsset[];
  retirementCashflowEvents: RetirementCashflowEvent[];
};

const EMPTY_RETIREMENT_DOMAIN: RetirementDomainPayload = {
  retirementPlans: EMPTY_RETIREMENT_PLANS,
  retirementExternalAssets: EMPTY_RETIREMENT_EXTERNAL_ASSETS,
  retirementCashflowEvents: EMPTY_RETIREMENT_CASHFLOW_EVENTS,
};

export type LoansCatalog = {
  loans: Loan[];
  loanRatePeriods: LoanRatePeriod[];
};

const EMPTY_LOANS_CATALOG: LoansCatalog = {
  loans: EMPTY_LOANS,
  loanRatePeriods: EMPTY_LOAN_RATE_PERIODS,
};

type RawRow = Record<string, unknown>;

function rowId(raw: RawRow): string {
  return String(raw.id ?? "");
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

function instrumentsFromApi(data: { instruments?: RawRow[] }): Instrument[] {
  return (data.instruments || []).map((raw) =>
    withServerTimestamp(normalizeInstrument(raw), raw),
  );
}

function positionsFromApi(data: { positions?: RawRow[] }): Position[] {
  return (data.positions || []).map((raw) =>
    withServerTimestamp(normalizePosition(raw), raw),
  );
}

function loansCatalogFromApi(data: {
  loans?: RawRow[];
  loanRatePeriods?: RawRow[];
}): LoansCatalog {
  return {
    loans: (data.loans || []).map((raw) =>
      withServerTimestamp(normalizeLoan(raw), raw),
    ),
    loanRatePeriods: (data.loanRatePeriods || []).map((raw) =>
      withServerTimestamp(normalizeLoanRatePeriod(raw), raw),
    ),
  };
}

function schedulesFromApi(data: { schedules?: RawRow[] }): ScheduleRule[] {
  return normalizeSchedules(data.schedules || []);
}

function bankBillPaymentsFromApi(data: {
  bankBillPayments?: RawRow[];
}): BankBillPayment[] {
  return (data.bankBillPayments || []).map((raw) => ({
    id: rowId(raw),
    user_id: String(raw.user_id ?? ""),
    bank_id: String(raw.bank_id ?? ""),
    bill_year_month: String(raw.bill_year_month ?? ""),
    amount: Number(raw.amount) || 0,
    currency: "TWD" as const,
    debit_funding_id: String(raw.debit_funding_id ?? ""),
    paid_at: Number(raw.paid_at) || 0,
    note: raw.note != null && raw.note !== "" ? String(raw.note) : undefined,
    updated_at: updatedAt(raw),
    is_deleted: deletedFlag(raw),
  }));
}

/** GET /api/instruments */
export function useInstrumentsQuery(enabled = true) {
  return usePersonalGetQuery(
    queryKeys.personal.catalog.instruments,
    "instruments",
    instrumentsFromApi,
    "無法載入投資標的",
    EMPTY_INSTRUMENTS,
    enabled,
  );
}

/** GET /api/positions */
export function usePositionsQuery(enabled = true) {
  return usePersonalGetQuery(
    queryKeys.personal.catalog.positions,
    "positions",
    positionsFromApi,
    "無法載入持倉",
    EMPTY_POSITIONS,
    enabled,
  );
}

/** GET /api/loans — loans and rate periods in one payload */
export function useLoansCatalogQuery(enabled = true) {
  return usePersonalGetQuery(
    queryKeys.personal.catalog.loans,
    "loans",
    loansCatalogFromApi,
    "無法載入貸款資料",
    EMPTY_LOANS_CATALOG,
    enabled,
  );
}

/** GET /api/schedules */
export function useSchedulesQuery(enabled = true) {
  return usePersonalGetQuery(
    queryKeys.personal.catalog.schedules,
    "schedules",
    schedulesFromApi,
    "無法載入排程",
    EMPTY_SCHEDULES,
    enabled,
  );
}

/** GET /api/bank-bill-payments */
export function useBankBillPaymentsQuery(enabled = true) {
  return usePersonalGetQuery(
    queryKeys.personal.catalog.bankBillPayments,
    "bank-bill-payments",
    bankBillPaymentsFromApi,
    "無法載入帳單繳費紀錄",
    EMPTY_BANK_BILL_PAYMENTS,
    enabled,
  );
}

type DomainQueryResult<T> = {
  value: T;
  loading: boolean;
  error: string | null;
};

export function useMergedInstruments(
  store: readonly Instrument[],
  enabled = true,
): DomainQueryResult<Instrument[]> {
  return useMergedReadQuery(useInstrumentsQuery, store, enabled);
}

export function useMergedPositions(
  store: readonly Position[],
  enabled = true,
): DomainQueryResult<Position[]> {
  return useMergedReadQuery(usePositionsQuery, store, enabled);
}

export function useMergedLoansCatalog(
  storeLoans: readonly Loan[],
  storeLoanRatePeriods: readonly LoanRatePeriod[],
  enabled = true,
): DomainQueryResult<LoansCatalog> {
  const query = useLoansCatalogQuery(enabled);
  const value = useMemo(
    () => ({
      loans: mergeLwwRows(query.value.loans, storeLoans),
      loanRatePeriods: mergeLwwRows(
        query.value.loanRatePeriods,
        storeLoanRatePeriods,
      ),
    }),
    [
      query.value.loans,
      query.value.loanRatePeriods,
      storeLoans,
      storeLoanRatePeriods,
    ],
  );
  return { value, loading: query.loading, error: query.error };
}

export function useMergedSchedules(
  store: readonly ScheduleRule[],
  enabled = true,
): DomainQueryResult<ScheduleRule[]> {
  return useMergedReadQuery(useSchedulesQuery, store, enabled);
}

export function useMergedBankBillPayments(
  store: readonly BankBillPayment[],
  enabled = true,
): DomainQueryResult<BankBillPayment[]> {
  return useMergedReadQuery(useBankBillPaymentsQuery, store, enabled);
}

function retirementDomainFromApi(data: {
  retirementPlans?: RawRow[];
  retirementExternalAssets?: RawRow[];
  retirementCashflowEvents?: RawRow[];
}): RetirementDomainPayload {
  return {
    retirementPlans: (data.retirementPlans || []).map((raw) =>
      withServerTimestamp(normalizeRetirementPlan(raw), raw),
    ),
    retirementExternalAssets: (data.retirementExternalAssets || []).map((raw) =>
      withServerTimestamp(normalizeRetirementExternalAsset(raw), raw),
    ),
    retirementCashflowEvents: (data.retirementCashflowEvents || []).map((raw) =>
      withServerTimestamp(normalizeRetirementCashflowEvent(raw), raw),
    ),
  };
}

/** GET /api/retirement */
export function useRetirementDomainQuery(enabled = true) {
  return usePersonalGetQuery(
    queryKeys.personal.catalog.retirement,
    "retirement",
    retirementDomainFromApi,
    "無法載入退休規劃資料",
    EMPTY_RETIREMENT_DOMAIN,
    enabled,
  );
}

export function useMergedRetirementDomain(
  storePlans: readonly RetirementPlan[],
  storeExternalAssets: readonly RetirementExternalAsset[],
  storeEvents: readonly RetirementCashflowEvent[],
  enabled = true,
): DomainQueryResult<RetirementDomainPayload> {
  const query = useRetirementDomainQuery(enabled);
  const value = useMemo(
    () => ({
      retirementPlans: mergeLwwRows(query.value.retirementPlans, storePlans),
      retirementExternalAssets: mergeLwwRows(
        query.value.retirementExternalAssets,
        storeExternalAssets,
      ),
      retirementCashflowEvents: mergeLwwRows(
        query.value.retirementCashflowEvents,
        storeEvents,
      ),
    }),
    [
      query.value.retirementPlans,
      query.value.retirementExternalAssets,
      query.value.retirementCashflowEvents,
      storePlans,
      storeExternalAssets,
      storeEvents,
    ],
  );
  return { value, loading: query.loading, error: query.error };
}
