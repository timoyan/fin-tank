import { useTranslation } from "react-i18next";
import { formatNumber } from "@/shared/i18n";
import type { RetirementPlan } from "@/shared/model/finance/types";
import AppSelect from "@/shared/ui/AppSelect";
import { ft } from "@/shared/ui/tokens";
import type {
  LaborInsuranceResult,
  LaborPensionResult,
  NationalPensionResult,
} from "../lib/pensions";
import { InlineNumericInput } from "./InlineNumericInput";
import {
  retirementCheckboxStyle,
  retirementFieldLabelStyle,
  retirementSectionStyle,
  tabularNumStyle,
} from "./retirementUiStyles";

export interface TaiwanPensionsSectionProps {
  plan: RetirementPlan;
  laborInsuranceResult: LaborInsuranceResult;
  laborPensionResult: LaborPensionResult;
  nationalPensionResult: NationalPensionResult;
  onUpdatePlan: (patch: Partial<Omit<RetirementPlan, "updated_at">>) => void;
}

function fmtTwd(n: number): string {
  return `NT$ ${formatNumber(Math.round(n))}`;
}

/**
 * Structured calculator cards for Taiwan's 3 retirement pillars:
 * Labor Insurance Old-Age Pension, Labor Pension New System Individual Account,
 * and National Pension (default 2026 baseline 21,103 / 4,049, Formula B lock,
 * and 15-year combined eligibility hint).
 */
