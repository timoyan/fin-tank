import type React from "react";
import { useId, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { PersonalCategorySelect } from "@/entities/category";
import {
  inferAnnualRatePct,
  monthsBetweenInclusive,
  normalizeLoan,
  normalizeLoanRatePeriod,
} from "@/shared/model/finance/loanEngine";
import { todayLocalYmd } from "@/shared/model/finance/scheduleTime";
import type {
  Loan,
  LoanKind,
  LoanRatePeriod,
} from "@/shared/model/finance/types";
import AppSelect from "@/shared/ui/AppSelect";
import { DateField } from "@/shared/ui/DateField";
import {
  btnGhost,
  btnPrimary,
  inputStyle,
  newId,
  sectionTitle,
} from "./loansPanelStyles";

type LoanCreateFormProps = {
  tankOpts: { value: string; label: string }[];
  onSuccess: (loanData: Loan, rateData: LoanRatePeriod) => void;
  onCancel: () => void;
  setMsg: (msg: string | null) => void;
};

export function LoanCreateForm({
  tankOpts,
  onSuccess,
  onCancel,
  setMsg,
}: LoanCreateFormProps) {
  const { t } = useTranslation("loans");
  const kindOpts = useMemo(
    () => [
      { value: "mortgage" as LoanKind, label: t("kinds.mortgage") },
      {
        value: "personal_credit" as LoanKind,
        label: t("kinds.personal_credit"),
      },
      { value: "other" as LoanKind, label: t("kinds.other") },
    ],
    [t],
  );
  const [form, setForm] = useState({
    name: "",
    kind: "mortgage" as LoanKind,
    currency: "TWD" as "TWD" | "USD",
    original: "",
    balance: "",
    payment: "",
    termMonths: "",
    ratePct: "",
    startDate: todayLocalYmd(),
    endDate: "",
    graceEnd: "",
    paymentDay: "1",
    debitTankId: "",
    interestCatId: "",
    principalCatId: "",
    feeCatId: "",
  });

  const startDateId = useId();
  const endDateId = useId();
  const graceEndId = useId();
  const update = (patch: Partial<typeof form>) =>
    setForm((prev) => ({ ...prev, ...patch }));

  const tryInferRate = () => {
    const P = Number(form.original);
    const A = Number(form.payment);
    let n = Number(form.termMonths);
    if (!(n >= 1) && form.startDate && form.endDate) {
      n = monthsBetweenInclusive(form.startDate, form.endDate);
      if (n >= 1) update({ termMonths: String(n) });
    }
    const inferred = inferAnnualRatePct(P, A, n);
    if (inferred == null) {
      setMsg(t("validation.cannotInferRate"));
      return;
    }
    update({ ratePct: String(inferred) });
    setMsg(t("messages.rateInferred", { rate: inferred }));
  };

  const submitCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      setMsg(t("validation.nameRequired"));
      return;
    }
    if (!form.startDate || !form.endDate || form.startDate > form.endDate) {
      setMsg(t("validation.invalidDateRange"));
      return;
    }
    if (
      form.graceEnd &&
      (form.graceEnd < form.startDate || form.graceEnd > form.endDate)
    ) {
      setMsg(t("validation.invalidGraceDate"));
      return;
    }
    if (!form.debitTankId || !form.interestCatId || !form.principalCatId) {
      setMsg(t("validation.accountsRequired"));
      return;
    }
    const rate = Number(form.ratePct);
    if (!Number.isFinite(rate) || rate < 0) {
      setMsg(t("validation.invalidRate"));
      return;
    }
    const loanId = newId("loan");
    const rateId = newId("lrate");
    const now = Date.now();
    let term = Number(form.termMonths);
    if (!(term >= 1))
      term = monthsBetweenInclusive(form.startDate, form.endDate) || 1;

    const loan = normalizeLoan({
      id: loanId,
      name: form.name.trim(),
      kind: form.kind,
      currency: form.currency,
      original_principal: Number(form.original) || 0,
      balance: Number(form.balance) || 0,
      payment_amount: Number(form.payment) || 0,
      term_months: term,
      payment_day: Number(form.paymentDay) || 1,
      debit_funding_id: form.debitTankId,
      interest_category_id: form.interestCatId,
      principal_category_id: form.principalCatId,
      fee_category_id: form.feeCatId || null,
      start_date: form.startDate,
      end_date: form.endDate,
      grace_end_date: form.graceEnd || null,
      debit_from_date: todayLocalYmd(),
      status: "open",
      note: null,
      updated_at: now,
      is_deleted: 0,
    });

    const ratePeriod = normalizeLoanRatePeriod({
      id: rateId,
      loan_id: loanId,
      effective_from: form.startDate,
      annual_rate_pct: rate,
      updated_at: now,
      is_deleted: 0,
    });

    onSuccess(loan, ratePeriod);
  };

  return (
    <form
      onSubmit={submitCreate}
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 8,
        padding: 12,
        borderRadius: 8,
        border: "1px solid var(--ft-border-subtle)",
        background: "var(--ft-glass-bg)",
      }}
    >
      <h3 style={sectionTitle}>{t("actions.add")}</h3>
      <input
        style={inputStyle}
        placeholder={t("fields.name")}
        value={form.name}
        onChange={(e) => update({ name: e.target.value })}
        required
      />
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <AppSelect
          value={form.kind}
          onChange={(v) => update({ kind: v as LoanKind })}
          options={kindOpts}
          aria-label={t("fields.kind")}
          style={{ flex: "1 1 100px", minWidth: 100 }}
        />
        <AppSelect
          value={form.currency}
          onChange={(v) => update({ currency: v === "USD" ? "USD" : "TWD" })}
          options={[
            { value: "TWD", label: "TWD" },
            { value: "USD", label: "USD" },
          ]}
          aria-label={t("fields.currency")}
          style={{ width: "5.5rem" }}
        />
      </div>
      <input
        style={inputStyle}
        type="number"
        step="any"
        placeholder={t("fields.original")}
        value={form.original}
        onChange={(e) => update({ original: e.target.value })}
      />
      <input
        style={inputStyle}
        type="number"
        step="any"
        placeholder={t("fields.balance")}
        value={form.balance}
        onChange={(e) => update({ balance: e.target.value })}
      />
      <input
        style={inputStyle}
        type="number"
        step="any"
        placeholder={t("fields.payment")}
        value={form.payment}
        onChange={(e) => update({ payment: e.target.value })}
      />
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <label
          htmlFor={startDateId}
          style={{
            flex: "1 1 120px",
            fontSize: "0.75rem",
            color: "var(--ft-text-muted)",
          }}
        >
          {t("fields.startDate")}
          <div style={{ marginTop: 4 }}>
            <DateField
              id={startDateId}
              value={form.startDate}
              onChange={(v) => update({ startDate: v })}
              required
            />
          </div>
        </label>
        <label
          htmlFor={endDateId}
          style={{
            flex: "1 1 120px",
            fontSize: "0.75rem",
            color: "var(--ft-text-muted)",
          }}
        >
          {t("fields.endDate")}
          <div style={{ marginTop: 4 }}>
            <DateField
              id={endDateId}
              value={form.endDate}
              onChange={(v) => update({ endDate: v })}
              required
            />
          </div>
        </label>
      </div>
      <label
        htmlFor={graceEndId}
        style={{ fontSize: "0.75rem", color: "var(--ft-text-muted)" }}
      >
        {t("fields.graceEnd")}
        <div style={{ marginTop: 4 }}>
          <DateField
            id={graceEndId}
            value={form.graceEnd}
            onChange={(v) => update({ graceEnd: v })}
          />
        </div>
      </label>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <input
          style={{ ...inputStyle, flex: "1 1 80px" }}
          type="number"
          placeholder={t("fields.termMonths")}
          value={form.termMonths}
          onChange={(e) => update({ termMonths: e.target.value })}
        />
        <input
          style={{ ...inputStyle, flex: "1 1 80px" }}
          type="number"
          step="any"
          placeholder={t("fields.ratePct")}
          value={form.ratePct}
          onChange={(e) => update({ ratePct: e.target.value })}
        />
        <button type="button" style={btnGhost} onClick={tryInferRate}>
          {t("actions.inferRate")}
        </button>
      </div>
      <input
        style={inputStyle}
        type="number"
        min={1}
        max={31}
        placeholder={t("fields.paymentDay")}
        value={form.paymentDay}
        onChange={(e) => update({ paymentDay: e.target.value })}
      />
      <AppSelect
        value={form.debitTankId}
        onChange={(v) => update({ debitTankId: v })}
        options={tankOpts}
        placeholder={t("fields.debitAccount")}
        required
        aria-label={t("fields.debitAccount")}
      />
      <PersonalCategorySelect
        mode="payment"
        value={form.interestCatId}
        onChange={(v) => update({ interestCatId: v })}
        placeholder={t("fields.interestCategory")}
        required
        aria-label={t("fields.interestCategory")}
      />
      <PersonalCategorySelect
        mode="payment"
        value={form.principalCatId}
        onChange={(v) => update({ principalCatId: v })}
        placeholder={t("fields.principalCategory")}
        required
        aria-label={t("fields.principalCategory")}
      />
      <PersonalCategorySelect
        mode="payment"
        value={form.feeCatId}
        onChange={(v) => update({ feeCatId: v })}
        placeholder={t("fields.feeCategoryPlaceholder")}
        aria-label={t("fields.feeCategory")}
      />
      <div style={{ display: "flex", gap: 8 }}>
        <button type="submit" style={btnPrimary}>
          {t("actions.save")}
        </button>
        <button type="button" style={btnGhost} onClick={onCancel}>
          {t("actions.cancel")}
        </button>
      </div>
    </form>
  );
}
