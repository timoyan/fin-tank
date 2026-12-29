import type { CSSProperties } from "react";
import { formatMoney } from "@/shared/lib/formatMoney";
import { currentLoanRatePct } from "@/shared/model/finance/loanEngine";
import type {
  CategoryItem,
  FundingLocation,
  Loan,
  LoanRatePeriod,
  Transaction,
} from "@/shared/model/finance/types";
import { DialogShell } from "@/shared/ui/DialogShell";
import { LoanDetailView, LoanTimelinePanel } from "./LoanDetailView";
import { LoanManagePanel } from "./LoanManagePanel";
import { btnGhost, KIND_OPTS } from "./loansPanelStyles";

export type LoanWorkspaceDialogProps = {
  openLoans: Loan[];
  selected: Loan;
  loanRatePeriods: LoanRatePeriod[];
  fundingLocations: FundingLocation[];
  categories: CategoryItem[];
  transactions?: Transaction[];
  onSelectLoan: (id: string) => void;
  onAdjustRate: (date: string, rate: number) => void;
  onPrepay: (date: string, amt: number, fee: number) => void;
  onDelete: () => void;
  onClose: () => void;
};

function kindLabel(l: Loan) {
  return KIND_OPTS.find((k) => k.value === l.kind)?.label || l.kind;
}

const colScroll: CSSProperties = {
  overflow: "auto",
  padding: 12,
  boxSizing: "border-box",
  maxHeight: "min(70vh, 100%)",
  minHeight: 0,
};

/** 貸款工作區 dialog：左列表／中詳情＋編輯／右明細 */
export function LoanWorkspaceDialog({
  openLoans,
  selected,
  loanRatePeriods,
  fundingLocations,
  categories,
  transactions,
  onSelectLoan,
  onAdjustRate,
  onPrepay,
  onDelete,
  onClose,
}: LoanWorkspaceDialogProps) {
  return (
    <DialogShell
      ariaLabel="貸款管理"
      onClose={onClose}
      layer="dialog"
      contentClassName="glass-panel"
      contentStyle={{
        width: "min(1100px, 100%)",
        maxHeight: "90vh",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
        padding: 0,
        boxSizing: "border-box",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          padding: "12px 16px",
          borderBottom: "1px solid var(--ft-hover-wash)",
          flexShrink: 0,
        }}
      >
        <strong style={{ color: "var(--ft-text-secondary)", fontSize: "1rem" }}>
          貸款管理
        </strong>
        <button
          type="button"
          style={{ ...btnGhost, minHeight: 44 }}
          onClick={onClose}
        >
          關閉
        </button>
      </div>

      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          flex: 1,
          minHeight: 0,
          overflow: "hidden",
        }}
      >
        <nav
          aria-label="貸款列表"
          style={{
            ...colScroll,
            flex: "1 1 200px",
            borderRight: "1px solid var(--ft-hover-wash)",
          }}
        >
          <ul style={{ margin: 0, padding: 0, listStyle: "none" }}>
            {openLoans.map((l) => {
              const rate = currentLoanRatePct(loanRatePeriods, l.id);
              const active = selected.id === l.id;
              return (
                <li key={l.id}>
                  <button
                    type="button"
                    aria-current={active ? "true" : undefined}
                    onClick={() => onSelectLoan(l.id)}
                    style={{
                      width: "100%",
                      textAlign: "left",
                      padding: "10px 8px",
                      marginBottom: 4,
                      borderRadius: 10,
                      border: active
                        ? "1px solid var(--ft-accent-soft)"
                        : "1px solid var(--ft-border-subtle)",
                      background: active
                        ? "var(--ft-accent-soft)"
                        : "var(--ft-glass-bg)",
                      color: "var(--ft-text-secondary)",
                      cursor: "pointer",
                      minHeight: 44,
                      boxSizing: "border-box",
                    }}
                  >
                    <div style={{ fontWeight: 600, fontSize: "0.85rem" }}>
                      {l.name}{" "}
                      <span
                        style={{
                          color: "var(--ft-text-muted)",
                          fontWeight: 500,
                        }}
                      >
                        · {kindLabel(l)}
                      </span>
                    </div>
                    <div
                      style={{
                        fontSize: "0.75rem",
                        color: "var(--ft-text-muted)",
                      }}
                    >
                      餘額 {formatMoney(l.balance, l.currency)} · 利率 {rate}%
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        <div
          style={{
            ...colScroll,
            flex: "1.2 1 280px",
            borderRight: "1px solid var(--ft-hover-wash)",
            display: "flex",
            flexDirection: "column",
            gap: 12,
          }}
        >
          <LoanDetailView
            loan={selected}
            loanRatePeriods={loanRatePeriods}
            fundingLocations={fundingLocations}
            categories={categories}
          />
          {selected.status === "open" ? (
            <LoanManagePanel
              selected={selected}
              loanRatePeriods={loanRatePeriods}
              onAdjustRate={onAdjustRate}
              onPrepay={onPrepay}
              onDelete={onDelete}
            />
          ) : null}
        </div>

        <div
          style={{
            ...colScroll,
            flex: "1 1 260px",
            display: "flex",
            flexDirection: "column",
          }}
        >
          <LoanTimelinePanel
            loanId={selected.id}
            loanRatePeriods={loanRatePeriods}
            transactions={transactions}
          />
        </div>
      </div>
    </DialogShell>
  );
}
