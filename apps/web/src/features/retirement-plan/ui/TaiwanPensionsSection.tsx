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
import { PensionPillarCard } from "./PensionPillarCard";
import {
  retirementFieldLabelStyle,
  retirementHintStyle,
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
    <div style={{ display: "grid", gap: "14px" }}>
      <p style={retirementHintStyle}>{t("glossary.taiwanPensions")}</p>

      {/* 1. Labor Insurance */}
      <PensionPillarCard
        ariaLabel={t("pensions.liAria")}
        title={t("pensions.liTitle")}
        checked={li.enabled}
        onToggle={(enabled) =>
          onUpdatePlan({ labor_insurance: { ...li, enabled } })
        }
        summaryText={t("pensions.estMonthly", {
          amount: fmtTwd(laborInsuranceResult.monthlyAmount),
        })}
        helperHint={t("pensions.liHint")}
      >
        <InlineNumericInput
          label={t("pensions.accumulatedYears")}
          value={li.accumulatedYears}
          min={0}
          step="0.5"
          onCommit={(v) => {
            if (v !== null) {
              onUpdatePlan({ labor_insurance: { ...li, accumulatedYears: v } });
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
              onUpdatePlan({ labor_insurance: { ...li, avgMonthlySalary: v } });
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
      </PensionPillarCard>

      {/* 2. Labor Pension New System */}
      <PensionPillarCard
        ariaLabel={t("pensions.lpAria")}
        title={t("pensions.lpTitle")}
        checked={lp.enabled}
        onToggle={(enabled) =>
          onUpdatePlan({ labor_pension: { ...lp, enabled } })
        }
        summaryText={
          lp.payoutMode === "lump_sum"
            ? t("pensions.lpLumpSum", {
                age: lp.claimAge,
                amount: fmtTwd(laborPensionResult.lumpSumAmount),
              })
            : t("pensions.estMonthly", {
                amount: fmtTwd(laborPensionResult.monthlyAmount),
              })
        }
        helperHint={t("pensions.lpHint")}
      >
        <InlineNumericInput
          label={t("pensions.lpBalance")}
          value={lp.currentBalance}
          min={0}
          onCommit={(v) => {
            if (v !== null) {
              onUpdatePlan({ labor_pension: { ...lp, currentBalance: v } });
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
              onUpdatePlan({ labor_pension: { ...lp, monthlySalary: v } });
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
              onUpdatePlan({ labor_pension: { ...lp, employerRatePct: v } });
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
              onUpdatePlan({ labor_pension: { ...lp, voluntaryRatePct: v } });
            }
          }}
        />
        <InlineNumericInput
          label={t("pensions.lpReturn")}
          value={lp.expectedReturnPct}
          step="0.1"
          onCommit={(v) => {
            if (v !== null) {
              onUpdatePlan({ labor_pension: { ...lp, expectedReturnPct: v } });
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
                onUpdatePlan({ labor_pension: { ...lp, annuityYears: v } });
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
      </PensionPillarCard>

      {/* 3. National Pension */}
      <PensionPillarCard
        ariaLabel={t("pensions.npAria")}
        title={t("pensions.npTitle")}
        checked={np.enabled}
        onToggle={(enabled) =>
          onUpdatePlan({ national_pension: { ...np, enabled } })
        }
        summaryText={`${t("pensions.estMonthly", {
          amount: fmtTwd(nationalPensionResult.monthlyAmount),
        })}${
          nationalPensionResult.effectiveFormula
            ? t("pensions.npFormulaSuffix", {
                formula: nationalPensionResult.effectiveFormula,
              })
            : ""
        }`}
        helperHint={t("pensions.npHint")}
        banners={
          <>
            {nationalPensionResult.formulaLockedToBByLaborInsurance && (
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
            {nationalPensionResult.combined15YearEligibleHint && (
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
          </>
        }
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
            disabled={nationalPensionResult.formulaLockedToBByLaborInsurance}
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
      </PensionPillarCard>
    </div>
  );
}
