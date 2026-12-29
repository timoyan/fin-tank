import currency from "currency.js";
import { affectsTankBalance } from "@/shared/model/finance/portfolio";
import { toTWD } from "@/shared/model/finance/projections";
import type {
  BankBillPayment,
  FundingLocation,
  SystemState,
  Transaction,
} from "@/shared/model/finance/types";

function txNativeDelta(
  tx: Transaction,
  tankCurrency: string,
  ratesMap: Record<string, number>,
): number {
  if ((tx.currency || "TWD") === (tankCurrency || "TWD")) {
    return tx.amount;
  }
  const val = toTWD(tx.amount, tx.currency, ratesMap, tx.exchange_rate);
  if (tankCurrency === "TWD") return val;
  return currency(val).multiply(ratesMap[tankCurrency] || 1.0).value;
}

function bumpLoc(
  locs: FundingLocation[],
  id: string,
  delta: number,
  now: number,
): FundingLocation[] {
  if (!delta) return locs;
  return locs.map((f) => {
    if (f.id !== id || f.is_deleted === 1) return f;
    return {
      ...f,
      balance: (Number(f.balance) || 0) + delta,
      updated_at: now,
    };
  });
}

function applyTxSigned(
  locs: FundingLocation[],
  ratesMap: Record<string, number>,
  tx: Transaction,
  sign: 1 | -1,
  now: number,
): FundingLocation[] {
  if (!affectsTankBalance(tx)) return locs;
  let next = locs;

  const src = next.find((f) => f.id === tx.source_funding_id);
  if (src && src.is_deleted !== 1) {
    const native = txNativeDelta(tx, src.currency || "TWD", ratesMap);
    const delta = tx.dest_funding_id !== null ? -native * sign : native * sign;
    next = bumpLoc(next, tx.source_funding_id, delta, now);
  }

  if (tx.dest_funding_id !== null) {
    const dst = next.find((f) => f.id === tx.dest_funding_id);
    if (dst && dst.is_deleted !== 1) {
      const native = txNativeDelta(tx, dst.currency || "TWD", ratesMap);
      next = bumpLoc(next, tx.dest_funding_id, native * sign, now);
    }
  }

  return next;
}

function billNativeDelta(
  payment: BankBillPayment,
  tankCurrency: string,
  ratesMap: Record<string, number>,
): number {
  const payAmt = payment.amount;
  if (!(payAmt > 0)) return 0;
  if (tankCurrency === "TWD") return payAmt;
  return currency(payAmt).multiply(ratesMap[tankCurrency] || 1).value;
}

function applyBillSigned(
  locs: FundingLocation[],
  ratesMap: Record<string, number>,
  payment: BankBillPayment,
  sign: 1 | -1,
  now: number,
): FundingLocation[] {
  if (payment.is_deleted === 1 || !(payment.amount > 0)) return locs;
  const debit = locs.find((f) => f.id === payment.debit_funding_id);
  if (!debit || debit.is_deleted === 1) return locs;
  const native = billNativeDelta(payment, debit.currency || "TWD", ratesMap);
  return bumpLoc(locs, payment.debit_funding_id, -native * sign, now);
}

/** Reverse prev effect (if any), then apply next (if any). */
export function applyFundingBalanceTxChange(
  state: Pick<SystemState, "fundingLocations" | "rates">,
  prev: Transaction | null | undefined,
  next: Transaction | null | undefined,
  now: number = Date.now(),
): FundingLocation[] {
  const ratesMap = state.rates?.rates || {};
  let locs = state.fundingLocations || [];
  if (prev) locs = applyTxSigned(locs, ratesMap, prev, -1, now);
  if (next) locs = applyTxSigned(locs, ratesMap, next, 1, now);
  return locs;
}

/** Apply several newly created txs (no reverse). */
export function applyFundingBalanceTxCreates(
  state: Pick<SystemState, "fundingLocations" | "rates">,
  created: Transaction[],
  now: number = Date.now(),
): FundingLocation[] {
  const ratesMap = state.rates?.rates || {};
  let locs = state.fundingLocations || [];
  for (const tx of created) {
    locs = applyTxSigned(locs, ratesMap, tx, 1, now);
  }
  return locs;
}

export function applyFundingBalanceBillChange(
  state: Pick<SystemState, "fundingLocations" | "rates">,
  prev: BankBillPayment | null | undefined,
  next: BankBillPayment | null | undefined,
  now: number = Date.now(),
): FundingLocation[] {
  const ratesMap = state.rates?.rates || {};
  let locs = state.fundingLocations || [];
  if (prev) locs = applyBillSigned(locs, ratesMap, prev, -1, now);
  if (next) locs = applyBillSigned(locs, ratesMap, next, 1, now);
  return locs;
}
