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
  return `NT$ ${Math.round(n).toLocaleString("zh-TW")}`;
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
  const li = plan.labor_insurance;
  const lp = plan.labor_pension;
  const np = plan.national_pension;

  return (
    <div style={{ display: "grid", gap: "18px" }}>
      {/* 1. Labor Insurance */}
      <section
        className="glass-panel"
        aria-label="勞保老年年金"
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
            <span>勞保老年年金（B 式：薪資 × 年資 × 1.55%）</span>
          </label>
          <strong
            style={{
              ...tabularNumStyle,
              fontSize: "0.95rem",
              color: ft.accentText,
            }}
          >
            預估月領：{fmtTwd(laborInsuranceResult.monthlyAmount)}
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
              label="已累積年資（年）"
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
              label="預計再投保年資（年）"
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
              label="平均月投保薪資（TWD）"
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
              label="預定起領年齡（60–70）"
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
              label="保守折數（100 = 無折減）"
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
              label="手動覆寫月領金額（空白用公式）"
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
        aria-label="勞退新制個人專戶"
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
            <span>勞退新制個人專戶</span>
          </label>
          <strong
            style={{
              ...tabularNumStyle,
              fontSize: "0.95rem",
              color: ft.accentText,
            }}
          >
            {lp.payoutMode === "lump_sum"
              ? `${lp.claimAge} 歲一次領併入池：${fmtTwd(laborPensionResult.lumpSumAmount)}`
              : `預估月領：${fmtTwd(laborPensionResult.monthlyAmount)}`}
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
              label="專戶目前餘額（TWD）"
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
              label="月提繳工資（TWD）"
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
              label="雇主提撥（%）"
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
              label="個人自提（0–6%）"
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
              label="專戶年化報酬率（%）"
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
              label="預計再提繳年數"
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
              label="請領年齡（≥60）"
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
              <span>請領方式</span>
              <AppSelect
                aria-label="勞退請領方式"
                value={lp.payoutMode}
                options={[
                  { value: "monthly", label: "月領（年金現金流）" },
                  { value: "lump_sum", label: "一次領（併入資產池）" },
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
                label="月領攤提年數（平均餘命）"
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
              label="手動覆寫金額（空白依專戶推算）"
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
        aria-label="國民年金老年年金"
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
            <span>國民年金老年年金（國保）</span>
          </label>
          <strong
            style={{
              ...tabularNumStyle,
              fontSize: "0.95rem",
              color: ft.accentText,
            }}
          >
            預估月領：{fmtTwd(nationalPensionResult.monthlyAmount)}
            {nationalPensionResult.effectiveFormula
              ? `（採 ${nationalPensionResult.effectiveFormula} 式）`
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
              已同時啟用「勞保老年年金」，依法領取勞保年金者國保僅能採 B
              式（月投保金額 × 年資 × 1.3%），已自動切換並鎖定為 B 式。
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
            併計年資提示：勞保單獨年資未滿 15 年，但「勞保＋國保」合計達{" "}
            {nationalPensionResult.combinedYears} 年（≥15
            年），依法可併計達成勞保老年年金月領門檻。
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
              label="已累積國保年資（年）"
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
              label="未來預計加保年資（年）"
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
              label="國保月投保金額（2026 基準 21,103）"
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
              label="A 式基本保證加計（2026 基準 4,049）"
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
              <span>計算公式</span>
              <AppSelect
                aria-label="國民年金計算公式"
                value={
                  nationalPensionResult.formulaLockedToBByLaborInsurance
                    ? "B"
                    : np.formulaMode
                }
                disabled={
                  nationalPensionResult.formulaLockedToBByLaborInsurance
                }
                options={[
                  { value: "auto", label: "自動擇優（A / B 較高者）" },
                  { value: "A", label: "A 式（×0.65% + 加計）" },
                  { value: "B", label: "B 式（×1.3%）" },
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
              label="起領年齡（≥65）"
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
              label="手動覆寫月領金額（空白依公式）"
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
