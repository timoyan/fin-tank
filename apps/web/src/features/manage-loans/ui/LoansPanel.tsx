import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useShallow } from "zustand/shallow";
import {
  buildFundingSelectGroups,
  listInvestmentFunding,
} from "@/entities/bank";
import { formatMoney } from "@/shared/lib/formatMoney";
import { usePersonalReadsEnabled } from "@/shared/lib/personalReadsGate";
import { usePersonalLoanDetail } from "@/shared/lib/uiQuery";
import {
  useMergedBanks,
  useMergedCategoryCatalog,
  useMergedFundingLocations,
} from "@/shared/lib/usePersonalCatalogQuery";
import { useMergedLoansCatalog } from "@/shared/lib/usePersonalDomainQuery";
import { currentLoanRatePct } from "@/shared/model/finance/loanEngine";
import { useFinanceStore } from "@/shared/model/finance/store";
import type { Loan } from "@/shared/model/finance/types";
import { BlockBusy } from "@/shared/ui/partialLoad";
import { LoanCreateForm } from "./LoanCreateForm";
import { LoanWorkspaceDialog } from "./LoanWorkspaceDialog";
import { btnPrimary, newId } from "./loansPanelStyles";

/** 個人貸款列表；點列開 dialog（左列表／右詳情編輯），主畫面高度不變 */
export default function LoansPanel() {
  const { t } = useTranslation("loans");
  const slice = useFinanceStore(
    useShallow((s) => ({
      storeLoans: s.loans || [],
      storeLoanRatePeriods: s.loanRatePeriods || [],
      storeCategories: s.categories || [],
      storeGroups: s.groups || [],
      storeBanks: s.banks || [],
      storeFundingLocations: s.fundingLocations || [],
      tankTypes: s.tankTypes,
      transactions: s.transactions,
      rates: s.rates,
    })),
  );
  const catalogEnabled = usePersonalReadsEnabled();
  const {
    value: { loans, loanRatePeriods },
    loading: loansLoading,
  } = useMergedLoansCatalog(
    slice.storeLoans,
    slice.storeLoanRatePeriods,
    catalogEnabled,
  );
  const {
    value: { categories },
    loading: categoriesLoading,
  } = useMergedCategoryCatalog(
    slice.storeGroups,
    slice.storeCategories,
    catalogEnabled,
  );
  const { value: banks, loading: banksLoading } = useMergedBanks(
    slice.storeBanks,
    catalogEnabled,
  );
  const { value: fundingLocations, loading: fundingLoading } =
    useMergedFundingLocations(slice.storeFundingLocations, catalogEnabled);
  const sectionLoading =
    loansLoading || categoriesLoading || banksLoading || fundingLoading;
  const saveLoan = useFinanceStore((s) => s.saveLoan);
  const deleteLoan = useFinanceStore((s) => s.deleteLoan);
  const saveLoanRatePeriod = useFinanceStore((s) => s.saveLoanRatePeriod);
  const adjustLoanRate = useFinanceStore((s) => s.adjustLoanRate);
  const prepayLoan = useFinanceStore((s) => s.prepayLoan);
  const { loanId, openLoanDetail, closeLoanDetail } = usePersonalLoanDetail();

  const [creating, setCreating] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const tanks = useMemo(
    () => listInvestmentFunding(fundingLocations),
    [fundingLocations],
  );

  const tankOpts = useMemo(
    () =>
      buildFundingSelectGroups(tanks, banks).flatMap((g) =>
        g.options.map((o) => ({
          value: o.value,
          label: `${g.label} · ${o.label}`,
        })),
      ),
    [tanks, banks],
  );

  const activeCats = useMemo(
    () => categories.filter((c) => c.is_deleted !== 1),
    [categories],
  );

  const openLoans = useMemo(
    () => loans.filter((l) => l.is_deleted !== 1 && l.status === "open"),
    [loans],
  );
  const paidLoans = useMemo(
    () => loans.filter((l) => l.is_deleted !== 1 && l.status === "paid_off"),
    [loans],
  );

  const selected = useMemo(() => {
    if (!loanId) return null;
    return loans.find((l) => l.id === loanId && l.is_deleted !== 1) || null;
  }, [loans, loanId]);

  useEffect(() => {
    if (!loanId) return;
    if (!selected) {
      closeLoanDetail();
      return;
    }
    setCreating(false);
  }, [loanId, selected, closeLoanDetail]);

  const doAdjustRate = (date: string, rate: number) => {
    if (selected?.status !== "open") return;
    const err = adjustLoanRate(selected.id, date, rate, selected);
    setMsg(err || t("messages.rateAdded"));
  };

  const doPrepay = (date: string, amount: number, fee: number) => {
    if (selected?.status !== "open") return;
    const fundingSeed = fundingLocations.find(
      (f) => f.id === selected.debit_funding_id,
    );
    const err = prepayLoan(
      {
        loanId: selected.id,
        prepayId: newId("pp"),
        date: date,
        principalAmount: amount,
        feeAmount: fee,
      },
      selected,
      fundingSeed,
    );
    setMsg(err || t("messages.prepayRecorded"));
  };

  const kindLabel = (l: Loan) => t(`kinds.${l.kind}`, { defaultValue: l.kind });

  const selectLoan = (id: string) => {
    openLoanDetail(id);
    setCreating(false);
    setMsg(null);
  };

  return (
    <BlockBusy
      busy={sectionLoading}
      label={t("loading")}
      className="glass-panel"
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 12,
        padding: "1.25rem",
        boxSizing: "border-box",
        overflow: "hidden",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
        }}
      >
        <h2
          style={{
            margin: 0,
            fontSize: "0.95rem",
            color: "var(--ft-text-secondary)",
            fontWeight: 600,
          }}
        >
          {t("title")}
        </h2>
        <button
          type="button"
          style={btnPrimary}
          onClick={() => {
            setCreating(true);
            closeLoanDetail();
            setMsg(null);
          }}
        >
          {t("actions.add")}
        </button>
      </div>

      {msg ? (
        <p
          style={{
            margin: 0,
            fontSize: "0.8rem",
            color: "var(--ft-accent-text)",
          }}
        >
          {msg}
        </p>
      ) : null}

      {activeCats.length === 0 ? (
        <p
          style={{ margin: 0, fontSize: "0.8rem", color: "var(--ft-warning)" }}
        >
          {t("empty.noCategories")}
        </p>
      ) : null}

      {creating ? (
        <LoanCreateForm
          tankOpts={tankOpts}
          onSuccess={(loan, ratePeriod) => {
            saveLoan(loan);
            saveLoanRatePeriod(ratePeriod);
            setCreating(false);
            openLoanDetail(loan.id);
            setMsg(t("messages.loanCreated"));
          }}
          onCancel={() => setCreating(false)}
          setMsg={setMsg}
        />
      ) : null}

      <ul style={{ margin: 0, padding: 0, listStyle: "none" }}>
        {openLoans.map((l) => {
          const rate = currentLoanRatePct(loanRatePeriods, l.id);
          return (
            <li key={l.id}>
              <button
                type="button"
                onClick={() => selectLoan(l.id)}
                style={{
                  width: "100%",
                  textAlign: "left",
                  padding: "10px 8px",
                  marginBottom: 4,
                  borderRadius: 10,
                  border: "1px solid var(--ft-border-subtle)",
                  background: "var(--ft-glass-bg)",
                  color: "var(--ft-text-secondary)",
                  cursor: "pointer",
                  minHeight: 44,
                  boxSizing: "border-box",
                }}
              >
                <div style={{ fontWeight: 600, fontSize: "0.85rem" }}>
                  {l.name}{" "}
                  <span
                    style={{ color: "var(--ft-text-muted)", fontWeight: 500 }}
                  >
                    · {kindLabel(l)}
                  </span>
                </div>
                <div
                  style={{ fontSize: "0.75rem", color: "var(--ft-text-muted)" }}
                >
                  {t("summary.balance")} {formatMoney(l.balance, l.currency)} ·{" "}
                  {t("summary.rate")} {rate}% · {l.start_date}～{l.end_date}
                  {l.grace_end_date
                    ? ` · ${t("summary.graceUntil", { date: l.grace_end_date })}`
                    : ""}
                </div>
              </button>
            </li>
          );
        })}
      </ul>

      {openLoans.length === 0 && !creating ? (
        <p
          style={{
            color: "var(--ft-text-faint)",
            fontSize: "0.8rem",
            margin: 0,
          }}
        >
          {t("empty.noOpenLoans")}
        </p>
      ) : null}

      {selected ? (
        <LoanWorkspaceDialog
          openLoans={openLoans}
          selected={selected}
          loanRatePeriods={loanRatePeriods}
          fundingLocations={fundingLocations}
          categories={categories}
          transactions={slice.transactions}
          onSelectLoan={selectLoan}
          onAdjustRate={doAdjustRate}
          onPrepay={doPrepay}
          onDelete={() => {
            if (!window.confirm(t("messages.confirmDelete"))) return;
            deleteLoan(selected.id, selected);
            closeLoanDetail();
            setMsg(t("messages.loanDeleted"));
          }}
          onClose={closeLoanDetail}
        />
      ) : null}

      {paidLoans.length > 0 ? (
        <details>
          <summary
            style={{
              color: "var(--ft-text-faint)",
              fontSize: "0.8rem",
              cursor: "pointer",
            }}
          >
            {t("summary.paidOffCount", { count: paidLoans.length })}
          </summary>
          <ul style={{ margin: "8px 0 0", padding: 0, listStyle: "none" }}>
            {paidLoans.map((l) => (
              <li
                key={l.id}
                style={{
                  fontSize: "0.8rem",
                  color: "var(--ft-text-faint)",
                  padding: "4px 0",
                }}
              >
                {l.name} · {formatMoney(0, l.currency)}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </BlockBusy>
  );
}
