import type { Bank, BankBillPayment } from "@/shared/model/finance/types";

export interface BillPaymentBankRow {
  bank_id: string;
  bank_name: string;
  total_twd: number;
}

export interface BillPaymentMonthSummary {
  rows: BillPaymentBankRow[];
  grand_total: number;
}

/**
 * 計算指定月份（bill_year_month）各銀行的繳費加總。
 * 排除 is_deleted=1；以 bank_id 分組；bank_name 從 banks 查找。
 */
export function calcBillPaymentMonthSummary(
  payments: BankBillPayment[],
  banks: Bank[],
  yearMonth: string,
): BillPaymentMonthSummary {
  let grandTotal = 0;
  const bankSums = new Map<string, number>();

  for (const payment of payments) {
    if (payment.is_deleted === 1) continue;
    if (payment.bill_year_month !== yearMonth) continue;

    const currentSum = bankSums.get(payment.bank_id) || 0;
    bankSums.set(payment.bank_id, currentSum + payment.amount);
    grandTotal += payment.amount;
  }

  const rows: BillPaymentBankRow[] = [];
  for (const [bank_id, total_twd] of bankSums.entries()) {
    const bank = banks.find((b) => b.id === bank_id && b.is_deleted !== 1);
    const bank_name = bank ? bank.name : "未知銀行";
    rows.push({ bank_id, bank_name, total_twd });
  }

  // 可選：依銀行名稱或總額排序（這裡先依總額由大到小排）
  rows.sort((a, b) => b.total_twd - a.total_twd);

  return { rows, grand_total: grandTotal };
}
