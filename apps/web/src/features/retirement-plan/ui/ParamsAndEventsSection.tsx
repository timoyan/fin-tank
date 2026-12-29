import { useEffect, useRef, useState } from "react";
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

const FREQ_LABEL: Record<string, string> = {
  one_time: "單次",
  monthly: "每月",
  yearly: "每年",
};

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

/**
 * Core parameter configuration form (ages, inflation, bucket return rates,
 * one-click recent daily living expense suggestion) plus phased cashflow
 * milestone events CRUD.
 */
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
      setDraft((d) => ({ ...d, validationError: "請輸入有效的出生西元年" }));
      return;
    }
    if (
      !Number.isFinite(lifeExpectancyAge) ||
      lifeExpectancyAge <= derivedAge ||
      lifeExpectancyAge <= targetRetirementAge
    ) {
      setDraft((d) => ({
        ...d,
        validationError: `規劃壽命終點年齡必須大於目前年齡（${derivedAge} 歲）與預定退休年齡`,
      }));
      return;
    }
    if (swrPct === null || swrPct < 0.5 || swrPct > 20) {
      setDraft((d) => ({
        ...d,
        validationError: "安全提領率 SWR 須介於 0.5% 至 20% 之間",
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
        validationError:
          "請確認所有金額與報酬率欄位皆為有效數值（金額不可為負）",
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
      setSuggestionHint(
        "近期尚無足夠日常支出紀錄可計算平均值，請直接手動填寫月生活費。",
      );
      return;
    }
    setDraft((d) => ({
      ...d,
      postRetireMonthlyExpense: String(res.monthlyAverageTwd),
      validationError: null,
    }));
    onUpdatePlan({ post_retire_monthly_expense: res.monthlyAverageTwd });
    setSuggestionHint(
      `已從最近 ${res.monthCount} 個月日常支出（排除投資損益${excludeLoans ? "與貸款科目" : ""}）帶入 NT$ ${res.monthlyAverageTwd.toLocaleString("zh-TW")}/月。`,
    );
  };

  return (
    <div style={{ display: "grid", gap: "18px" }}>
      <form
        noValidate
        onSubmit={handleApplyParams}
        className="glass-panel"
        aria-label="核心參數設定"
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
          <h3 style={retirementCardTitleStyle}>年齡、報酬率與基本支出參數</h3>
          <button
            type="submit"
            className="ft-btn"
            style={retirementPrimaryBtnStyle}
          >
            套用參數並更新模擬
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
            <span>出生西元年</span>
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
            <span>預定退休年齡</span>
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
            <span>規劃壽命終點年齡</span>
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
            <span>退休前每月投資投入（TWD）</span>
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
            <span>退休後基本月生活費（TWD）</span>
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
            <span>預估年通膨率（%）</span>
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
            <span>現金水箱年報酬（%）</span>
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
            <span>退休前投資報酬率（%）</span>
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
            <span>退休後投資報酬率（%）</span>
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
            目標金額算法設定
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
              <span>目標計算模式</span>
              <AppSelect
                aria-label="目標計算模式"
                value={draft.targetMode}
                options={[
                  {
                    value: "living_expense",
                    label: "依生活費推算（SWR 倍數）",
                  },
                  { value: "passive_income", label: "每月目標被動收入" },
                  { value: "final_asset", label: "最終／里程碑資產目標" },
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
                  <span>安全提領率 SWR（%）</span>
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
                    <span>目標每月被動收入（TWD）</span>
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
                  <span>計算目標本金時先扣除三層年金月領</span>
                </label>
              </>
            ) : (
              <>
                <label style={retirementFieldLabelStyle}>
                  <span>目標資產金額（TWD）</span>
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
                  <span>檢核時點</span>
                  <AppSelect
                    aria-label="最終資產檢核時點"
                    value={draft.finalAssetCheckpoint}
                    options={[
                      {
                        value: "life_expectancy",
                        label: "規劃壽命終點（最低留存資產）",
                      },
                      {
                        value: "retirement_age",
                        label: "預定退休年齡（退休當下達標）",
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
            <span>
              計算日常支出參考值時自動排除貸款還款科目（避免重複計算）
            </span>
          </label>
          <button
            type="button"
            className="ft-btn ft-btn--ghost"
            onClick={handleSuggestExpense}
          >
            從近期日常支出帶入參考值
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
        aria-label="里程碑與階段事件"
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
            <h3 style={retirementCardTitleStyle}>里程碑與階段事件</h3>
            <p style={retirementHintStyle}>
              自訂區間教育金、房屋修繕、保險滿期金等階段流入或大額支出。
            </p>
          </div>
          {!eventFormState.open && (
            <button
              type="button"
              className="ft-btn"
              style={retirementPrimaryBtnStyle}
              onClick={() => setEventFormState({ open: true, editing: null })}
            >
              ＋ 新增階段事件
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
          <div style={retirementHintStyle}>尚無里程碑事件。</div>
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
                      ? `${ev.start_age} 歲單次`
                      : `${ev.start_age}–${ev.end_age ?? plan.life_expectancy_age} 歲 · ${FREQ_LABEL[ev.frequency]}`}{" "}
                    · {ev.adjust_for_inflation ? "隨通膨調整" : "固定名目"}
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
                    編輯
                  </button>
                  <button
                    type="button"
                    className="ft-btn ft-btn--ghost"
                    style={retirementDeleteBtnStyle}
                    onClick={() => onDeleteEvent(ev.id)}
                  >
                    刪除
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
