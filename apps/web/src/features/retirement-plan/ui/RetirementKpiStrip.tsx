import type {
  RetirementAssetCheckpoint,
  RetirementDisplayMode,
  RetirementPlan,
  RetirementTargetMode,
} from "@/shared/model/finance/types";
import AppSelect from "@/shared/ui/AppSelect";
import { ft } from "@/shared/ui/tokens";
import type { RetirementProjectionResult } from "../lib/projectionEngine";
import { InlineNumericInput } from "./InlineNumericInput";
import {
  retirementCardTitleStyle,
  retirementCheckboxStyle,
  retirementFieldLabelStyle,
  retirementHintStyle,
  retirementSectionStyle,
  retirementSubCardStyle,
  tabularNumStyle,
} from "./retirementUiStyles";

export interface RetirementKpiStripProps {
  projection: RetirementProjectionResult;
  displayMode: RetirementDisplayMode;
  onChangeDisplayMode: (mode: RetirementDisplayMode) => void;
  plan?: RetirementPlan;
  onUpdatePlan?: (patch: Partial<Omit<RetirementPlan, "updated_at">>) => void;
}

const TARGET_MODE_OPTIONS: Array<{
  id: RetirementTargetMode;
  label: string;
}> = [
  { id: "living_expense", label: "依生活費推算" },
  { id: "passive_income", label: "每月被動收入" },
  { id: "final_asset", label: "最終資產目標" },
];

const SWR_PRESETS = [3, 3.5, 4, 5];

function formatTwd(amount: number): string {
  return `NT$ ${Math.round(amount).toLocaleString("zh-TW")}`;
}

/**
 * Top KPI strip displaying current retirement pool, switchable calculation
 * strategy bar (living-expense SWR, monthly passive income, final asset target),
 * target progress bar, achievement age, depletion status, and pension coverage %.
 */
