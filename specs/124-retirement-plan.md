# 124 個人退休試算與養老規劃（Personal Retirement Plan）

Living spec for AI context. ADR: [docs/adr/124-retirement-plan.md](../docs/adr/124-retirement-plan.md) · 目標計算擴充：[125-retirement-target-modes.md](./125-retirement-target-modes.md)

## 1. Overview & Requirements

提供獨立個人退休規劃工作區（桌機 `/retirement`、手機 `/more?tab=retirement`），結合系統既有資產圈選（個人水箱、個人投資持倉、共享投資簿之登入者個人權益持分換算 TWD）、獨立外部退休資產清單、台灣三層年金／專戶（勞保老年年金、勞退新制、國民年金）、現有貸款還清釋放現金流、階段性事件與多桶逐年資產推估圖表，並透過個人領域 LWW 同步跨裝置持久化。

| ID | Requirement |
|----|-------------|
| FR-001 | MUST 提供專屬退休規劃頁面，桌面左側導覽與手機「更多」分頁皆可進入。 |
| FR-002 | MUST 允許圈選個人水箱、個人投資持倉與共享投資簿（僅計登入者個人權益持分），並依使用者匯率換算約當 TWD 納入退休資產池。 |
| FR-003 | MUST 支援新增、編輯、軟刪外部退休資產（儲蓄險、年金、其他退休專戶等），且完全隔離於個人總帳／水箱／首頁與個人頁淨資產之外。 |
| FR-004 | MUST 提供台灣三層法定退休金結構化紀錄與試算卡（勞保老年年金、勞退新制個人專戶、國民年金老年年金），支援啟停與手動金額覆寫。 |
| FR-005 | 國民年金 MUST 支援 A 式（`monthlyInsured × years × 0.65% + baseSupplement`，預設 2026 基準 `21,103`／`4,049` 可調）與 B 式（`monthlyInsured × years × 1.3%`）；若同時啟用勞保年金，MUST 自動鎖定 B 式並顯示說明；勞保單獨未滿 15 年但勞保＋國保合計達 15 年時 MUST 顯示併計門檻提醒。 |
| FR-006 | MUST 支援設定核心退休參數（出生年、預計退休年齡、壽命終點、退休前每月投入、退休後基本月生活費含「從近期日常支出帶入參考值」一鍵建議、通膨率與分桶預期年化報酬率）。 |
| FR-007 | MUST 自動納入未結清個人貸款年度還款現金流，於推算還清年前扣除期付、還清年後嚴格歸零，不從起始資產池直接扣除貸款本金。 |
| FR-008 | MUST 支援新增、編輯、軟刪階段性現金流事件（`monthly` / `yearly` / `one_time`、`inflow` / `outflow`、起始／結束年齡與是否隨通膨調整）。 |
| FR-009 | MUST 執行從目前年齡至壽命終點之分桶複利模擬（水箱、投資、外部資產、勞退專戶），並支援「今日購買力（實質）／名目金額」即時切換於 KPI、SVG 走勢圖與逐年明細表。 |
| FR-010 | MUST 顯示頂部 KPI：目前退休池總值、目標金額與達標進度條（`>= 0%`）、預計達標年齡／年份、資產用罄年齡（或全期無虞），以及年金月支出覆蓋率。 |
| FR-011 | MUST 透過個人領域離線寫緩衝與雲端 LWW 同步持久化，並相容無退休資料之既有帳號。 |

### Edge Cases & Invariants

- 負數起始水箱或零資產時，退休池仍以代數加總，達成率鉗制 `>= 0%` 且無除以零錯誤。
- 已達或超過預定退休年齡時，累積期為 `0` 年直接進入退休提領期；預期壽命須大於目前年齡與預計退休年齡。
- 任一資產桶歸零（`<= 0`）後停止計入正報酬，並於首次用罄年度標記 `depleted` 警示。
- 多幣別資產缺少匯率時以安全 fallback 換算並顯示非阻斷提醒。

## 2. Data Model

### D1 Tables（`sql/schema.sql`、`sql/migrate_retirement_v1.sql`；後續目標模式欄位見 `sql/migrate_retirement_v2_targets.sql`）

三張表皆以 `(user_id, id)` 為主鍵、含 `updated_at` / `is_deleted`，並建立 `(user_id, updated_at)` 索引：

