import { useMemo } from "react";
import { displayMoney } from "@/shared/lib/displayMoney";
import {
  type LoanDetailTimelineRow,
  listLoanDetailTimeline,
} from "@/shared/model/finance/loanDetail";
import { currentLoanRatePct } from "@/shared/model/finance/loanEngine";
import type {
  CategoryItem,
  FundingLocation,
  Loan,
  LoanRatePeriod,
  Transaction,
} from "@/shared/model/finance/types";
import { KIND_OPTS, sectionTitle } from "./loansPanelStyles";

export type LoanDetailViewProps = {
  loan: Loan;
  loanRatePeriods: LoanRatePeriod[];
  fundingLocations: FundingLocation[];
  categories: CategoryItem[];
  /** 列表無隱藏開關時顯示完整金額 */
  amountsVisible?: boolean;
};

/** 選定貸款：摘要欄位（不含明細時間軸） */
export function LoanDetailView({
  loan,
  loanRatePeriods,
  fundingLocations,
  categories,
  amountsVisible = true,
}: LoanDetailViewProps) {
  const rate = currentLoanRatePct(loanRatePeriods, loan.id);
  const kindLabel =
    KIND_OPTS.find((k) => k.value === loan.kind)?.label || loan.kind;
  const debit = fundingLocations.find((l) => l.id === loan.debit_funding_id);
  const catName = (id: string | null) =>
    id ? categories.find((c) => c.id === id)?.name || id : "—";

  const rows: { label: string; value: string }[] = [
    { label: "名稱", value: loan.name },
    { label: "種類", value: kindLabel },
    { label: "幣別", value: loan.currency },
    {
      label: "原額",
      value: displayMoney(
        amountsVisible,
        loan.original_principal,
        loan.currency,
      ),
    },
    {
      label: "餘額",
      value: displayMoney(amountsVisible, loan.balance, loan.currency),
    },
    {
      label: "期付",
      value: displayMoney(amountsVisible, loan.payment_amount, loan.currency),
    },
    { label: "利率", value: `${rate}%` },
    {
      label: "期數",
      value: loan.term_months != null ? `${loan.term_months} 月` : "—",
    },
    { label: "起迄", value: `${loan.start_date}～${loan.end_date}` },
    {
      label: "寬限",
      value: loan.grace_end_date || "—",
    },
    { label: "扣款日", value: String(loan.payment_day) },
    {
      label: "扣款帳戶",
      value: debit
        ? `${debit.name}（${debit.currency}）`
        : loan.debit_funding_id,
    },
    { label: "利息科目", value: catName(loan.interest_category_id) },
    { label: "本金科目", value: catName(loan.principal_category_id) },
    { label: "手續費科目", value: catName(loan.fee_category_id) },
  ];

  return (
    <section
      aria-label={`貸款詳情：${loan.name}`}
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 10,
        padding: 12,
        borderRadius: 8,
        border: "1px solid var(--ft-border-subtle)",
        background: "var(--ft-glass-bg)",
      }}
    >
      <h3 style={sectionTitle}>貸款詳情</h3>
      <dl
        style={{
          margin: 0,
          display: "grid",
          gap: "0.45rem",
          fontSize: "0.85rem",
        }}
      >
        {rows.map((r) => (
          <div
            key={r.label}
            style={{
              display: "grid",
              gridTemplateColumns: "7rem 1fr",
              gap: 8,
            }}
          >
            <dt style={{ margin: 0, color: "var(--ft-text-muted)" }}>
              {r.label}
            </dt>
            <dd style={{ margin: 0, color: "var(--ft-text-secondary)" }}>
              {r.value}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export type LoanTimelinePanelProps = {
  loanId: string;
  loanRatePeriods: LoanRatePeriod[];
  transactions?: Transaction[];
  amountsVisible?: boolean;
};

function formatTimelineValue(
  row: LoanDetailTimelineRow,
  amountsVisible: boolean,
): string {
  if (row.kind === "rate") {
    return row.ratePct != null ? `${row.ratePct}%` : "—";
  }
  if (row.amount == null || !row.currency) return "—";
  return displayMoney(amountsVisible, row.amount, row.currency);
}

/** 貸款明細時間軸（dialog 第三欄） */
export function LoanTimelinePanel({
  loanId,
  loanRatePeriods,
  transactions,
  amountsVisible = true,
}: LoanTimelinePanelProps) {
  const timeline = useMemo(
    () =>
      listLoanDetailTimeline({
        loanId,
        transactions,
        ratePeriods: loanRatePeriods,
      }),
    [loanId, transactions, loanRatePeriods],
  );

  return (
    <section
      aria-label="貸款明細"
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 10,
        padding: 12,
        borderRadius: 8,
        border: "1px solid var(--ft-border-subtle)",
        background: "var(--ft-glass-bg)",
        minHeight: 0,
        height: "100%",
        boxSizing: "border-box",
      }}
    >
      <h3 style={sectionTitle}>明細</h3>
      {timeline.length === 0 ? (
        <p
          style={{
            margin: 0,
            fontSize: "0.8rem",
            color: "var(--ft-text-faint)",
          }}
        >
          尚無明細
        </p>
      ) : (
        <ul
          style={{
            listStyle: "none",
            margin: 0,
            padding: 0,
            display: "flex",
            flexDirection: "column",
            gap: 6,
            overflow: "auto",
            minHeight: 0,
          }}
        >
          {timeline.map((row) => (
            <li
              key={row.id}
              data-testid={`loan-timeline-${row.id}`}
              style={{
                display: "flex",
                justifyContent: "space-between",
                gap: 8,
                padding: "8px 10px",
                borderRadius: 8,
                border: "1px solid var(--ft-border-subtle)",
                fontSize: "0.8rem",
                color: "var(--ft-text-secondary)",
                boxSizing: "border-box",
              }}
            >
              <span style={{ minWidth: 0 }}>
                <span style={{ color: "var(--ft-text-faint)", marginRight: 8 }}>
                  {row.sortDate}
                </span>
                {row.label}
              </span>
              <span style={{ flexShrink: 0, color: "var(--ft-text-dim)" }}>
                {formatTimelineValue(row, amountsVisible)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
