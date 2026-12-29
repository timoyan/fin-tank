import type React from "react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import type { AuthUser } from "@/shared/auth/authApi";
import { formatMoney } from "@/shared/lib/formatMoney";
import { computePeriodPnlFromMark } from "@/shared/model/finance/portfolioBooks";
import { useFinanceStore } from "@/shared/model/finance/store";
import type {
  PortfolioCapitalEvent,
  PortfolioMember,
  PortfolioParticipant,
} from "@/shared/model/finance/types";
import AppSelect from "@/shared/ui/AppSelect";
import { DateField } from "@/shared/ui/DateField";
import { btnGhost, inputStyle, todayLocalYmd } from "./portfolioCapitalStyles";

type PortfolioCapitalEntryFormProps = {
  bookId: string;
  bookCcy: "TWD" | "USD";
  user: AuthUser | null;
  isMobile: boolean;
  partyEquitySum: number;
  partyOptions: { key: string; label: string }[];
  /** RQ-merged roster／events — slim store may be empty. */
  members?: PortfolioMember[];
  participants?: PortfolioParticipant[];
  capitalEvents?: PortfolioCapitalEvent[];
  embeddedInDialog?: boolean;
  onSuccess?: () => void;
  onCancel?: () => void;
};

export function PortfolioCapitalEntryForm({
  bookId,
  bookCcy,
  user,
  isMobile,
  partyEquitySum,
  partyOptions,
  members,
  participants,
  capitalEvents,
  embeddedInDialog = false,
  onSuccess,
  onCancel,
}: PortfolioCapitalEntryFormProps) {
  const { t } = useTranslation("portfolioBooks");
  const portfolioCapitalContribute = useFinanceStore(
    (s) => s.portfolioCapitalContribute,
  );
  const portfolioCapitalWithdraw = useFinanceStore(
    (s) => s.portfolioCapitalWithdraw,
  );
  const portfolioCapitalPnl = useFinanceStore((s) => s.portfolioCapitalPnl);
  const portfolioCapitalPeriodPnl = useFinanceStore(
    (s) => s.portfolioCapitalPeriodPnl,
  );

  const [partyKey, setPartyKey] = useState("");
  const [mode, setMode] = useState<
    "contribute" | "withdraw" | "pnl" | "period"
  >("contribute");
  const [amount, setAmount] = useState("");
  const [totalCost, setTotalCost] = useState("");
  const [availableCash, setAvailableCash] = useState("");
  const [date, setDate] = useState(todayLocalYmd);
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(!isMobile);

  const periodPnlPreview = useMemo(() => {
    if (mode !== "period") return null;
    const cost = Number(totalCost);
    const cash = Number(availableCash);
    if (totalCost.trim() === "" || availableCash.trim() === "") return null;
    return computePeriodPnlFromMark({
      totalCost: cost,
      availableCash: cash,
      partyEquitySum,
    });
  }, [mode, totalCost, availableCash, partyEquitySum]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    if (mode === "period") {
      const cost = Number(totalCost);
      const cash = Number(availableCash);
      const n = computePeriodPnlFromMark({
        totalCost: cost,
        availableCash: cash,
        partyEquitySum,
      });
      if (n == null) {
        setMsg(t("capital.invalidCostCash"));
        return;
      }
      if (n === 0) {
        setMsg(t("capital.zeroPeriodPnl"));
        return;
      }
      const err = portfolioCapitalPeriodPnl({
        bookId,
        totalAmount: n,
        currency: bookCcy,
        date,
        note: note.trim() || t("capital.periodPnlNoteDefault"),
        createdBy: user?.id ?? null,
        members,
        participants,
        capitalEvents,
      });
      setMsg(
        err ||
          t("capital.periodPnlRecorded", {
            amount: formatMoney(n, bookCcy, { signed: true }),
          }),
      );
      if (!err) {
        setTotalCost("");
        setAvailableCash("");
        if (isMobile && !embeddedInDialog) setFormOpen(false);
        onSuccess?.();
      }
      return;
    }
    const n = Number(amount);
    if (!Number.isFinite(n)) {
      setMsg(t("capital.invalidAmount"));
      return;
    }
    if (!partyKey) {
      setMsg(t("capital.selectPartyError"));
      return;
    }
    const memberUserId = partyKey.startsWith("m:") ? partyKey.slice(2) : null;
    const participantId = partyKey.startsWith("p:") ? partyKey.slice(2) : null;
    const base = {
      bookId,
      memberUserId,
      participantId,
      amount: n,
      currency: bookCcy,
      date,
      note: note.trim() || null,
      createdBy: user?.id ?? null,
    };
    let err: string | null = null;
    if (mode === "contribute") err = portfolioCapitalContribute(base);
    else if (mode === "withdraw") err = portfolioCapitalWithdraw(base);
    else err = portfolioCapitalPnl(base);
    setMsg(err || t("capital.saved"));
    if (!err) {
      setAmount("");
      setNote("");
      if (isMobile && !embeddedInDialog) setFormOpen(false);
      onSuccess?.();
    }
  };

  if (isMobile && !embeddedInDialog && !formOpen) {
    return (
      <>
        <button
          type="button"
          className="action-btn"
          onClick={() => setFormOpen(true)}
          style={{
            ...btnGhost,
            alignSelf: "stretch",
            padding: "10px 12px",
            fontSize: "0.8rem",
            fontWeight: 600,
            borderColor: "var(--ft-accent-border)",
            color: "var(--ft-accent-text)",
            background: "var(--ft-accent-soft)",
          }}
        >
          {t("capital.entryDialogTitle")}
        </button>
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
      </>
    );
  }

  return (
    <>
      <form
        onSubmit={submit}
        style={{ display: "flex", flexDirection: "column", gap: 8 }}
      >
        {isMobile && !embeddedInDialog ? (
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 8,
            }}
          >
            <span
              style={{
                fontSize: "0.75rem",
                color: "var(--ft-text-muted)",
                fontWeight: 600,
              }}
            >
              {t("capital.entryDialogTitle")}
            </span>
            <button
              type="button"
              style={btnGhost}
              onClick={() => {
                setFormOpen(false);
                onCancel?.();
              }}
              aria-label={t("capital.collapseAria")}
            >
              {t("capital.collapse")}
            </button>
          </div>
        ) : null}
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {(
            [
              ["contribute", t("capital.modeContribute")],
              ["withdraw", t("capital.modeWithdraw")],
              ["pnl", t("capital.modePnl")],
              ["period", t("capital.modePeriod")],
            ] as const
          ).map(([k, lab]) => (
            <button
              key={k}
              type="button"
              style={{
                ...btnGhost,
                borderColor:
                  mode === k
                    ? "var(--ft-accent-strong)"
                    : "var(--ft-glass-border)",
                color:
                  mode === k ? "var(--ft-accent-text)" : "var(--ft-text-dim)",
              }}
              onClick={() => setMode(k)}
            >
              {lab}
            </button>
          ))}
        </div>
        {mode !== "period" ? (
          <AppSelect
            value={partyKey}
            onChange={setPartyKey}
            options={partyOptions.map((o) => ({
              value: o.key,
              label: o.label,
            }))}
            placeholder={t("capital.selectPartyPlaceholder")}
            required
            aria-label={t("capital.partyAria")}
          />
        ) : (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 8,
              fontSize: "0.75rem",
              color: "var(--ft-text-muted)",
            }}
          >
            <p style={{ margin: 0 }}>{t("capital.periodFormula")}</p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              <input
                style={{ ...inputStyle, flex: "1 1 120px" }}
                type="number"
                step="any"
                placeholder={t("capital.totalCostPlaceholder")}
                value={totalCost}
                onChange={(e) => setTotalCost(e.target.value)}
                required
                aria-label={t("capital.totalCostPlaceholder")}
              />
              <input
                style={{ ...inputStyle, flex: "1 1 120px" }}
                type="number"
                step="any"
                placeholder={t("capital.availableCashPlaceholder")}
                value={availableCash}
                onChange={(e) => setAvailableCash(e.target.value)}
                required
                aria-label={t("capital.availableCashPlaceholder")}
              />
            </div>
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                gap: "8px 16px",
                color: "var(--ft-text-dim)",
              }}
            >
              <span>
                {t("capital.totalEquity")}{" "}
                <strong style={{ color: "var(--ft-text-secondary)" }}>
                  {formatMoney(partyEquitySum, bookCcy)}
                </strong>
              </span>
              <span>
                {t("capital.periodProfit")}{" "}
                <strong
                  style={{
                    color:
                      periodPnlPreview == null
                        ? "var(--ft-text-faint)"
                        : periodPnlPreview >= 0
                          ? "var(--ft-success-pale)"
                          : "var(--ft-danger-pale)",
                  }}
                >
                  {periodPnlPreview == null
                    ? "—"
                    : formatMoney(periodPnlPreview, bookCcy, {
                        signed: true,
                      })}
                </strong>
              </span>
            </div>
          </div>
        )}
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {mode !== "period" ? (
            <input
              style={{ ...inputStyle, flex: "1 1 100px" }}
              type="number"
              step="any"
              placeholder={t("capital.amountPlaceholder")}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
            />
          ) : null}
          <DateField
            value={date}
            onChange={setDate}
            required
            aria-label={t("capital.dateAria")}
          />
          <input
            style={{ ...inputStyle, flex: "2 1 140px" }}
            placeholder={t("capital.notePlaceholder")}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <button type="submit" style={btnGhost}>
            {t("capital.submit")}
          </button>
        </div>
      </form>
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
    </>
  );
}
