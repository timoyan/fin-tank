import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { formatNumber } from "@/shared/i18n";
import type { RetirementPlan } from "@/shared/model/finance/types";
import { ft } from "@/shared/ui/tokens";
import type { ExpenseBaselineSuggestion } from "../lib/expenseBaseline";
import {
  retirementCardTitleStyle,
  retirementCheckboxStyle,
  retirementFieldLabelStyle,
  retirementHintStyle,
  retirementSectionStyle,
  retirementSubCardStyle,
  tabularNumStyle,
} from "./retirementUiStyles";

export interface RetirementCoreInputsCardProps {
  plan: RetirementPlan;
  currentAge: number;
  currentYear: number;
  onUpdatePlan: (patch: Partial<Omit<RetirementPlan, "updated_at">>) => void;
  onComputeSuggestedExpense: (
    excludeLoans: boolean,
  ) => ExpenseBaselineSuggestion;
}

function coreDraftSignature(plan: RetirementPlan): string {
  return JSON.stringify([
    plan.birth_year,
    plan.target_retirement_age,
    plan.post_retire_monthly_expense,
    plan.pre_retire_monthly_contribution,
  ]);
}

function parseFiniteField(raw: string): number | null {
  if (raw.trim() === "") return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

/**
 * Primary above-the-fold card containing only the 4 essential retirement inputs
 * (birth year, target retirement age, post-retirement monthly expense with
 * recent-spending suggestion, and pre-retirement monthly contribution).
 * Valid edits apply immediately so the verdict banner, KPIs, and chart stay live.
 */
export function RetirementCoreInputsCard({
  plan,
  currentAge,
  currentYear,
  onUpdatePlan,
  onComputeSuggestedExpense,
}: RetirementCoreInputsCardProps) {
  const { t } = useTranslation("retirement");
  const [excludeLoans, setExcludeLoans] = useState(true);
  const [suggestionHint, setSuggestionHint] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  const [draft, setDraft] = useState({
    birthYear: String(plan.birth_year),
    targetRetirementAge: String(plan.target_retirement_age),
    postRetireMonthlyExpense: String(plan.post_retire_monthly_expense),
    preRetireMonthlyContribution: String(plan.pre_retire_monthly_contribution),
  });

  const lastSyncedSigRef = useRef(coreDraftSignature(plan));

  useEffect(() => {
    const nextSig = coreDraftSignature(plan);
    if (nextSig === lastSyncedSigRef.current) return;
    lastSyncedSigRef.current = nextSig;
    setDraft({
      birthYear: String(plan.birth_year),
      targetRetirementAge: String(plan.target_retirement_age),
      postRetireMonthlyExpense: String(plan.post_retire_monthly_expense),
      preRetireMonthlyContribution: String(
        plan.pre_retire_monthly_contribution,
      ),
    });
  }, [plan]);

  const handleBirthYearChange = (raw: string) => {
    setDraft((d) => ({ ...d, birthYear: raw }));
    const parsed = parseFiniteField(raw);
    if (parsed === null) {
      setValidationError(t("params.errBirthYear"));
      return;
    }
    const birthYear = Math.round(parsed);
    if (birthYear < 1920 || birthYear > currentYear) {
      setValidationError(t("params.errBirthYear"));
      return;
    }
    const derivedAge = currentYear - birthYear;
    if (plan.life_expectancy_age <= derivedAge) {
      setValidationError(t("params.errLifeExpectancy", { age: derivedAge }));
      return;
    }
    setValidationError(null);
    onUpdatePlan({ birth_year: birthYear });
  };

  const handleTargetRetireAgeChange = (raw: string) => {
    setDraft((d) => ({ ...d, targetRetirementAge: raw }));
    const parsed = parseFiniteField(raw);
    if (parsed === null) {
      setValidationError(t("params.errNumbers"));
      return;
    }
    const age = Math.round(parsed);
    if (age < 1 || age > 100) {
      setValidationError(t("params.errNumbers"));
      return;
    }
    if (plan.life_expectancy_age <= age) {
      setValidationError(t("params.errLifeExpectancy", { age: currentAge }));
      return;
    }
    setValidationError(null);
    onUpdatePlan({ target_retirement_age: age });
  };

  const handleMonthlyExpenseChange = (raw: string) => {
    setDraft((d) => ({ ...d, postRetireMonthlyExpense: raw }));
    const parsed = parseFiniteField(raw);
    if (parsed === null || parsed < 0) {
      setValidationError(t("params.errNumbers"));
      return;
    }
    setValidationError(null);
    onUpdatePlan({ post_retire_monthly_expense: parsed });
  };

  const handleMonthlyContribChange = (raw: string) => {
    setDraft((d) => ({ ...d, preRetireMonthlyContribution: raw }));
    const parsed = parseFiniteField(raw);
    if (parsed === null || parsed < 0) {
      setValidationError(t("params.errNumbers"));
      return;
    }
    setValidationError(null);
    onUpdatePlan({ pre_retire_monthly_contribution: parsed });
  };

  const handleSuggestExpense = () => {
    const res = onComputeSuggestedExpense(excludeLoans);
    if (res.monthCount === 0 || res.monthlyAverageTwd <= 0) {
      setSuggestionHint(t("params.suggestEmpty"));
      return;
    }
    setDraft((d) => ({
      ...d,
      postRetireMonthlyExpense: String(res.monthlyAverageTwd),
    }));
    setValidationError(null);
    onUpdatePlan({ post_retire_monthly_expense: res.monthlyAverageTwd });
    setSuggestionHint(
      t("params.suggestApplied", {
        months: res.monthCount,
        loansNote: excludeLoans ? t("params.suggestLoansExcluded") : "",
        amount: `NT$ ${formatNumber(res.monthlyAverageTwd)}`,
      }),
    );
  };

  return (
    <section
      className="glass-panel"
      aria-label={t("core.sectionAria")}
      style={retirementSectionStyle}
    >
      <div>
        <h2 style={retirementCardTitleStyle}>{t("core.title")}</h2>
        <p style={retirementHintStyle}>{t("core.subtitle")}</p>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
          gap: "12px",
          alignItems: "start",
        }}
      >
        <div style={retirementFieldLabelStyle}>
          <label style={retirementFieldLabelStyle}>
            <span>{t("params.birthYear")}</span>
            <input
              type="number"
              className="ark-input"
              value={draft.birthYear}
              onChange={(e) => handleBirthYearChange(e.target.value)}
            />
          </label>
          <span
            style={{
              ...tabularNumStyle,
              fontSize: "0.75rem",
              color: ft.textMuted,
            }}
          >
            {t("core.currentAgeHint", { age: currentAge })}
          </span>
        </div>

        <label style={retirementFieldLabelStyle}>
          <span>{t("params.targetRetireAge")}</span>
          <input
            type="number"
            min="1"
            max="100"
            className="ark-input"
            value={draft.targetRetirementAge}
            onChange={(e) => handleTargetRetireAgeChange(e.target.value)}
          />
        </label>

        <label style={retirementFieldLabelStyle}>
          <span>{t("params.postRetireExpense")}</span>
          <input
            type="number"
            min="0"
            className="ark-input"
            value={draft.postRetireMonthlyExpense}
            onChange={(e) => handleMonthlyExpenseChange(e.target.value)}
          />
        </label>

        <label style={retirementFieldLabelStyle}>
          <span>{t("params.preRetireContrib")}</span>
          <input
            type="number"
            min="0"
            className="ark-input"
            value={draft.preRetireMonthlyContribution}
            onChange={(e) => handleMonthlyContribChange(e.target.value)}
          />
        </label>
      </div>

      <div
        className="glass-panel-light"
        style={{
          ...retirementSubCardStyle,
          flexDirection: "row",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <label
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "8px",
            minHeight: 28,
            fontSize: "0.8125rem",
            color: ft.textSecondary,
            cursor: "pointer",
          }}
        >
          <input
            type="checkbox"
            style={retirementCheckboxStyle}
            checked={excludeLoans}
            onChange={(e) => setExcludeLoans(e.target.checked)}
          />
          <span>{t("params.excludeLoansLabel")}</span>
        </label>
        <button
          type="button"
          className="ft-btn ft-btn--ghost"
          onClick={handleSuggestExpense}
        >
          {t("params.suggestExpenseBtn")}
        </button>
      </div>

      {suggestionHint && (
        <div style={{ fontSize: "0.8125rem", color: ft.accentText }}>
          {suggestionHint}
        </div>
      )}
      {validationError && (
        <div
          role="alert"
          style={{ fontSize: "0.8125rem", color: ft.dangerText }}
        >
          {validationError}
        </div>
      )}
    </section>
  );
}
