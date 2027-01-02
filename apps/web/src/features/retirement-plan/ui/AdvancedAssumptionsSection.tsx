import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type {
  RetirementAssetCheckpoint,
  RetirementPlan,
  RetirementTargetMode,
} from "@/shared/model/finance/types";
import AppSelect from "@/shared/ui/AppSelect";
import { ft } from "@/shared/ui/tokens";
import {
  retirementCheckboxStyle,
  retirementFieldLabelStyle,
  retirementHintStyle,
  retirementPrimaryBtnStyle,
  retirementSubCardStyle,
} from "./retirementUiStyles";

export interface AdvancedAssumptionsSectionProps {
  plan: RetirementPlan;
  currentAge: number;
  onUpdatePlan: (patch: Partial<Omit<RetirementPlan, "updated_at">>) => void;
}

const TARGET_MODE_IDS: RetirementTargetMode[] = [
  "living_expense",
  "passive_income",
  "final_asset",
];

const SWR_PRESETS = [3, 3.5, 4, 5];

function parseFiniteField(raw: string): number | null {
  if (raw.trim() === "") return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

/**
 * Collapsible advanced strategy & economic assumptions form extracted from
 * ParamsAndEventsSection and RetirementKpiStrip. Target mode buttons and SWR
 * presets apply immediately; numeric assumption drafts apply on submit with
 * full validation.
 */
export function AdvancedAssumptionsSection({
  plan,
  currentAge,
  onUpdatePlan,
}: AdvancedAssumptionsSectionProps) {
  const { t } = useTranslation("retirement");

  const [draft, setDraft] = useState({
    lifeExpectancyAge: String(plan.life_expectancy_age),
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

  const prevPlanRef = useRef({
    life_expectancy_age: plan.life_expectancy_age,
    inflation_rate_pct: plan.inflation_rate_pct,
    cash_return_pct: plan.cash_return_pct,
    invest_pre_return_pct: plan.invest_pre_return_pct,
    invest_post_return_pct: plan.invest_post_return_pct,
    target_mode: plan.target_mode,
    swr_pct: plan.swr_pct,
    deduct_pensions_from_target: plan.deduct_pensions_from_target,
    target_monthly_passive_income_twd: plan.target_monthly_passive_income_twd,
    target_final_asset_twd: plan.target_final_asset_twd,
    final_asset_checkpoint: plan.final_asset_checkpoint,
  });

  useEffect(() => {
    const prev = prevPlanRef.current;
    const patch: Partial<typeof draft> = {};
    if (plan.life_expectancy_age !== prev.life_expectancy_age) {
      patch.lifeExpectancyAge = String(plan.life_expectancy_age);
    }
    if (plan.inflation_rate_pct !== prev.inflation_rate_pct) {
      patch.inflationRatePct = String(plan.inflation_rate_pct);
    }
    if (plan.cash_return_pct !== prev.cash_return_pct) {
      patch.cashReturnPct = String(plan.cash_return_pct);
    }
    if (plan.invest_pre_return_pct !== prev.invest_pre_return_pct) {
      patch.investPreReturnPct = String(plan.invest_pre_return_pct);
    }
    if (plan.invest_post_return_pct !== prev.invest_post_return_pct) {
      patch.investPostReturnPct = String(plan.invest_post_return_pct);
    }
    if (plan.target_mode !== prev.target_mode) {
      patch.targetMode = plan.target_mode;
    }
    if (plan.swr_pct !== prev.swr_pct) {
      patch.swrPct = String(plan.swr_pct);
    }
    if (plan.deduct_pensions_from_target !== prev.deduct_pensions_from_target) {
      patch.deductPensionsFromTarget = plan.deduct_pensions_from_target;
    }
    if (
      plan.target_monthly_passive_income_twd !==
      prev.target_monthly_passive_income_twd
    ) {
      patch.targetMonthlyPassiveIncomeTwd = String(
        plan.target_monthly_passive_income_twd,
      );
    }
    if (plan.target_final_asset_twd !== prev.target_final_asset_twd) {
      patch.targetFinalAssetTwd = String(plan.target_final_asset_twd);
    }
    if (plan.final_asset_checkpoint !== prev.final_asset_checkpoint) {
      patch.finalAssetCheckpoint = plan.final_asset_checkpoint;
    }
    prevPlanRef.current = {
      life_expectancy_age: plan.life_expectancy_age,
      inflation_rate_pct: plan.inflation_rate_pct,
      cash_return_pct: plan.cash_return_pct,
      invest_pre_return_pct: plan.invest_pre_return_pct,
      invest_post_return_pct: plan.invest_post_return_pct,
      target_mode: plan.target_mode,
      swr_pct: plan.swr_pct,
      deduct_pensions_from_target: plan.deduct_pensions_from_target,
      target_monthly_passive_income_twd: plan.target_monthly_passive_income_twd,
      target_final_asset_twd: plan.target_final_asset_twd,
      final_asset_checkpoint: plan.final_asset_checkpoint,
    };
    if (Object.keys(patch).length > 0) {
      setDraft((d) => ({ ...d, ...patch }));
    }
  }, [plan]);

  const handleApply = (e: React.FormEvent) => {
    e.preventDefault();
    const lifeExpectancyAge = Math.round(Number(draft.lifeExpectancyAge));
    const swrPct = parseFiniteField(draft.swrPct);
    const inflationRatePct = parseFiniteField(draft.inflationRatePct);
    const cashReturnPct = parseFiniteField(draft.cashReturnPct);
    const investPreReturnPct = parseFiniteField(draft.investPreReturnPct);
    const investPostReturnPct = parseFiniteField(draft.investPostReturnPct);
    const targetMonthlyPassiveIncomeTwd = parseFiniteField(
      draft.targetMonthlyPassiveIncomeTwd,
    );
    const targetFinalAssetTwd = parseFiniteField(draft.targetFinalAssetTwd);

    if (
      !Number.isFinite(lifeExpectancyAge) ||
      lifeExpectancyAge <= currentAge ||
      lifeExpectancyAge <= plan.target_retirement_age
    ) {
      setDraft((d) => ({
        ...d,
        validationError: t("params.errLifeExpectancy", { age: currentAge }),
      }));
      return;
    }
    if (swrPct === null || swrPct < 0.5 || swrPct > 20) {
      setDraft((d) => ({ ...d, validationError: t("params.errSwr") }));
      return;
    }
    if (
      inflationRatePct === null ||
      cashReturnPct === null ||
      investPreReturnPct === null ||
      investPostReturnPct === null ||
      targetMonthlyPassiveIncomeTwd === null ||
      targetMonthlyPassiveIncomeTwd < 0 ||
      targetFinalAssetTwd === null ||
      targetFinalAssetTwd < 0
    ) {
      setDraft((d) => ({ ...d, validationError: t("params.errNumbers") }));
      return;
    }

    onUpdatePlan({
      life_expectancy_age: lifeExpectancyAge,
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

  return (
    <form
      noValidate
      onSubmit={handleApply}
      aria-label={t("params.formAria")}
      style={{ display: "grid", gap: "16px" }}
    >
      {/* Target Strategy */}
      <div
        className="glass-panel-light"
        style={{
          ...retirementSubCardStyle,
          gap: "12px",
        }}
      >
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "10px 14px",
          }}
        >
          <div>
            <div
              style={{
                fontWeight: 700,
                fontSize: "0.875rem",
                color: ft.text,
              }}
            >
              {t("params.targetSettingsTitle")}
            </div>
            <p style={retirementHintStyle}>{t("glossary.targetMode")}</p>
          </div>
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
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "10px 14px",
          }}
        >
          <fieldset
            aria-label={t("kpi.targetModeAria")}
            style={{
              margin: 0,
              display: "inline-flex",
              flexWrap: "wrap",
              gap: "4px",
              padding: "3px",
              borderRadius: ft.radiusMd,
              background: ft.surfaceRaised,
              border: `1px solid ${ft.border}`,
            }}
          >
            {TARGET_MODE_IDS.map((id) => {
              const active = draft.targetMode === id;
              const label =
                id === "living_expense"
                  ? t("kpi.modeLivingExpense")
                  : id === "passive_income"
                    ? t("kpi.modePassiveIncome")
                    : t("kpi.modeFinalAsset");
              return (
                <button
                  key={id}
                  type="button"
                  className="ft-btn"
                  aria-pressed={active}
                  onClick={() => {
                    setDraft((d) => ({
                      ...d,
                      targetMode: id,
                      validationError: null,
                    }));
                    onUpdatePlan({ target_mode: id });
                  }}
                  style={{
                    height: 34,
                    minHeight: 34,
                    paddingInline: "12px",
                    fontSize: "0.8125rem",
                    borderRadius: ft.radiusSm,
                    background: active ? ft.accent : "transparent",
                    color: active ? "var(--ft-on-rail)" : ft.textMuted,
                  }}
                >
                  {label}
                </button>
              );
            })}
          </fieldset>

          {draft.targetMode !== "final_asset" && (
            <div
              style={{
                display: "inline-flex",
                flexWrap: "wrap",
                alignItems: "center",
                gap: "6px",
              }}
            >
              <span
                style={{
                  fontSize: "0.8rem",
                  fontWeight: 600,
                  color: ft.textMuted,
                }}
              >
                {t("kpi.swrLabel")}
              </span>
              {SWR_PRESETS.map((rate) => {
                const active = Math.abs(Number(draft.swrPct) - rate) < 0.001;
                return (
                  <button
                    key={rate}
                    type="button"
                    className="ft-btn ft-btn--ghost"
                    aria-pressed={active}
                    onClick={() => {
                      setDraft((d) => ({
                        ...d,
                        swrPct: String(rate),
                        validationError: null,
                      }));
                      onUpdatePlan({ swr_pct: rate });
                    }}
                    style={{
                      height: 30,
                      minHeight: 30,
                      paddingInline: "10px",
                      fontSize: "0.8rem",
                      background: active ? ft.accent : "transparent",
                      borderColor: active ? ft.accent : ft.border,
                      color: active ? "var(--ft-on-rail)" : ft.textSecondary,
                    }}
                  >
                    {rate}%
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <p style={retirementHintStyle}>{t("glossary.swr")}</p>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
            gap: "12px",
            alignItems: "end",
          }}
        >
          {draft.targetMode !== "final_asset" ? (
            <>
              <div style={retirementFieldLabelStyle}>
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
                <span style={{ fontSize: "0.75rem", color: ft.textMuted }}>
                  {t("advanced.recommendedHint", { value: "4%" })}
                </span>
              </div>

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

      {/* Horizon & Return Assumptions */}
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
          {t("advanced.assumptionsTitle")}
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
            <span style={{ fontSize: "0.75rem", color: ft.textMuted }}>
              {t("advanced.recommendedHint", { value: "90" })}
            </span>
          </div>
          <div style={retirementFieldLabelStyle}>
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
            <span style={{ fontSize: "0.75rem", color: ft.textMuted }}>
              {t("advanced.recommendedHint", { value: "2%" })}
            </span>
          </div>
          <div style={retirementFieldLabelStyle}>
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
            <span style={{ fontSize: "0.75rem", color: ft.textMuted }}>
              {t("advanced.recommendedHint", { value: "1.5%" })}
            </span>
          </div>
          <div style={retirementFieldLabelStyle}>
            <label style={retirementFieldLabelStyle}>
              <span>{t("params.investPreReturn")}</span>
              <input
                type="number"
                step="0.1"
                className="ark-input"
                value={draft.investPreReturnPct}
                onChange={(e) =>
                  setDraft((d) => ({
                    ...d,
                    investPreReturnPct: e.target.value,
                  }))
                }
              />
            </label>
            <span style={{ fontSize: "0.75rem", color: ft.textMuted }}>
              {t("advanced.recommendedHint", { value: "6.5%" })}
            </span>
          </div>
          <div style={retirementFieldLabelStyle}>
            <label style={retirementFieldLabelStyle}>
              <span>{t("params.investPostReturn")}</span>
              <input
                type="number"
                step="0.1"
                className="ark-input"
                value={draft.investPostReturnPct}
                onChange={(e) =>
                  setDraft((d) => ({
                    ...d,
                    investPostReturnPct: e.target.value,
                  }))
                }
              />
            </label>
            <span style={{ fontSize: "0.75rem", color: ft.textMuted }}>
              {t("advanced.recommendedHint", { value: "4.5%" })}
            </span>
          </div>
        </div>
      </div>

      {draft.validationError && (
        <div
          role="alert"
          style={{ fontSize: "0.8125rem", color: ft.dangerText }}
        >
          {draft.validationError}
        </div>
      )}
    </form>
  );
}
