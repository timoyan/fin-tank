import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type {
  RetirementAssetCheckpoint,
  RetirementCashflowEvent,
  RetirementPlan,
  RetirementTargetMode,
} from "@/shared/model/finance/types";
import AppSelect from "@/shared/ui/AppSelect";
import { ft } from "@/shared/ui/tokens";
import type { ExpenseBaselineSuggestion } from "../lib/expenseBaseline";
import { CashflowEventForm } from "./CashflowEventForm";
import {
  retirementCardTitleStyle,
  retirementCheckboxStyle,
  retirementDeleteBtnStyle,
  retirementFieldLabelStyle,
  retirementHintStyle,
  retirementPrimaryBtnStyle,
  retirementRowActionBtnStyle,
  retirementSectionStyle,
  retirementSubCardStyle,
  tabularNumStyle,
} from "./retirementUiStyles";

export interface ParamsAndEventsSectionProps {
  plan: RetirementPlan;
  currentAge: number;
  currentYear: number;
  events: readonly RetirementCashflowEvent[];
  onUpdatePlan: (patch: Partial<Omit<RetirementPlan, "updated_at">>) => void;
  onComputeSuggestedExpense: (
    excludeLoans: boolean,
  ) => ExpenseBaselineSuggestion;
  onSaveEvent: (event: Omit<RetirementCashflowEvent, "updated_at">) => void;
  onDeleteEvent: (id: string) => void;
}

function planDraftSignature(plan: RetirementPlan): string {
  return JSON.stringify([
    plan.birth_year,
    plan.target_retirement_age,
    plan.life_expectancy_age,
    plan.pre_retire_monthly_contribution,
    plan.post_retire_monthly_expense,
    plan.inflation_rate_pct,
    plan.cash_return_pct,
    plan.invest_pre_return_pct,
    plan.invest_post_return_pct,
    plan.target_mode,
    plan.swr_pct,
    plan.deduct_pensions_from_target,
    plan.target_monthly_passive_income_twd,
    plan.target_final_asset_twd,
    plan.final_asset_checkpoint,
  ]);
}

