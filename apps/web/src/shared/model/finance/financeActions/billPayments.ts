import type {
  FinanceActions,
  StoreGet,
  StoreSet,
} from "@/shared/model/finance/financeActions/types";
import { applyFundingBalanceBillChange } from "@/shared/model/finance/fundingBalance";
import type {
  BankBillPayment,
  FundingLocation,
} from "@/shared/model/finance/types";
import { requestSyncOnWrite } from "@/shared/sync/syncOnWrite";

function resolveDebitFunding(
  locs: FundingLocation[],
  debitId: string,
  seed?: FundingLocation | null,
): FundingLocation | undefined {
  const fromStore = locs.find((f) => f.id === debitId);
  if (fromStore) return fromStore;
  if (seed?.id === debitId && seed.is_deleted !== 1) return seed;
  return undefined;
}

/** Ensure debit funding is in the write-buffer so balance bumps apply. */
function withDebitFunding(
  locs: FundingLocation[],
  funding: FundingLocation,
): FundingLocation[] {
  if (locs.some((f) => f.id === funding.id)) return locs;
  return [...locs, funding];
}

export function createBillPaymentActions(
  set: StoreSet,
  get: StoreGet,
): Partial<FinanceActions> {
  return {
    saveBillPayment: (payment, fundingSeed) => {
      if (payment.amount <= 0) return "繳費金額必須大於 0";

      const state = get();
      const locs = state.fundingLocations || [];
      const funding = resolveDebitFunding(
        locs,
        payment.debit_funding_id,
        fundingSeed,
      );

      if (!funding || funding.is_deleted === 1) {
        return "扣款來源不存在或已刪除";
      }
      if (funding.kind === "credit_card") {
        return "不可使用信用卡作為扣款來源";
      }
      if (funding.can_pay !== 1) {
        return "該水箱不允許扣款";
      }

      const now = Date.now();
      const newPayment: BankBillPayment = {
        ...payment,
        paid_at: now,
        updated_at: now,
        is_deleted: 0,
      };

      const fundingLocations = withDebitFunding(locs, funding);
      set({
        bankBillPayments: [...(state.bankBillPayments || []), newPayment],
        fundingLocations: applyFundingBalanceBillChange(
          { ...state, fundingLocations },
          null,
          newPayment,
          now,
        ),
      });
      requestSyncOnWrite();
      return null;
    },
    deleteBillPayment: (id, seed, fundingSeed) => {
      const state = get();
      const list = state.bankBillPayments || [];
      const paymentIndex = list.findIndex((p) => p.id === id);
      const payment =
        paymentIndex >= 0
          ? list[paymentIndex]
          : seed?.id === id && seed.is_deleted !== 1
            ? seed
            : undefined;
      if (!payment || payment.is_deleted === 1) return;

      const now = Date.now();
      const newPayment = {
        ...payment,
        is_deleted: 1 as const,
        updated_at: now,
      };
      const newPayments = [...list];
      if (paymentIndex >= 0) {
        newPayments[paymentIndex] = newPayment;
      } else {
        newPayments.push(newPayment);
      }

      const locs = state.fundingLocations || [];
      const funding = resolveDebitFunding(
        locs,
        payment.debit_funding_id,
        fundingSeed,
      );
      const fundingLocations = funding ? withDebitFunding(locs, funding) : locs;

      set({
        bankBillPayments: newPayments,
        fundingLocations: applyFundingBalanceBillChange(
          { ...state, fundingLocations },
          payment,
          newPayment,
          now,
        ),
      });
      requestSyncOnWrite();
    },
  };
}