1. **`retirement_plans`**：`birth_year`、`target_retirement_age`、`life_expectancy_age`、`pre_retire_monthly_contribution`、`post_retire_monthly_expense`、`inflation_rate_pct`、`cash_return_pct`、`invest_pre_return_pct`、`invest_post_return_pct`、`display_mode`（`'real' | 'nominal'`）、`linked_funding_ids_json`、`linked_instrument_ids_json`、`linked_book_ids_json`、`labor_insurance_json`、`labor_pension_json`、`national_pension_json`（另有 6 個目標模式擴充欄見 [125-retirement-target-modes.md](./125-retirement-target-modes.md)）。
2. **`retirement_external_assets`**：`name`、`category`（`'insurance' | 'pension_account' | 'other'`）、`current_value_twd`、`expected_return_pct`、`note`。
3. **`retirement_cashflow_events`**：`name`、`category`（`'pension' | 'insurance' | 'education' | 'housing' | 'milestone'`）、`direction`（`'inflow' | 'outflow'`）、`frequency`（`'monthly' | 'yearly' | 'one_time'`）、`amount_twd`、`start_age`、`end_age`、`adjust_for_inflation`。

### TypeScript Domain & Simulation Shapes

- **Domain types**（`apps/web/src/shared/model/finance/types.ts`）：`RetirementPlan`、`RetirementExternalAsset`、`RetirementCashflowEvent`、`LaborInsuranceConfig`、`LaborPensionConfig`、`NationalPensionConfig` 及對應 normalize helpers。
- **Simulation output**（`apps/web/src/features/retirement-plan/lib/projectionEngine.ts`）：`RetirementYearProjectionRow`（含 `age`、`year`、`phase`、名目／實質期初末資產、投入、年金流入、勞退一次領、事件淨額、生活支出、貸款還款、投資報酬與 `markers`）及 `RetirementProjectionResult`（`currentPoolTwd`、`liquidPoolTwd`、`fireTargetTwd`、`fireProgressPct`、`targetAchievedAge`、`depletionAge`、`pensionCoveragePct`、`rows`）。

## 3. API Contracts & Routing

- **Read Endpoint**：`GET /api/retirement`（`apps/web/functions/api/retirement.ts` → `listRetirementDomain` in `#fn/personalDomain`），受 `requireUser` 保護，省略 `user_id` 並回傳軟刪除列（`is_deleted: 1`）供端上 LWW 合併。
- **Sync Integration**：
  - `POST /api/sync`（`PERSONAL_CHANGE_KEYS` in `#fn/syncScope` & `@/shared/sync/syncScope`）：接受 `retirementPlans`、`retirementExternalAssets`、`retirementCashflowEvents` 並以 `ON CONFLICT(user_id, id) DO UPDATE ... WHERE excluded.updated_at > table.updated_at` 寫入（`#fn/syncPush/personal`）。
  - `GET /api/sync`（`#fn/syncInvalidateProbes` & `#fn/syncInvalidate`）：對三張表偵測 `MAX(updated_at)` 並發出 `"retirement"` invalidate domain 與 watermark，不於 sync pull 回傳原始陣列。
  - 前端 Query Key：`queryKeys.personal.catalog.retirement`，由 `useMergedRetirementDomain` 合併 React Query 快取與 `useFinanceStore`。
- **Routing & Static Shell**：桌機 `/retirement` ↔ 手機 `/more?tab=retirement`（`mapLocationForViewport`、`MORE_TABS`）；`scripts/spa-shell-pages.mjs` 產出 `dist/retirement.html`。

## 4. Architecture & Verification

- **FSD Modules**：
  - Feature：`apps/web/src/features/retirement-plan/`（`lib/{assetPool,expenseBaseline,loanCashflow,pensions,projectionEngine,useRetirementWorkspace}.ts`、`ui/{RetirementKpiStrip,RetirementTrajectoryChart,RetirementYearTable,AssetPoolSection,ExternalAssetForm,TaiwanPensionsSection,ParamsAndEventsSection,CashflowEventForm,InlineNumericInput}.tsx`）
  - Widget：`apps/web/src/widgets/retirement-workspace/ui/RetirementLayout.tsx`
  - Page / Shell：`apps/web/src/pages/retirement/ui/RetirementPage.tsx`、`apps/web/src/pages/more/ui/MorePage.tsx`、`apps/web/src/widgets/app-header/ui/AppHeader.tsx`、`apps/web/src/widgets/more-workspace/ui/MoreLayout.tsx`
- **Verification Suites**：`apps/web/src/features/retirement-plan/**/*.test.{ts,tsx}`、`apps/web/src/pages/more/ui/MoreLayout.test.tsx`、`apps/web/src/shared/lib/urlPageUi.test.ts`、`apps/web/src/shared/sync/syncScope.parity.test.ts`、`apps/web/functions/api/personal-domain.api.test.ts`、`apps/web/functions/api/sync.api.test.ts`。
- **ADR**: [docs/adr/124-retirement-plan.md](../docs/adr/124-retirement-plan.md)
