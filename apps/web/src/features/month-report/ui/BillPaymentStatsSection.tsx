import {
  type BillPaymentMonthSummary,
  calcBillPaymentMonthSummary,
} from "@/shared/model/finance/billPaymentStats";
import type { Bank, BankBillPayment } from "@/shared/model/finance/types";
import {
  MONTH_REPORT_FIRST_COL_STYLE,
  MONTH_REPORT_FOOTER_FIRST_COL_STYLE,
  MONTH_REPORT_FOOTER_ROW_STYLE,
  MonthReportTableLayout,
} from "./MonthReportTableLayout";

export type BillPaymentStatsSectionProps = {
  bankBillPayments: BankBillPayment[];
  banks: Bank[];
  months: string[]; // e.g., ["2026.01", "2026.02", ..., "2026.12"]
};

export function BillPaymentStatsSection({
  bankBillPayments,
  banks,
  months,
}: BillPaymentStatsSectionProps) {
  // 對每個月份呼叫計算邏輯
  const monthlySummaries: BillPaymentMonthSummary[] = months.map((m) => {
    // 轉 "YYYY.MM" -> "YYYY-MM"
    const yearMonth = m.replace(".", "-");
    return calcBillPaymentMonthSummary(bankBillPayments, banks, yearMonth);
  });

  // 收集所有出現過的 bank_id
  const allBankIds = new Set<string>();
  for (const summary of monthlySummaries) {
    for (const row of summary.rows) {
      allBankIds.add(row.bank_id);
    }
  }

  const bankIdsArray = Array.from(allBankIds);

  const footerContent = (
    <tr style={MONTH_REPORT_FOOTER_ROW_STYLE}>
      <td style={MONTH_REPORT_FOOTER_FIRST_COL_STYLE}>總計</td>
      {monthlySummaries.map((s, idx) => (
        <td
          key={months[idx]}
          style={{
            textAlign: "right",
            padding: "12px",
            color:
              s.grand_total > 0 ? "var(--ft-accent)" : "var(--ft-text-faint)",
            fontWeight: 600,
          }}
        >
          {s.grand_total > 0 ? s.grand_total.toLocaleString() : "-"}
        </td>
      ))}
    </tr>
  );

  return (
    <MonthReportTableLayout
      description="個人銀行帳單×月繳費統計（不包含由交易流水發起的信用卡自動扣款）"
      firstColumnLabel="銀行名稱"
      months={months}
      isEmpty={bankIdsArray.length === 0}
      emptyMessage="此年份尚無銀行帳單繳費紀錄"
      footer={footerContent}
      testId="month-report-bank-stats"
    >
      {bankIdsArray.map((bankId) => {
        const bank = banks.find((b) => b.id === bankId);
        const bankName = bank ? bank.name : "未知銀行";

        return (
          <tr
            key={bankId}
            style={{ borderBottom: "1px solid var(--ft-hover-wash)" }}
          >
            <td
              style={{
                ...MONTH_REPORT_FIRST_COL_STYLE,
                color: "var(--ft-text-muted)",
              }}
              title={bankName}
            >
              {bankName}
            </td>
            {monthlySummaries.map((s, idx) => {
              const row = s.rows.find((r) => r.bank_id === bankId);
              const val = row ? row.total_twd : 0;
              return (
                <td
                  key={months[idx]}
                  style={{
                    textAlign: "right",
                    padding: "12px",
                    color:
                      val > 0 ? "var(--ft-accent)" : "var(--ft-text-faint)",
                  }}
                >
                  {val > 0 ? val.toLocaleString() : "-"}
                </td>
              );
            })}
          </tr>
        );
      })}
    </MonthReportTableLayout>
  );
}
