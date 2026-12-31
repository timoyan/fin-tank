import { fetchFundNav } from "@/shared/api/fundNav";
import { runDueLoanPayments } from "@/shared/model/finance/loanEngine";
import { runDueSchedules } from "@/shared/model/finance/scheduleEngine";
import { todayLocalYmd } from "@/shared/model/finance/scheduleTime";
import { useFinanceStore } from "@/shared/model/finance/store";
import { syncDueInvestBuyPrices } from "@/shared/sync/fundNavAutoSync";
import { hydratePersonalCatchUpSources } from "@/shared/sync/hydratePersonalCatchUp";

/**
 * Run due schedules + loan payments against local store (catch-up).
 * Hydrates schedules／loans／funding／txs from dedicated GETs first — sync pull
 * omits them (P4), so logout／re-login would otherwise see an empty store.
 * US2／FR-006：在補登 `invest_buy` 排程前，先嘗試一次淨值同步（成功用新價，
 * 失敗/逾時一律吞掉並沿用既有 `last_price`，不阻塞、不拋出補登流程）。
 */
export async function applyDueSchedules() {
  await hydratePersonalCatchUpSources();
  const s = useFinanceStore.getState();
  await syncDueInvestBuyPrices(useFinanceStore.getState(), {
    fetchFundNav,
    setInstrumentPrice: (...args) => s.setInstrumentPrice(...args),
  });
  const result = runDueSchedules(
    {
      getState: () => useFinanceStore.getState(),
      saveTransaction: (tx) => s.saveTransaction(tx),
      transferBetweenTanks: (...args) => s.transferBetweenTanks(...args),
      buyPosition: (input) => s.buyPosition(input),
    },
    todayLocalYmd(),
  );
  if (result.warnings.length > 0) {
    console.warn("Schedule catch-up warnings:", result.warnings);
  }
  const loanResult = runDueLoanPayments(
    {
      getState: () => useFinanceStore.getState(),
      saveTransaction: (tx) => useFinanceStore.getState().saveTransaction(tx),
      patchLoan: (loan) => useFinanceStore.getState().saveLoan(loan),
    },
    todayLocalYmd(),
  );
  if (loanResult.warnings.length > 0) {
    console.warn("Loan catch-up warnings:", loanResult.warnings);
  }
  return result;
}