function parseFiniteField(raw: string): number | null {
  if (raw.trim() === "") return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

export function ParamsAndEventsSection({
  plan,
  currentAge,
  currentYear,
  events,
  onUpdatePlan,
  onComputeSuggestedExpense,
  onSaveEvent,
  onDeleteEvent,
}: ParamsAndEventsSectionProps) {
  const { t } = useTranslation("retirement");
  const freqLabel = (freq: string) =>
    freq === "one_time"
      ? t("params.freqOneTime")
      : freq === "monthly"
        ? t("params.freqMonthly")
        : t("params.freqYearly");
  const [excludeLoans, setExcludeLoans] = useState(true);
  const [suggestionHint, setSuggestionHint] = useState<string | null>(null);
  const [eventFormState, setEventFormState] = useState<{
    open: boolean;
    editing: RetirementCashflowEvent | null;
  }>({ open: false, editing: null });

  const [draft, setDraft] = useState({
    birthYear: String(plan.birth_year),
    targetRetirementAge: String(plan.target_retirement_age),
    lifeExpectancyAge: String(plan.life_expectancy_age),
    preRetireMonthlyContribution: String(plan.pre_retire_monthly_contribution),
    postRetireMonthlyExpense: String(plan.post_retire_monthly_expense),
    inflationRatePct: String(plan.inflation_rate_pct),
    cashReturnPct: String(plan.cash_return_pct),
    investPreReturnPct: String(plan.invest_pre_return_pct),
    investPostReturnPct: String(plan.invest_post_return_pct),
    targetMode: plan.target_mode,
    swrPct: String(plan.swr_pct),
    deductPensionsFromTarget: plan.deduct_pensions_from_target,
    targetMonthlyPassiveIncomeTwd: String(
      plan.target_monthly_passive_income_twd,
    ),
    targetFinalAssetTwd: String(plan.target_final_asset_twd),
    finalAssetCheckpoint: plan.final_asset_checkpoint,
    validationError: null as string | null,
  });

  const lastSyncedSigRef = useRef(planDraftSignature(plan));

  useEffect(() => {
    const nextSig = planDraftSignature(plan);
    if (nextSig === lastSyncedSigRef.current) return;
    lastSyncedSigRef.current = nextSig;
    setDraft((prev) => ({
      ...prev,
      birthYear: String(plan.birth_year),
      targetRetirementAge: String(plan.target_retirement_age),
      lifeExpectancyAge: String(plan.life_expectancy_age),
      preRetireMonthlyContribution: String(
        plan.pre_retire_monthly_contribution,
      ),
      postRetireMonthlyExpense: String(plan.post_retire_monthly_expense),
      inflationRatePct: String(plan.inflation_rate_pct),
      cashReturnPct: String(plan.cash_return_pct),
      investPreReturnPct: String(plan.invest_pre_return_pct),
      investPostReturnPct: String(plan.invest_post_return_pct),
      targetMode: plan.target_mode,
      swrPct: String(plan.swr_pct),
      deductPensionsFromTarget: plan.deduct_pensions_from_target,
      targetMonthlyPassiveIncomeTwd: String(
        plan.target_monthly_passive_income_twd,
      ),
      targetFinalAssetTwd: String(plan.target_final_asset_twd),
      finalAssetCheckpoint: plan.final_asset_checkpoint,
    }));
  }, [plan]);

  const handleApplyParams = (e: React.FormEvent) => {
    e.preventDefault();
    const birthYear = Math.round(Number(draft.birthYear));
    const targetRetirementAge = Math.round(Number(draft.targetRetirementAge));
    const lifeExpectancyAge = Math.round(Number(draft.lifeExpectancyAge));
    const derivedAge = currentYear - birthYear;
    const swrPct = parseFiniteField(draft.swrPct);
    const preRetireMonthlyContribution = parseFiniteField(
      draft.preRetireMonthlyContribution,
    );
    const postRetireMonthlyExpense = parseFiniteField(
      draft.postRetireMonthlyExpense,
    );
    const inflationRatePct = parseFiniteField(draft.inflationRatePct);
    const cashReturnPct = parseFiniteField(draft.cashReturnPct);
    const investPreReturnPct = parseFiniteField(draft.investPreReturnPct);
    const investPostReturnPct = parseFiniteField(draft.investPostReturnPct);
    const targetMonthlyPassiveIncomeTwd = parseFiniteField(
      draft.targetMonthlyPassiveIncomeTwd,
    );
    const targetFinalAssetTwd = parseFiniteField(draft.targetFinalAssetTwd);

    if (
      !Number.isFinite(birthYear) ||
      birthYear < 1920 ||
      birthYear > currentYear
    ) {
      setDraft((d) => ({ ...d, validationError: t("params.errBirthYear") }));
      return;
    }
    if (
      !Number.isFinite(lifeExpectancyAge) ||
      lifeExpectancyAge <= derivedAge ||
      lifeExpectancyAge <= targetRetirementAge
    ) {
      setDraft((d) => ({
        ...d,
        validationError: t("params.errLifeExpectancy", { age: derivedAge }),
      }));
      return;
    }
    if (swrPct === null || swrPct < 0.5 || swrPct > 20) {
      setDraft((d) => ({
        ...d,
        validationError: t("params.errSwr"),
      }));
      return;
    }
    if (
      preRetireMonthlyContribution === null ||
      preRetireMonthlyContribution < 0 ||
      postRetireMonthlyExpense === null ||
      postRetireMonthlyExpense < 0 ||
      inflationRatePct === null ||
      cashReturnPct === null ||
      investPreReturnPct === null ||
      investPostReturnPct === null ||
      targetMonthlyPassiveIncomeTwd === null ||
      targetMonthlyPassiveIncomeTwd < 0 ||
      targetFinalAssetTwd === null ||
      targetFinalAssetTwd < 0
    ) {
      setDraft((d) => ({
        ...d,
        validationError: t("params.errNumbers"),
      }));
      return;
    }

    onUpdatePlan({
      birth_year: birthYear,
      target_retirement_age: targetRetirementAge,
      life_expectancy_age: lifeExpectancyAge,
      pre_retire_monthly_contribution: preRetireMonthlyContribution,
      post_retire_monthly_expense: postRetireMonthlyExpense,
      inflation_rate_pct: inflationRatePct,
      cash_return_pct: cashReturnPct,
      invest_pre_return_pct: investPreReturnPct,
      invest_post_return_pct: investPostReturnPct,
      target_mode: draft.targetMode,
      swr_pct: swrPct,
      deduct_pensions_from_target: draft.deductPensionsFromTarget,
      target_monthly_passive_income_twd: targetMonthlyPassiveIncomeTwd,
      target_final_asset_twd: targetFinalAssetTwd,
      final_asset_checkpoint: draft.finalAssetCheckpoint,
    });
    setDraft((d) => ({ ...d, validationError: null }));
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
      validationError: null,
    }));
    onUpdatePlan({ post_retire_monthly_expense: res.monthlyAverageTwd });
    setSuggestionHint(
      t("params.suggestApplied", {
        months: res.monthCount,
        loansNote: excludeLoans ? t("params.suggestLoansExcluded") : "",
        amount: `NT$ ${res.monthlyAverageTwd.toLocaleString("zh-TW")}`,
      }),
    );
  };

  return (
    <div style={{ display: "grid", gap: "18px" }}>
      <form
        noValidate
        onSubmit={handleApplyParams}
        className="glass-panel"
        aria-label={t("params.formAria")}
        style={retirementSectionStyle}
      >
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "12px",
          }}
        >
          <h3 style={retirementCardTitleStyle}>{t("params.formTitle")}</h3>
          <button
            type="submit"
            className="ft-btn"
            style={retirementPrimaryBtnStyle}
          >
            {t("params.apply")}
          </button>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(185px, 1fr))",
            gap: "12px",
          }}
        >
          <label style={retirementFieldLabelStyle}>
            <span>{t("params.birthYear")}</span>
            <input
              type="number"
              className="ark-input"
              value={draft.birthYear}
              onChange={(e) =>
                setDraft((d) => ({
                  ...d,
                  birthYear: e.target.value,
                  validationError: null,
                }))
              }
            />
          </label>
          <label style={retirementFieldLabelStyle}>
            <span>{t("params.targetRetireAge")}</span>
            <input
              type="number"
              min="1"
              max="100"
              className="ark-input"
              value={draft.targetRetirementAge}
              onChange={(e) =>
                setDraft((d) => ({
                  ...d,
                  targetRetirementAge: e.target.value,
                  validationError: null,
                }))
              }
            />
          </label>
          <label style={retirementFieldLabelStyle}>
            <span>{t("params.lifeExpectancyAge")}</span>
            <input
              type="number"
              min="1"
              max="120"
              className="ark-input"
              value={draft.lifeExpectancyAge}
              onChange={(e) =>
                setDraft((d) => ({
                  ...d,
                  lifeExpectancyAge: e.target.value,
                  validationError: null,
                }))
              }
            />
          </label>
          <label style={retirementFieldLabelStyle}>
            <span>{t("params.preRetireContrib")}</span>
            <input
              type="number"
              min="0"
              className="ark-input"
              value={draft.preRetireMonthlyContribution}
              onChange={(e) =>
                setDraft((d) => ({
                  ...d,
                  preRetireMonthlyContribution: e.target.value,
                }))
              }
            />
          </label>
          <label style={retirementFieldLabelStyle}>
            <span>{t("params.postRetireExpense")}</span>
            <input
              type="number"
              min="0"
              className="ark-input"
              value={draft.postRetireMonthlyExpense}
              onChange={(e) =>
                setDraft((d) => ({
                  ...d,
                  postRetireMonthlyExpense: e.target.value,
                }))
              }
            />
          </label>
          <label style={retirementFieldLabelStyle}>
            <span>{t("params.inflationRate")}</span>
            <input
              type="number"
              step="0.1"
              className="ark-input"
              value={draft.inflationRatePct}
              onChange={(e) =>
                setDraft((d) => ({ ...d, inflationRatePct: e.target.value }))
              }
            />
          </label>
          <label style={retirementFieldLabelStyle}>
            <span>{t("params.cashReturn")}</span>
            <input
              type="number"
              step="0.1"
              className="ark-input"
              value={draft.cashReturnPct}
              onChange={(e) =>
                setDraft((d) => ({ ...d, cashReturnPct: e.target.value }))
              }
            />
          </label>
          <label style={retirementFieldLabelStyle}>
            <span>{t("params.investPreReturn")}</span>
            <input
              type="number"
              step="0.1"
              className="ark-input"
              value={draft.investPreReturnPct}
              onChange={(e) =>
                setDraft((d) => ({ ...d, investPreReturnPct: e.target.value }))
              }
            />
          </label>
          <label style={retirementFieldLabelStyle}>
            <span>{t("params.investPostReturn")}</span>
            <input
              type="number"
              step="0.1"
              className="ark-input"
              value={draft.investPostReturnPct}
              onChange={(e) =>
                setDraft((d) => ({ ...d, investPostReturnPct: e.target.value }))
              }
            />
          </label>
        </div>

        <div
          className="glass-panel-light"
          style={{
            ...retirementSubCardStyle,
            gap: "12px",
          }}
        >
          <div
            style={{
              fontWeight: 700,
              fontSize: "0.875rem",
              color: ft.text,
            }}
          >
            {t("params.targetSettingsTitle")}
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(185px, 1fr))",
              gap: "12px",
              alignItems: "end",
            }}
          >
            <div style={retirementFieldLabelStyle}>
              <span>{t("params.targetModeLabel")}</span>
              <AppSelect
                aria-label={t("params.targetModeAria")}
                value={draft.targetMode}
                options={[
                  {
                    value: "living_expense",
                    label: t("params.modeLivingLong"),
                  },
                  {
                    value: "passive_income",
                    label: t("params.modePassiveLong"),
                  },
                  { value: "final_asset", label: t("params.modeFinalLong") },
                ]}
                onChange={(v) =>
                  setDraft((d) => ({
                    ...d,
                    targetMode: v as RetirementTargetMode,
                    validationError: null,
                  }))
                }
              />
            </div>

            {draft.targetMode !== "final_asset" ? (
              <>
                <label style={retirementFieldLabelStyle}>
                  <span>{t("params.swrPct")}</span>
                  <input
                    type="number"
                    min="0.5"
                    max="20"
                    step="0.1"
                    className="ark-input"
                    value={draft.swrPct}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        swrPct: e.target.value,
                        validationError: null,
                      }))
                    }
                  />
                </label>

                {draft.targetMode === "passive_income" && (
                  <label style={retirementFieldLabelStyle}>
                    <span>{t("params.targetMonthlyPassive")}</span>
                    <input
                      type="number"
                      min="0"
                      className="ark-input"
                      value={draft.targetMonthlyPassiveIncomeTwd}
                      onChange={(e) =>
                        setDraft((d) => ({
                          ...d,
                          targetMonthlyPassiveIncomeTwd: e.target.value,
                        }))
                      }
                    />
                  </label>
                )}

                <label
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "8px",
                    minHeight: 40,
                    fontSize: "0.875rem",
                    color: ft.text,
                    cursor: "pointer",
                  }}
                >
                  <input
                    type="checkbox"
                    style={retirementCheckboxStyle}
                    checked={draft.deductPensionsFromTarget}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        deductPensionsFromTarget: e.target.checked,
                      }))
                    }
                  />
                  <span>{t("params.deductPensions")}</span>
                </label>
              </>
            ) : (
              <>
                <label style={retirementFieldLabelStyle}>
                  <span>{t("params.targetAssetAmount")}</span>
                  <input
                    type="number"
                    min="0"
                    className="ark-input"
                    value={draft.targetFinalAssetTwd}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        targetFinalAssetTwd: e.target.value,
                      }))
                    }
                  />
                </label>

                <div style={retirementFieldLabelStyle}>
                  <span>{t("params.checkpointLabel")}</span>
                  <AppSelect
                    aria-label={t("params.checkpointAria")}
                    value={draft.finalAssetCheckpoint}
                    options={[
                      {
                        value: "life_expectancy",
                        label: t("params.checkpointLife"),
                      },
                      {
                        value: "retirement_age",
                        label: t("params.checkpointRetire"),
                      },
                    ]}
                    onChange={(v) =>
                      setDraft((d) => ({
                        ...d,
                        finalAssetCheckpoint: v as RetirementAssetCheckpoint,
                      }))
                    }
                  />
                </div>
              </>
            )}
          </div>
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
              fontSize: "0.875rem",
              color: ft.text,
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
        {draft.validationError && (
          <div
            role="alert"
            style={{ fontSize: "0.8125rem", color: ft.dangerText }}
          >
            {draft.validationError}
          </div>
        )}
      </form>

      {/* Milestone events */}
      <section
        className="glass-panel"
        aria-label={t("params.eventsAria")}
        style={retirementSectionStyle}
      >
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "12px",
          }}
        >
          <div>
            <h3 style={retirementCardTitleStyle}>{t("params.eventsTitle")}</h3>
            <p style={retirementHintStyle}>{t("params.eventsHint")}</p>
          </div>
          {!eventFormState.open && (
            <button
              type="button"
              className="ft-btn"
              style={retirementPrimaryBtnStyle}
              onClick={() => setEventFormState({ open: true, editing: null })}
            >
              {t("params.addEvent")}
            </button>
          )}
        </div>

        {eventFormState.open && (
          <CashflowEventForm
            initial={eventFormState.editing}
            defaultStartAge={currentAge}
            onSubmit={(evt) => {
              onSaveEvent(evt);
              setEventFormState({ open: false, editing: null });
            }}
            onCancel={() => setEventFormState({ open: false, editing: null })}
          />
        )}

        {events.length === 0 ? (
          <div style={retirementHintStyle}>{t("params.noEvents")}</div>
        ) : (
          <div style={{ display: "grid", gap: "10px" }}>
            {events.map((ev) => (
              <div
                key={ev.id}
                className="glass-panel-light"
                style={{
                  padding: "12px 16px",
                  borderRadius: ft.radiusMd,
                  display: "flex",
                  flexWrap: "wrap",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "10px",
                }}
              >
                <div>
                  <div
                    style={{
                      fontWeight: 600,
                      fontSize: "0.9rem",
                      color: ft.text,
                    }}
                  >
                    {ev.name}
                  </div>
                  <div
                    style={{
                      fontSize: "0.8125rem",
                      color: ft.textMuted,
                      marginTop: "2px",
                    }}
                  >
                    {ev.frequency === "one_time"
                      ? t("params.oneTimeAge", { age: ev.start_age })
                      : t("params.rangeAge", {
                          start: ev.start_age,
                          end: ev.end_age ?? plan.life_expectancy_age,
                          freq: freqLabel(ev.frequency),
                        })}{" "}
                    ·{" "}
                    {ev.adjust_for_inflation
                      ? t("params.inflationAdjusted")
                      : t("params.fixedNominal")}
                  </div>
                </div>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                  }}
                >
                  <strong
                    style={{
                      ...tabularNumStyle,
                      fontSize: "0.95rem",
                      color:
                        ev.direction === "inflow" ? ft.success : ft.dangerText,
                      marginRight: "4px",
                    }}
                  >
                    {ev.direction === "inflow" ? "+" : "-"}NT${" "}
                    {Math.round(ev.amount_twd).toLocaleString("zh-TW")}
                  </strong>
                  <button
                    type="button"
                    className="ft-btn ft-btn--ghost"
                    style={retirementRowActionBtnStyle}
                    onClick={() =>
                      setEventFormState({ open: true, editing: ev })
                    }
                  >
                    {t("assetPool.edit")}
                  </button>
                  <button
                    type="button"
                    className="ft-btn ft-btn--ghost"
                    style={retirementDeleteBtnStyle}
                    onClick={() => onDeleteEvent(ev.id)}
                  >
                    {t("assetPool.delete")}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
