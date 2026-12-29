import currency from "currency.js";

/** 信用卡付帳單對帳拆分（B＝帳單、D＝已記欠款）。 */
export function splitCreditCardBillPayment(
  billAmount: number,
  cardBalance: number,
): {
  recordedDebt: number;
  transferAmount: number;
  expenseAmount: number;
} {
  const B = currency(Math.max(0, Number(billAmount) || 0)).value;
  const D = currency(Math.max(0, -(Number(cardBalance) || 0))).value;
  const T = currency(Math.min(B, D)).value;
  const E = currency(B).subtract(T).value;
  return {
    recordedDebt: D,
    transferAmount: T,
    expenseAmount: E,
  };
}

export function formatCreditCardBillDescription(opts: {
  billAmount: number;
  transferAmount: number;
  expenseAmount: number;
  note?: string | null;
}): string {
  const base = `信用卡付帳單 原帳單 ${opts.billAmount}／沖銷卡債 ${opts.transferAmount}／差額費用 ${opts.expenseAmount}`;
  const note = opts.note?.trim();
  return note ? `${base} ${note}` : base;
}

/** 偏好名稱含「信用卡」的支出科目，否則第一個支出科目。 */
export function pickDefaultCreditCardExpenseCategoryId(
  categories: Array<{
    id: string;
    name: string;
    type: string;
    is_deleted?: number;
  }>,
): string {
  const active = categories.filter(
    (c) => c.is_deleted !== 1 && c.type === "expense",
  );
  const preferred = active.find((c) => c.name.includes("信用卡"));
  return preferred?.id || active[0]?.id || "";
}