export function RetirementKpiStrip({
  projection,
  displayMode,
  onChangeDisplayMode,
  plan,
  onUpdatePlan,
}: RetirementKpiStripProps) {
  const progressClamped = Math.min(
    100,
    Math.max(0, projection.fireProgressPct),
  );
  const swrMultiple = (100 / projection.swrPct).toFixed(1).replace(/\.0$/, "");
  const targetMode = projection.targetMode;

  let targetCardTitle = "FIRE 目標金額與達成率";
  if (targetMode === "passive_income") {
    targetCardTitle = "被動收入目標本金與達成率";
  } else if (targetMode === "final_asset") {
    targetCardTitle = "最終資產目標與達成率";
  }

  let targetCardHint = `目標：${formatTwd(projection.fireTargetTwd)}（SWR ${projection.swrPct}% ＝ ${swrMultiple} 倍${projection.deductPensionsFromTarget ? "，已扣年金" : ""}）`;
  if (targetMode === "living_expense" && projection.pensionFullyCoversTarget) {
    targetCardHint = `政府與職業年金月領 ${formatTwd(projection.totalMonthlyPensionTwd)} 已全額覆蓋月生活費，無額外投資本金缺口`;
  } else if (targetMode === "passive_income") {
    if (projection.pensionFullyCoversTarget) {
      targetCardHint = `目標月領 ${formatTwd(projection.targetMonthlyBasisTwd)} 已由政府年金全額覆蓋；目前資產池約可再月領 ${formatTwd(projection.currentPortfolioMonthlyPassiveTwd)}`;
    } else {
      targetCardHint = `目標月領 ${formatTwd(projection.targetMonthlyBasisTwd)} 需本金 ${formatTwd(projection.fireTargetTwd)}（目前資產約月領 ${formatTwd(projection.currentPortfolioMonthlyPassiveTwd)}${projection.deductPensionsFromTarget ? `，含年金合計 ${formatTwd(projection.combinedMonthlyPassiveWithPensionTwd)}` : ""}）`;
    }
  } else if (targetMode === "final_asset") {
    const checkpointLabel =
      projection.finalAssetCheckpoint === "retirement_age"
        ? "退休當下"
        : "壽命終點";
    const projected = projection.checkpointProjectedTwd ?? 0;
    const surplus = projection.checkpointSurplusTwd ?? 0;
    const deltaText =
      surplus >= 0
        ? `高於目標 +${formatTwd(surplus)}`
        : `距離目標尚差 ${formatTwd(Math.abs(surplus))}`;
    targetCardHint = `${checkpointLabel}目標 ${formatTwd(projection.fireTargetTwd)}｜推估 ${formatTwd(projected)}（${deltaText}）`;
  }

  return (
    <section
      className="glass-panel"
      aria-label="退休進度總覽"
      style={retirementSectionStyle}
    >
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "12px 16px",
        }}
      >
        <div style={{ minWidth: 0 }}>
          <h2 style={retirementCardTitleStyle}>退休計畫總覽</h2>
          <p style={retirementHintStyle}>
            目前 {projection.currentAge} 歲（{projection.currentYear}{" "}
            年）｜系統自動整合圈選資產、外部保單、貸款還清與政府年金
          </p>
        </div>

        <fieldset
          aria-label="幣值檢視模式"
          style={{
            margin: 0,
            display: "inline-flex",
            gap: "4px",
            padding: "3px",
            borderRadius: ft.radiusMd,
            background: ft.surfaceRaised,
            border: `1px solid ${ft.border}`,
          }}
        >
          <button
            type="button"
            className="ft-btn"
            aria-pressed={displayMode === "real"}
            onClick={() => onChangeDisplayMode("real")}
            style={{
              height: 34,
              minHeight: 34,
              paddingInline: "12px",
              fontSize: "0.8125rem",
              borderRadius: ft.radiusSm,
              background: displayMode === "real" ? ft.accent : "transparent",
              color:
                displayMode === "real" ? "var(--ft-on-rail)" : ft.textMuted,
            }}
          >
            今日購買力（實質價值）
          </button>
          <button
            type="button"
            className="ft-btn"
            aria-pressed={displayMode === "nominal"}
            onClick={() => onChangeDisplayMode("nominal")}
            style={{
              height: 34,
              minHeight: 34,
              paddingInline: "12px",
              fontSize: "0.8125rem",
              borderRadius: ft.radiusSm,
              background: displayMode === "nominal" ? ft.accent : "transparent",
              color:
                displayMode === "nominal" ? "var(--ft-on-rail)" : ft.textMuted,
            }}
          >
            名目金額
          </button>
        </fieldset>
      </div>

      {plan && onUpdatePlan && (
        <section
          className="glass-panel-light"
          aria-label="目標算法與指標切換"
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
            <fieldset
              aria-label="退休目標模式"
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
              {TARGET_MODE_OPTIONS.map((opt) => {
                const active = plan.target_mode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    className="ft-btn"
                    aria-pressed={active}
                    onClick={() => onUpdatePlan({ target_mode: opt.id })}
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
                    {opt.label}
                  </button>
                );
              })}
            </fieldset>

            {plan.target_mode !== "final_asset" && (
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
                  提領率 SWR：
                </span>
                {SWR_PRESETS.map((rate) => {
                  const active = Math.abs(plan.swr_pct - rate) < 0.001;
                  return (
                    <button
                      key={rate}
                      type="button"
                      className="ft-btn ft-btn--ghost"
                      aria-pressed={active}
                      onClick={() => onUpdatePlan({ swr_pct: rate })}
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

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
              gap: "12px",
              alignItems: "end",
            }}
          >
            {plan.target_mode !== "final_asset" ? (
              <>
                <InlineNumericInput
                  label="自訂提領率 SWR（0.5%–20%）"
                  value={plan.swr_pct}
                  min={0.5}
                  max={20}
                  step="0.1"
                  onCommit={(next) => {
                    if (next !== null) onUpdatePlan({ swr_pct: next });
                  }}
                />

                {plan.target_mode === "passive_income" && (
                  <InlineNumericInput
                    label="目標每月被動收入（TWD）"
                    value={plan.target_monthly_passive_income_twd}
                    min={0}
                    step="1000"
                    onCommit={(next) => {
                      if (next !== null) {
                        onUpdatePlan({
                          target_monthly_passive_income_twd: next,
                        });
                      }
                    }}
                  />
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
                    checked={plan.deduct_pensions_from_target}
                    onChange={(e) =>
                      onUpdatePlan({
                        deduct_pensions_from_target: e.target.checked,
                      })
                    }
                  />
                  <span>計算目標本金時先扣除三層年金月領</span>
                </label>
              </>
            ) : (
              <>
                <InlineNumericInput
                  label="最終／里程碑目標資產（TWD）"
                  value={plan.target_final_asset_twd}
                  min={0}
                  step="100000"
                  onCommit={(next) => {
                    if (next !== null) {
                      onUpdatePlan({ target_final_asset_twd: next });
                    }
                  }}
                />

                <div style={retirementFieldLabelStyle}>
                  <span>資產檢核時點</span>
                  <AppSelect
                    aria-label="資產檢核時點"
                    value={plan.final_asset_checkpoint}
                    options={[
                      {
                        value: "life_expectancy",
                        label: "規劃壽命終點（最低留存／遺產目標）",
                      },
                      {
                        value: "retirement_age",
                        label: "預定退休年齡（退休當下累積資產）",
                      },
                    ]}
                    onChange={(val) =>
                      onUpdatePlan({
                        final_asset_checkpoint:
                          val as RetirementAssetCheckpoint,
                      })
                    }
                  />
                </div>
              </>
            )}
          </div>
        </section>
      )}

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(185px, 1fr))",
          gap: "12px",
        }}
      >
        <div className="glass-panel-light" style={retirementSubCardStyle}>
          <div
            style={{ fontSize: "0.8rem", fontWeight: 600, color: ft.textMuted }}
          >
            目前退休池總值
          </div>
          <div
            style={{
              ...tabularNumStyle,
              fontSize: "1.35rem",
              fontWeight: 700,
              color: ft.text,
              lineHeight: 1.2,
            }}
          >
            {formatTwd(projection.currentPoolTwd)}
          </div>
          <div style={{ fontSize: "0.8rem", color: ft.textMuted }}>
            可即時動用部位：{formatTwd(projection.liquidPoolTwd)}
            {targetMode !== "final_asset"
              ? `｜依 ${projection.swrPct}% 約月領 ${formatTwd(projection.currentPortfolioMonthlyPassiveTwd)}`
              : ""}
          </div>
        </div>

        <div className="glass-panel-light" style={retirementSubCardStyle}>
          <div
            style={{ fontSize: "0.8rem", fontWeight: 600, color: ft.textMuted }}
          >
            {targetCardTitle}
          </div>
          <div
            style={{
              ...tabularNumStyle,
              fontSize: "1.35rem",
              fontWeight: 700,
              color: ft.accentText,
              lineHeight: 1.2,
            }}
          >
            {projection.fireProgressPct.toFixed(1)}%
          </div>
          <div
            role="progressbar"
            aria-valuenow={Math.round(progressClamped)}
            aria-valuemin={0}
            aria-valuemax={100}
            style={{
              height: 6,
              borderRadius: 999,
              background: ft.washSubtle,
              overflow: "hidden",
            }}
          >
            <div
              style={{
                width: `${progressClamped}%`,
                height: "100%",
                background: ft.accent,
              }}
            />
          </div>
          <div style={{ fontSize: "0.8rem", color: ft.textMuted }}>
            {targetCardHint}
          </div>
        </div>

        <div className="glass-panel-light" style={retirementSubCardStyle}>
          <div
            style={{ fontSize: "0.8rem", fontWeight: 600, color: ft.textMuted }}
          >
            預計達標年齡
          </div>
          <div
            style={{
              ...tabularNumStyle,
              fontSize: "1.35rem",
              fontWeight: 700,
              color:
                projection.targetAchievedAge !== null
                  ? ft.successPale
                  : ft.warningText,
              lineHeight: 1.2,
            }}
          >
            {projection.targetAchievedAge !== null
              ? `${projection.targetAchievedAge} 歲`
              : "尚未達標"}
          </div>
          <div style={{ fontSize: "0.8rem", color: ft.textMuted }}>
            {projection.targetAchievedYear !== null
              ? `${projection.targetAchievedYear} 年首次跨過目標線`
              : "規劃期內資產未達目前設定目標"}
          </div>
        </div>

        <div className="glass-panel-light" style={retirementSubCardStyle}>
          <div
            style={{ fontSize: "0.8rem", fontWeight: 600, color: ft.textMuted }}
          >
            資產可支撐年齡
          </div>
          <div
            style={{
              ...tabularNumStyle,
              fontSize: "1.35rem",
              fontWeight: 700,
              color:
                projection.depletionAge === null
                  ? ft.successPale
                  : ft.dangerPale,
              lineHeight: 1.2,
            }}
          >
            {projection.depletionAge === null
              ? "全期無虞"
              : `可支撐至 ${projection.depletionAge} 歲`}
          </div>
          <div style={{ fontSize: "0.8rem", color: ft.textMuted }}>
            {projection.depletionYear === null
              ? "模擬期末仍保有正向結餘"
              : `${projection.depletionYear} 年首次出現資金缺口`}
          </div>
        </div>

        <div className="glass-panel-light" style={retirementSubCardStyle}>
          <div
            style={{ fontSize: "0.8rem", fontWeight: 600, color: ft.textMuted }}
          >
            年金月支出覆蓋率
          </div>
          <div
            style={{
              ...tabularNumStyle,
              fontSize: "1.35rem",
              fontWeight: 700,
              color: ft.text,
              lineHeight: 1.2,
            }}
          >
            {projection.pensionCoveragePct.toFixed(1)}%
          </div>
          <div style={{ fontSize: "0.8rem", color: ft.textMuted }}>
            請領後預估月領：{formatTwd(projection.totalMonthlyPensionTwd)}
          </div>
        </div>
      </div>
    </section>
  );
}
