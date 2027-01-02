import { createBillPaymentActions } from "@/shared/model/finance/financeActions/billPayments";
import { createLedgerActions } from "@/shared/model/finance/financeActions/ledgers";
import { createLoanActions } from "@/shared/model/finance/financeActions/loans";
import { createMergeServerActions } from "@/shared/model/finance/financeActions/mergeServer";
import { createPersonalPortfolioActions } from "@/shared/model/finance/financeActions/personalPortfolio";
import { createPersonalTxActions } from "@/shared/model/finance/financeActions/personalTx";
import { createPortfolioBookHoldingsActions } from "@/shared/model/finance/financeActions/portfolioBookHoldings";
import { createPortfolioBookActions } from "@/shared/model/finance/financeActions/portfolioBooks";
import { createRetirementActions } from "@/shared/model/finance/financeActions/retirement";
import { createTanksAndTypesActions } from "@/shared/model/finance/financeActions/tanksAndTypes";
import { createTemplateActions } from "@/shared/model/finance/financeActions/templates";
import type {
  FinanceActions,
  StoreGet,
  StoreSet,
} from "@/shared/model/finance/financeActions/types";

export type {
  FinanceActions,
  FinanceStore,
} from "@/shared/model/finance/financeActions/types";

export function createFinanceActions(
  set: StoreSet,
  get: StoreGet,
): FinanceActions {
  return {
    ...createPersonalTxActions(set, get),
    ...createLedgerActions(set, get),
    ...createTemplateActions(set, get),
    ...createTanksAndTypesActions(set, get),
    ...createPersonalPortfolioActions(set, get),
    ...createLoanActions(set, get),
    ...createPortfolioBookActions(set, get),
    ...createPortfolioBookHoldingsActions(set, get),
    ...createMergeServerActions(set, get),
    ...createBillPaymentActions(set, get),
    ...createRetirementActions(set, get),
  } as FinanceActions;
}
