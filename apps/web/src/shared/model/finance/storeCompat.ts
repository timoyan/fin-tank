import type { FinanceStore } from "@/shared/model/finance/financeActions";
import { useFinanceStore } from "@/shared/model/finance/financeStore";
import {
  getMonthProjection,
  getTanksWithBalances,
} from "@/shared/model/finance/projections";
import { runDueSchedules } from "@/shared/model/finance/scheduleEngine";
import type {
  ExchangeRates,
  Instrument,
  ScheduleRule,
  SystemState,
  Tank,
  Transaction,
} from "@/shared/model/finance/types";

/** 總帳舊有相容性 Store API（供測試與非 React 環境使用） */
export const store = {
  getState(): SystemState {
    return useFinanceStore.getState();
  },

  subscribe(listener: (state: SystemState) => void) {
    return useFinanceStore.subscribe(listener);
  },

  saveTransaction(tx: Omit<Transaction, "updated_at">) {
    useFinanceStore.getState().saveTransaction(tx);
  },

  deleteTransaction(id: string) {
    useFinanceStore.getState().deleteTransaction(id);
  },

  saveSchedule(rule: Omit<ScheduleRule, "updated_at">) {
    useFinanceStore.getState().saveSchedule(rule);
  },

  deleteSchedule(id: string) {
    useFinanceStore.getState().deleteSchedule(id);
  },

  updateRates(rates: ExchangeRates) {
    useFinanceStore.getState().updateRates(rates);
  },

  importState(state: SystemState) {
    useFinanceStore.getState().importState(state);
  },

  payoffCreditCard(
    sourceCheckingId: string,
    destCardId: string,
    amount: number,
  ) {
    useFinanceStore
      .getState()
      .payoffCreditCard(sourceCheckingId, destCardId, amount);
  },

  payCreditCardBill(
    opts: Parameters<FinanceStore["payCreditCardBill"]>[0],
  ): string | null {
    return useFinanceStore.getState().payCreditCardBill(opts);
  },

  transferBetweenTanks(
    sourceTankId: string,
    destTankId: string,
    amount: number,
    opts?: {
      categoryId?: string;
      description?: string | null;
      date?: string;
      currency?: "TWD" | "USD";
      id?: string;
      allowCreditCard?: boolean;
    },
  ) {
    useFinanceStore
      .getState()
      .transferBetweenTanks(sourceTankId, destTankId, amount, opts);
  },

  getTanksWithBalances(): Tank[] {
    return getTanksWithBalances(useFinanceStore.getState());
  },

  getMonthProjection(monthStr: string): Record<string, number> {
    return getMonthProjection(useFinanceStore.getState(), monthStr);
  },

  buyPosition(input: Parameters<FinanceStore["buyPosition"]>[0]) {
    useFinanceStore.getState().buyPosition(input);
  },

  sellPosition(input: Parameters<FinanceStore["sellPosition"]>[0]) {
    useFinanceStore.getState().sellPosition(input);
  },

  recordDividend(input: Parameters<FinanceStore["recordDividend"]>[0]) {
    useFinanceStore.getState().recordDividend(input);
  },

  setInstrumentPrice(
    instrumentId: string,
    price: number,
    syncedNavDate?: string,
  ) {
    useFinanceStore
      .getState()
      .setInstrumentPrice(instrumentId, price, syncedNavDate);
  },

  upsertInstrument(instrument: Instrument) {
    useFinanceStore.getState().upsertInstrument(instrument);
  },

  deleteInstrument(
    ...args: Parameters<FinanceStore["deleteInstrument"]>
  ): string | null {
    return useFinanceStore.getState().deleteInstrument(...args);
  },

  linkInstrumentDataSource(
    instrumentId: string,
    provider: string,
    code: string,
  ): string | null {
    return useFinanceStore
      .getState()
      .linkInstrumentDataSource(instrumentId, provider, code);
  },

  unlinkInstrumentDataSource(instrumentId: string) {
    useFinanceStore.getState().unlinkInstrumentDataSource(instrumentId);
  },

  addTankType(def: Parameters<FinanceStore["addTankType"]>[0]): string | null {
    return useFinanceStore.getState().addTankType(def);
  },

  updateTankType(
    id: string,
    patch: Parameters<FinanceStore["updateTankType"]>[1],
  ): string | null {
    return useFinanceStore.getState().updateTankType(id, patch);
  },

  deleteTankType(id: string): string | null {
    return useFinanceStore.getState().deleteTankType(id);
  },

  updateTank(
    id: string,
    patch: Parameters<FinanceStore["updateTank"]>[1],
  ): string | null {
    return useFinanceStore.getState().updateTank(id, patch);
  },

  /** 開機／同步後補登到期排程 */
  runDueSchedules(asOfDate?: string) {
    const s = useFinanceStore.getState();
    return runDueSchedules(
      {
        getState: () => useFinanceStore.getState(),
        saveTransaction: (tx) => s.saveTransaction(tx),
        transferBetweenTanks: (...args) => s.transferBetweenTanks(...args),
        buyPosition: (input) => s.buyPosition(input),
      },
      asOfDate,
    );
  },
};
