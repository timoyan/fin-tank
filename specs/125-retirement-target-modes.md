# 125 可切換退休目標計算方式與指標模式（Switchable Retirement Calculation Methods & Target Modes）

Living spec for AI context. ADR: [docs/adr/125-retirement-target-modes.md](../docs/adr/125-retirement-target-modes.md)

## 1. Overview & Requirements

擴充退休規劃（[124-retirement-plan.md](./124-retirement-plan.md)）目標定義與安全提領率計算邏輯，保留原本 4%（25 倍）預設相容性，同時讓使用者即時切換三種目標模式、調整安全提領率 SWR（0.5%–20%）與選擇是否扣除台灣三層年金月領。

| ID | Requirement |
|----|-------------|
| FR-001 | MUST 支援三種目標計算模式：`living_expense`（依生活費推算，預設）、`passive_income`（每月被動收入目標）與 `final_asset`（最終／里程碑資產目標）。 |
| FR-002 | MUST 支援自訂安全提領率 `swr_pct`（預設 `4%`，邊界 `0.5%–20%`），動態以 `max(0, annualFromPortfolio) * (100 / swrPct)` 計算目標本金，避免除以零。 |
| FR-003 | MUST 提供 `deduct_pensions_from_target` 開關，控制 `living_expense` 與 `passive_income` 模式下是否先扣除啟用中之月領年金（勞保／月領勞退／國保；一次領勞退不計入月領扣除）。 |
| FR-004 | 在 `passive_income` 模式下，MUST 允許輸入 `target_monthly_passive_income_twd`、推算所需本金，並顯示目前可即時動用部位 `liquidPoolTwd` 之預估月被動收入與含年金合計。 |
| FR-005 | 在 `final_asset` 模式下，MUST 允許設定 `target_final_asset_twd` 並切換檢核時點（`retirement_age` 或 `life_expectancy`），依當前 `display_mode`（`real` / `nominal`）比較預估資產並回報盈餘／缺口與達標年分。 |
| FR-006 | 切換至 `passive_income` 或 `final_asset` 時，多年期逐年現金流模擬之生活支出流出 MUST 維持依 `post_retire_monthly_expense` 計算。 |
| FR-007 | 頂部 KPI 總覽 MUST 清楚反映目前啟用模式、SWR 倍數、年金扣除狀態或檢查點盈虧明細。 |
| FR-008 | MUST 透過現有 Zustand + localStorage 與 D1 `/api/retirement`、`/api/sync/push` 雙向持久化並向後相容舊資料。 |

## 2. Data Model

### D1 Schema（`sql/schema.sql`、`sql/migrate_retirement_v2_targets.sql`）

`retirement_plans` 新增 6 欄位：

| Column | SQL Type | Default | Constraints / Normalization |
|--------|----------|---------|-----------------------------|
| `target_mode` | `TEXT NOT NULL` | `'living_expense'` | `"living_expense" \| "passive_income" \| "final_asset"` |
| `swr_pct` | `REAL NOT NULL` | `4.0` | Clamped float `[0.5, 20]` |
| `deduct_pensions_from_target` | `INTEGER NOT NULL` | `0` | SQLite `0/1` <-> boolean |
| `target_monthly_passive_income_twd` | `REAL NOT NULL` | `60000` | Finite float `>= 0` |
| `target_final_asset_twd` | `REAL NOT NULL` | `10000000` | Finite float `>= 0` |
| `final_asset_checkpoint` | `TEXT NOT NULL` | `'life_expectancy'` | `"retirement_age" \| "life_expectancy"` |

### Projection Result（`RetirementProjectionResult`）

| Field | Type | Meaning |
|-------|------|---------|
| `targetMode` | `RetirementTargetMode` | 當前生效計算模式 |
| `swrPct` | `number` | 生效並經邊界鉗制之提領率（%） |
| `deductPensionsFromTarget` | `boolean` | 是否由月領年金抵扣投資本金目標 |
| `targetMonthlyBasisTwd` | `number` | 扣除前之目標月基準金額 |
| `netMonthlyGapAfterPensionsTwd` | `number` | 需由投資組合補足之月缺口（`>= 0`） |
| `currentPortfolioMonthlyPassiveTwd` | `number` | `liquidPoolTwd * (swrPct / 100) / 12` |
| `combinedMonthlyPassiveWithPensionTwd` | `number` | `currentPortfolioMonthlyPassiveTwd + totalMonthlyPensionTwd` |
| `finalAssetCheckpoint` | `RetirementAssetCheckpoint` | `final_asset` 檢核時點 |
| `checkpointProjectedTwd` | `number \| null` | 檢核時點預估資產（依 active `display_mode`） |
| `checkpointSurplusTwd` | `number \| null` | `checkpointProjectedTwd - fireTargetTwd` |
| `pensionFullyCoversTarget` | `boolean` | SWR 模式下年金是否已全額覆蓋目標（目標本金為 0） |

## 3. API Contracts

### `GET /api/retirement`, `GET /api/sync/pull`, `POST /api/sync/push`

不新增 HTTP endpoint；既有 `retirementPlans` payload 新增上述 6 個向後相容欄位，並維持 LWW 寫入條件 `WHERE excluded.updated_at > retirement_plans.updated_at`。Worker `#fn/personalDomain` 與 `#fn/syncPush/personal` 同步執行範圍鉗制與欄位映射。

### Frontend Props

- `RetirementKpiStripProps`: `plan?: RetirementPlan`、`onUpdatePlan?: (patch: Partial<Omit<RetirementPlan, "updated_at">>) => void`
- `ParamsAndEventsSectionProps`: `draft` 透過 `useEffect([plan])` 與 `RetirementKpiStrip` / 遠端 pull 即時同步，且 `<form noValidate>` 驗證 `swr_pct` 介於 `0.5%–20%`。

## 4. Architecture & ADR Link

- **Schema & Migration**: `sql/migrate_retirement_v2_targets.sql`, `sql/schema.sql`, `sql/README.md`
- **Shared Domain & Sync**: `apps/web/src/shared/model/finance/types.ts`, `apps/web/functions/lib/personalDomain.ts`, `apps/web/functions/lib/syncPush/personal.ts`
- **Engine & UI**: `apps/web/src/features/retirement-plan/lib/projectionEngine.ts`, `apps/web/src/features/retirement-plan/ui/RetirementKpiStrip.tsx`, `apps/web/src/features/retirement-plan/ui/ParamsAndEventsSection.tsx`, `apps/web/src/widgets/retirement-workspace/ui/RetirementLayout.tsx`
- **ADR**: [docs/adr/125-retirement-target-modes.md](../docs/adr/125-retirement-target-modes.md)