export function TaiwanPensionsSection({
  plan,
  laborInsuranceResult,
  laborPensionResult,
  nationalPensionResult,
  onUpdatePlan,
}: TaiwanPensionsSectionProps) {
  const { t } = useTranslation("retirement");
  const li = plan.labor_insurance;
  const lp = plan.labor_pension;
  const np = plan.national_pension;

  return (
    <div style={{ display: "grid", gap: "18px" }}>
      {/* 1. Labor Insurance */}
      <section
        className="glass-panel"
        aria-label={t("pensions.liAria")}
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
          <label
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              fontSize: "0.95rem",
              fontWeight: 700,
              color: ft.text,
              cursor: "pointer",
            }}
          >
            <input
              type="checkbox"
              style={retirementCheckboxStyle}
              checked={li.enabled}
              onChange={(e) =>
                onUpdatePlan({
                  labor_insurance: { ...li, enabled: e.target.checked },
                })
              }
            />
            <span>{t("pensions.liTitle")}</span>
          </label>
          <strong
            style={{
              ...tabularNumStyle,
              fontSize: "0.95rem",
              color: ft.accentText,
            }}
          >
            {t("pensions.estMonthly", {
              amount: fmtTwd(laborInsuranceResult.monthlyAmount),
            })}
          </strong>
        </div>

        {li.enabled && (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(185px, 1fr))",
              gap: ft.space3,
            }}
          >
            <InlineNumericInput
              label={t("pensions.accumulatedYears")}
              value={li.accumulatedYears}
              min={0}
              step="0.5"
              onCommit={(v) => {
                if (v !== null) {
                  onUpdatePlan({
                    labor_insurance: { ...li, accumulatedYears: v },
                  });
                }
              }}
            />
            <InlineNumericInput
              label={t("pensions.futureYears")}
              value={li.futureContributeYears}
              min={0}
              step="0.5"
              onCommit={(v) => {
                if (v !== null) {
                  onUpdatePlan({
                    labor_insurance: { ...li, futureContributeYears: v },
                  });
                }
              }}
            />
            <InlineNumericInput
              label={t("pensions.avgMonthlySalary")}
              value={li.avgMonthlySalary}
              min={0}
              step="100"
              onCommit={(v) => {
                if (v !== null) {
                  onUpdatePlan({
                    labor_insurance: { ...li, avgMonthlySalary: v },
                  });
                }
              }}
            />
            <InlineNumericInput
              label={t("pensions.liClaimAge")}
              value={li.claimAge}
              min={60}
              max={70}
              round
              onCommit={(v) => {
                if (v !== null) {
                  onUpdatePlan({ labor_insurance: { ...li, claimAge: v } });
                }
              }}
            />
            <InlineNumericInput
              label={t("pensions.haircutPct")}
              value={li.haircutPct}
              min={0}
              max={100}
              onCommit={(v) => {
                if (v !== null) {
                  onUpdatePlan({ labor_insurance: { ...li, haircutPct: v } });
                }
              }}
            />
            <InlineNumericInput
              label={t("pensions.manualMonthlyOverride")}
              value={li.manualMonthlyOverride}
              min={0}
              nullable
              placeholder={String(laborInsuranceResult.formulaMonthly)}
              onCommit={(v) =>
                onUpdatePlan({
                  labor_insurance: { ...li, manualMonthlyOverride: v },
                })
              }
            />
          </div>
        )}
      </section>

      {/* 2. Labor Pension New System */}
      <section
        className="glass-panel"
        aria-label={t("pensions.lpAria")}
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
          <label
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              fontSize: "0.95rem",
              fontWeight: 700,
              color: ft.text,
              cursor: "pointer",
            }}
          >
            <input
              type="checkbox"
              style={retirementCheckboxStyle}
              checked={lp.enabled}
              onChange={(e) =>
                onUpdatePlan({
                  labor_pension: { ...lp, enabled: e.target.checked },
                })
              }
            />
            <span>{t("pensions.lpTitle")}</span>
          </label>
          <strong
            style={{
              ...tabularNumStyle,
              fontSize: "0.95rem",
              color: ft.accentText,
            }}
          >
            {lp.payoutMode === "lump_sum"
              ? t("pensions.lpLumpSum", {
                  age: lp.claimAge,
                  amount: fmtTwd(laborPensionResult.lumpSumAmount),
                })
              : t("pensions.estMonthly", {
                  amount: fmtTwd(laborPensionResult.monthlyAmount),
                })}
          </strong>
        </div>

        {lp.enabled && (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(185px, 1fr))",
              gap: ft.space3,
            }}
          >
            <InlineNumericInput
              label={t("pensions.lpBalance")}
              value={lp.currentBalance}
              min={0}
              onCommit={(v) => {
                if (v !== null) {
                  onUpdatePlan({
                    labor_pension: { ...lp, currentBalance: v },
                  });
                }
              }}
            />
            <InlineNumericInput
              label={t("pensions.lpMonthlySalary")}
              value={lp.monthlySalary}
              min={0}
              step="100"
              onCommit={(v) => {
                if (v !== null) {
                  onUpdatePlan({
                    labor_pension: { ...lp, monthlySalary: v },
                  });
                }
              }}
            />
            <InlineNumericInput
              label={t("pensions.employerRate")}
              value={lp.employerRatePct}
              min={0}
              max={100}
              step="0.5"
              onCommit={(v) => {
                if (v !== null) {
                  onUpdatePlan({
                    labor_pension: { ...lp, employerRatePct: v },
                  });
                }
              }}
            />
            <InlineNumericInput
              label={t("pensions.voluntaryRate")}
              value={lp.voluntaryRatePct}
              min={0}
              max={6}
              step="1"
              onCommit={(v) => {
                if (v !== null) {
                  onUpdatePlan({
                    labor_pension: { ...lp, voluntaryRatePct: v },
                  });
                }
              }}
            />
            <InlineNumericInput
              label={t("pensions.lpReturn")}
              value={lp.expectedReturnPct}
              step="0.1"
              onCommit={(v) => {
                if (v !== null) {
                  onUpdatePlan({
                    labor_pension: { ...lp, expectedReturnPct: v },
                  });
                }
              }}
            />
            <InlineNumericInput
              label={t("pensions.lpFutureYears")}
              value={lp.futureContributeYears}
              min={0}
              onCommit={(v) => {
                if (v !== null) {
                  onUpdatePlan({
                    labor_pension: { ...lp, futureContributeYears: v },
                  });
                }
              }}
            />
            <InlineNumericInput
              label={t("pensions.lpClaimAge")}
              value={lp.claimAge}
              min={60}
              max={80}
              round
              onCommit={(v) => {
                if (v !== null) {
                  onUpdatePlan({ labor_pension: { ...lp, claimAge: v } });
                }
              }}
            />
            <div style={retirementFieldLabelStyle}>
              <span>{t("pensions.payoutModeLabel")}</span>
              <AppSelect
                aria-label={t("pensions.payoutModeAria")}
                value={lp.payoutMode}
                options={[
                  { value: "monthly", label: t("pensions.payoutMonthly") },
                  { value: "lump_sum", label: t("pensions.payoutLumpSum") },
                ]}
                onChange={(v) =>
                  onUpdatePlan({
                    labor_pension: {
                      ...lp,
                      payoutMode: v === "lump_sum" ? "lump_sum" : "monthly",
                    },
                  })
                }
              />
            </div>
            {lp.payoutMode === "monthly" && (
              <InlineNumericInput
                label={t("pensions.annuityYears")}
                value={lp.annuityYears}
                min={1}
                max={40}
                onCommit={(v) => {
                  if (v !== null) {
                    onUpdatePlan({
                      labor_pension: { ...lp, annuityYears: v },
                    });
                  }
                }}
              />
            )}
            <InlineNumericInput
              label={t("pensions.manualOverrideLp")}
              value={lp.manualMonthlyOverride}
              min={0}
              nullable
              onCommit={(v) =>
                onUpdatePlan({
                  labor_pension: { ...lp, manualMonthlyOverride: v },
                })
              }
            />
          </div>
        )}
      </section>

      {/* 3. National Pension */}
      <section
        className="glass-panel"
        aria-label={t("pensions.npAria")}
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
          <label
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              fontSize: "0.95rem",
              fontWeight: 700,
              color: ft.text,
              cursor: "pointer",
            }}
          >
            <input
              type="checkbox"
              style={retirementCheckboxStyle}
              checked={np.enabled}
              onChange={(e) =>
                onUpdatePlan({
                  national_pension: { ...np, enabled: e.target.checked },
                })
              }
            />
            <span>{t("pensions.npTitle")}</span>
          </label>
          <strong
            style={{
              ...tabularNumStyle,
              fontSize: "0.95rem",
              color: ft.accentText,
            }}
          >
            {t("pensions.estMonthly", {
              amount: fmtTwd(nationalPensionResult.monthlyAmount),
            })}
            {nationalPensionResult.effectiveFormula
              ? t("pensions.npFormulaSuffix", {
                  formula: nationalPensionResult.effectiveFormula,
                })
              : ""}
          </strong>
        </div>

        {np.enabled &&
          nationalPensionResult.formulaLockedToBByLaborInsurance && (
            <div
              role="status"
              style={{
                padding: "10px 14px",
                borderRadius: ft.radiusMd,
                background: ft.accentSoft,
                border: `1px solid ${ft.accentBorder}`,
                color: ft.accentText,
                fontSize: "0.8125rem",
                lineHeight: 1.5,
              }}
            >
              {t("pensions.npLockedB")}
            </div>
          )}

        {np.enabled && nationalPensionResult.combined15YearEligibleHint && (
          <div
            role="status"
            style={{
              padding: "10px 14px",
              borderRadius: ft.radiusMd,
              background: ft.accentSoft,
              border: `1px solid ${ft.accentBorder}`,
              color: ft.success,
              fontSize: "0.8125rem",
              lineHeight: 1.5,
            }}
          >
            {t("pensions.npCombined15", {
              years: nationalPensionResult.combinedYears,
            })}
          </div>
        )}

        {np.enabled && (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(185px, 1fr))",
              gap: ft.space3,
            }}
          >
            <InlineNumericInput
              label={t("pensions.npAccumulatedYears")}
              value={np.accumulatedYears}
              min={0}
              step="0.5"
              onCommit={(v) => {
                if (v !== null) {
                  onUpdatePlan({
                    national_pension: { ...np, accumulatedYears: v },
                  });
                }
              }}
            />
            <InlineNumericInput
              label={t("pensions.npFutureYears")}
              value={np.futureContributeYears}
              min={0}
              step="0.5"
              onCommit={(v) => {
                if (v !== null) {
                  onUpdatePlan({
                    national_pension: { ...np, futureContributeYears: v },
                  });
                }
              }}
            />
            <InlineNumericInput
              label={t("pensions.npBase")}
              value={np.monthlyInsuredBase}
              min={0}
              onCommit={(v) => {
                if (v !== null) {
                  onUpdatePlan({
                    national_pension: { ...np, monthlyInsuredBase: v },
                  });
                }
              }}
            />
            <InlineNumericInput
              label={t("pensions.npSupplement")}
              value={np.formulaASupplement}
              min={0}
              onCommit={(v) => {
                if (v !== null) {
                  onUpdatePlan({
                    national_pension: { ...np, formulaASupplement: v },
                  });
                }
              }}
            />
            <div style={retirementFieldLabelStyle}>
              <span>{t("pensions.formulaModeLabel")}</span>
              <AppSelect
                aria-label={t("pensions.formulaModeAria")}
                value={
                  nationalPensionResult.formulaLockedToBByLaborInsurance
                    ? "B"
                    : np.formulaMode
                }
                disabled={
                  nationalPensionResult.formulaLockedToBByLaborInsurance
                }
                options={[
                  { value: "auto", label: t("pensions.formulaAuto") },
                  { value: "A", label: t("pensions.formulaA") },
                  { value: "B", label: t("pensions.formulaB") },
                ]}
                onChange={(v) =>
                  onUpdatePlan({
                    national_pension: {
                      ...np,
                      formulaMode: v === "A" || v === "B" ? v : "auto",
                    },
                  })
                }
              />
            </div>
            <InlineNumericInput
              label={t("pensions.npClaimAge")}
              value={np.claimAge}
              min={65}
              max={80}
              round
              onCommit={(v) => {
                if (v !== null) {
                  onUpdatePlan({ national_pension: { ...np, claimAge: v } });
                }
              }}
            />
            <InlineNumericInput
              label={t("pensions.manualMonthlyOverride")}
              value={np.manualMonthlyOverride}
              min={0}
              nullable
              onCommit={(v) =>
                onUpdatePlan({
                  national_pension: { ...np, manualMonthlyOverride: v },
                })
              }
            />
          </div>
        )}
      </section>
    </div>
  );
}
