import { useState } from "react";
import { formatMoney } from "@/shared/lib/formatMoney";
import { currentLoanRatePct } from "@/shared/model/finance/loanEngine";
import { todayLocalYmd } from "@/shared/model/finance/scheduleTime";
import type { Loan, LoanRatePeriod } from "@/shared/model/finance/types";
import { DateField } from "@/shared/ui/DateField";
import {
  btnGhost,
  btnPrimary,
  inputStyle,
  sectionTitle,
} from "./loansPanelStyles";

export type LoanManagePanelProps = {
  selected: Loan;
  loanRatePeriods: LoanRatePeriod[];
  onAdjustRate: (date: string, rate: number) => void;
  onPrepay: (date: string, amt: number, fee: number) => void;
  onDelete: () => void;
};

/** 選定貸款：調息／提前清償／刪除 */
export function LoanManagePanel({
  selected,
  loanRatePeriods,
  onAdjustRate,
  onPrepay,
  onDelete,
}: LoanManagePanelProps) {
  const [adjFrom, setAdjFrom] = useState(todayLocalYmd());
  const [adjRate, setAdjRate] = useState("");
  const [prepayDate, setPrepayDate] = useState(todayLocalYmd());
  const [prepayAmt, setPrepayAmt] = useState("");
  const [prepayFee, setPrepayFee] = useState("");

  const handleAdjustRate = () => {
    onAdjustRate(adjFrom, Number(adjRate));
    setAdjRate("");
  };

  const handlePrepay = () => {
    onPrepay(prepayDate, Number(prepayAmt), Number(prepayFee) || 0);
    setPrepayAmt("");
    setPrepayFee("");
  };

  return (
    <div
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
      <h3 style={sectionTitle}>{selected.name} · 管理</h3>
      <p style={{ margin: 0, fontSize: "0.8rem", color: "var(--ft-text-dim)" }}>
        目前利率 {currentLoanRatePct(loanRatePeriods, selected.id)}% · 餘額{" "}
        {formatMoney(selected.balance, selected.currency)}
      </p>

      <h4 style={{ ...sectionTitle, marginTop: 4 }}>調整利率</h4>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <DateField
          value={adjFrom}
          onChange={setAdjFrom}
          aria-label="調息生效日"
        />
        <input
          style={{ ...inputStyle, flex: "1 1 80px" }}
          type="number"
          step="any"
          placeholder="新利率 %"
          value={adjRate}
          onChange={(e) => setAdjRate(e.target.value)}
        />
        <button type="button" style={btnGhost} onClick={handleAdjustRate}>
          新增利率段
        </button>
      </div>

      <h4 style={{ ...sectionTitle, marginTop: 4 }}>提前清償</h4>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <DateField
          value={prepayDate}
          onChange={setPrepayDate}
          aria-label="提前清償日期"
        />
        <input
          style={{ ...inputStyle, flex: "1 1 80px" }}
          type="number"
          step="any"
          placeholder="還本金額"
          value={prepayAmt}
          onChange={(e) => setPrepayAmt(e.target.value)}
        />
        <input
          style={{ ...inputStyle, flex: "1 1 80px" }}
          type="number"
          step="any"
          placeholder="手續費"
          value={prepayFee}
          onChange={(e) => setPrepayFee(e.target.value)}
        />
        <button type="button" style={btnPrimary} onClick={handlePrepay}>
          確認清償
        </button>
      </div>

      <button
        type="button"
        style={{
          ...btnGhost,
          color: "var(--ft-danger-pale)",
          borderColor: "var(--ft-danger-soft)",
        }}
        onClick={onDelete}
      >
        刪除貸款
      </button>
    </div>
  );
}
