import { useState } from "react";
import { useTranslation } from "react-i18next";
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
  const { t } = useTranslation("loans");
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
      <h3 style={sectionTitle}>
        {t("dialogs.manageHeading", { name: selected.name })}
      </h3>
      <p style={{ margin: 0, fontSize: "0.8rem", color: "var(--ft-text-dim)" }}>
        {t("summary.rate")} {currentLoanRatePct(loanRatePeriods, selected.id)}%
        · {t("summary.balance")}{" "}
        {formatMoney(selected.balance, selected.currency)}
      </p>

      <h4 style={{ ...sectionTitle, marginTop: 4 }}>
        {t("dialogs.adjustRateTitle")}
      </h4>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <DateField
          value={adjFrom}
          onChange={setAdjFrom}
          aria-label={t("fields.rateEffectiveDate")}
        />
        <input
          style={{ ...inputStyle, flex: "1 1 80px" }}
          type="number"
          step="any"
          placeholder={t("fields.newRatePct")}
          value={adjRate}
          onChange={(e) => setAdjRate(e.target.value)}
        />
        <button type="button" style={btnGhost} onClick={handleAdjustRate}>
          {t("actions.addRatePeriod")}
        </button>
      </div>

      <h4 style={{ ...sectionTitle, marginTop: 4 }}>
        {t("dialogs.prepayTitle")}
      </h4>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <DateField
          value={prepayDate}
          onChange={setPrepayDate}
          aria-label={t("fields.prepayDate")}
        />
        <input
          style={{ ...inputStyle, flex: "1 1 80px" }}
          type="number"
          step="any"
          placeholder={t("fields.prepayAmount")}
          value={prepayAmt}
          onChange={(e) => setPrepayAmt(e.target.value)}
        />
        <input
          style={{ ...inputStyle, flex: "1 1 80px" }}
          type="number"
          step="any"
          placeholder={t("fields.prepayFee")}
          value={prepayFee}
          onChange={(e) => setPrepayFee(e.target.value)}
        />
        <button type="button" style={btnPrimary} onClick={handlePrepay}>
          {t("actions.confirmPrepay")}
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
        {t("actions.deleteLoan")}
      </button>
    </div>
  );
}
