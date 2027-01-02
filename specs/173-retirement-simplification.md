# 173 — 退休試算介面簡化（核心 4 輸入＋進階折疊）

**Status**: Converged (2027-01-02)  
**ADR**: [docs/adr/173-retirement-simplification.md](../docs/adr/173-retirement-simplification.md)

## 1. Overview & Requirements

將 `/retirement`（及手機 `/more?tab=retirement`）從原本分散於三個子分頁（資產池／台灣年金／參數與事件）的介面簡化為單頁流程（方案 A），在不變更任何 D1 schema、API、sync 或計算規則的前提下降低首次使用門檻：

- **一句話結論卡（`RetirementVerdictBanner` + `verdictSummary.ts`）**：依 `target_mode`（`living_expense` / `passive_income` / `final_asset`）、`depletionAge`、年金覆蓋率與已達退休年齡等邊界輸出明確結論；當 `currentPoolTwd <= 0 && pre_retire_monthly_contribution <= 0` 時附帶 3 步快速開始引導。
- **核心 4 輸入（`RetirementCoreInputsCard`）**：出生西元年（顯示推算目前年齡）、預計退休年齡、退休後月支出（附近期日常支出建議與排除貸款選項）、退休前每月儲蓄投入；即時驗證與儲存。
- **單頁流與 4 個預設收合進階區（`RetirementLayout` + `RetirementCollapsibleSection`）**：
  1. 目標策略與計算假設（`AdvancedAssumptionsSection`，含目標模式 3 選 1、SWR 預設鍵／輸入、扣除年金、檢核點、預期壽命與通膨／報酬假設，保留 per-field draft sync）
  2. 連結資產池與外部資產（`AssetPoolSection`）
  3. 現金流事件（`CashflowEventsSection`）
  4. 台灣退休年金（`TaiwanPensionsSection` + `PensionPillarCard`，標示選填）
- **術語一行說明與 4 語系一致**：涵蓋 SWR、實質／名目、外部資產 vs 現金流事件、台灣年金公式與選填標示，同步 `zh-TW`、`en`、`ja`、`ko` 四語系並通過 `yarn check:i18n`。

## 2. Data Model

**無任何 D1 / localStorage / Sync schema 變更**。沿用既有 `retirement_plans`（25 欄）、`retirement_external_assets`、`retirement_cashflow_events`。新增純前端衍生型別 `RetirementVerdict`（`features/retirement-plan/lib/verdictSummary.ts`）。

## 3. API Contracts

無後端 API 或 Sync contract 變更；既有 `/api/retirement`、`/api/sync`、`get_retirement_summary`（AI 聊聊）與 MCP 介面完全維持原樣。

## 4. Architecture & Verification

- **FSD 邊界**：`widgets/retirement-workspace/ui/RetirementLayout.tsx` 僅透過 `@/features/retirement-plan` barrel（`index.ts`）匯入；原 763L `ParamsAndEventsSection.tsx` 已拆解並移除。
- **設計系統**：全部沿用 `ft.*` tokens、`.glass-panel`、`.ark-input`、`AppSelect`（零裸 hex/rgba、零 Tailwind utility），支援桌機與 `<768px` 手機無水平溢出。
- **測試覆蓋**：`verdictSummary.test.ts`、`RetirementCoreInputsCard.test.tsx`、`AdvancedAssumptionsSection.test.tsx`、`CashflowEventsSection.test.tsx`、`RetirementKpiStrip.test.tsx`、`RetirementLayout.test.tsx`、`RetirementI18n.test.tsx` 與 `apps/web/e2e/b3-b4-retirement.spec.ts`。
