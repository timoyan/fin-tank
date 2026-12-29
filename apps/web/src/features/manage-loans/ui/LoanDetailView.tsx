import { useMemo } from "react";
import { useTranslation } from "react-i18next";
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
import { sectionTitle } from "./loansPanelStyles";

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
  const { t } = useTranslation("loans");
  const rate = currentLoanRatePct(loanRatePeriods, loan.id);
  const kindLabel = t(`kinds.${loan.kind}`, { defaultValue: loan.kind });
  const debit = fundingLocations.find((l) => l.id === loan.debit_funding_id);
  const catName = (id: string | null) =>
    id ? categories.find((c) => c.id === id)?.name || id : "—";

  const rows: { label: string; value: string }[] = [
    { label: t("fields.name"), value: loan.name },
    { label: t("fields.kind"), value: kindLabel },
    { label: t("fields.currency"), value: loan.currency },
    {
      label: t("fields.original"),
      value: displayMoney(
        amountsVisible,
        loan.original_principal,
        loan.currency,
      ),
    },
    {
      label: t("fields.balance"),
      value: displayMoney(amountsVisible, loan.balance, loan.currency),
    },
    {
      label: t("fields.payment"),
      value: displayMoney(amountsVisible, loan.payment_amount, loan.currency),
    },
    { label: t("summary.rate"), value: `${rate}%` },
    {
      label: t("fields.termMonths"),
      value:
        loan.term_months != null
          ? t("fields.termValue", { count: loan.term_months })
          : "—",
    },
    {
      label: t("fields.period"),
      value: `${loan.start_date} – ${loan.end_date}`,
    },
    {
      label: t("fields.grace"),
      value: loan.grace_end_date || "—",
    },
    { label: t("fields.paymentDay"), value: String(loan.payment_day) },
    {
      label: t("fields.debitAccount"),
      value: debit
        ? `${debit.name} (${debit.currency})`
        : loan.debit_funding_id,
    },
    {
      label: t("fields.interestCategory"),
      value: catName(loan.interest_category_id),
    },
    {
      label: t("fields.principalCategory"),
      value: catName(loan.principal_category_id),
    },
    { label: t("fields.feeCategory"), value: catName(loan.fee_category_id) },
  ];

  return (
    <section
      aria-label={t("dialogs.detailAria", { name: loan.name })}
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
      <h3 style={sectionTitle}>{t("dialogs.detailTitle")}</h3>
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
  const { t } = useTranslation("loans");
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
      aria-label={t("dialogs.timelineAria")}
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
      <h3 style={sectionTitle}>{t("dialogs.timelineTitle")}</h3>
      {timeline.length === 0 ? (
        <p
          style={{
            margin: 0,
            fontSize: "0.8rem",
            color: "var(--ft-text-faint)",
          }}
        >
          {t("empty.noTimeline")}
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
                {t(`timelineKinds.${row.kind}`, { defaultValue: row.label })}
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
