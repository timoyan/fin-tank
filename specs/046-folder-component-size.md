# 046 目錄結構與過大畫面二次拆分

Living spec for AI context. ADR: [docs/adr/046-folder-component-size.md](../docs/adr/046-folder-component-size.md)

## Overview & Requirements

002 已拆過一次前列熱點，之後功能成長讓六個生產畫面再度混雜多個職責，且出現放置缺陷（總覽頁過肥、兩個 slice 無公開入口、月報走深路徑、`docs/fsd.md` 過期）。本 feature **不重做架構**：在既有 FSD slice 內依職責拆檔、補公開入口、把總覽本體下沉到 widget。行為凍結。清冊與改列規則見 [data-model.md](./data-model.md)。

| ID | Requirement |
|----|-------------|
| FR-001 | The maintenance process MUST publish a current inventory of oversized or mixed production units (client screens first; server modules only if they mix unrelated duties). Each row MUST include name, path, why oversized or mixed, suggested duty split, and mark (`must_split` or `observe`). |
| FR-002 | Every inventory row marked `must_split` MUST be resolved in this feature’s v1: either split (extracted units have one primary duty, leftover orchestration is thinner and reviewable, user-visible behavior unchanged) **or**, for mixed screens only, reclassified to `observe` with a written inventory reason in the same increment. A fixed line-count cap is **not** the pass condition. Placement defects MUST be split／fixed and MUST NOT be reclassified. |
| FR-003 | v1 `must_split` set is locked (clarified 2026-08-18): the six mixed mega-screens plus the placement defects named in Assumptions (scan of 2026-08-18). The set MUST NOT be silently shrunk. A mixed-screen `must_split` row MAY be reclassified to `observe` in the same increment only when closer review shows it is already a thin orchestrator **and** the inventory records a written reason. Placement defects MUST still be fixed and MUST NOT use this reclassify path. Tall orchestrators that already delegate to extracted children, test fixtures, and single-duty type catalogs MUST be marked `observe` unless a later review shows leftover mixed inline duties. |
| FR-004 | Splits MUST keep behavior equivalent: existing user flows and automated checks covering those flows MUST NOT change without a separate product feature. |
| FR-005 | Extracted units MUST land in the layer the project already uses (route page, workspace assembly, user-action slice, domain noun, shared foundation, or server logic). The work MUST NOT add a second parallel folder tree or a second global finance store. |
| FR-006 | Every product slice that other layers import MUST expose a single public entry. Cross-slice imports MUST use that entry. Internal helper paths MUST NOT remain as the documented or only way in. |
| FR-007 | Route pages whose job is to mount a workspace or overview MUST stay thin assemblers. An overview that currently lives as a large route page MUST move its body into the assembly layer so the page matches the other routes. |
| FR-008 | The living structure guide MUST be updated in the same delivery when slices, public-entry rules, or “pages stay thin” examples change, so the guide matches the tree. |
| FR-009 | Each completed `must_split` unit MUST keep or add enough automated proof of behavior equivalence (reuse existing checks; add a minimal check only when a new pure duty has no coverage). |
| FR-010 | Delivery MUST be incremental by hotspot or tight group. Each increment MUST stay behavior-equivalent and green on related checks. The feature is not accepted until every `must_split` row is either split or reclassified to `observe` with a written inventory reason (placement defects cannot be reclassified). |
| FR-011 | Existing public entries MUST stay usable after an internal split (re-export or equivalent entry) unless the old entry itself is the placement defect. In that case callers MUST be updated in the same increment with no broken imports. |
| FR-012 | This feature MUST NOT restore removed bank-statement parsing, add a third shared-ledger settlement path, add speech-to-text, or drop the required AI binding. |

**Success**: SC-001 v1 closes with a published inventory that covers the current production hotspots from the 2026-08-18 scan (at least the `must_split` set in Assumptions plus the named `observe` set), each row marked `must_split` or `observe`.; SC-002 Every remaining `must_split` row is done (reclassified rows have a written `observe` reason). A reviewer can change one named concern on the screens that were actually split without reading the entire pre-split mixed unit.; SC-003 Related automated checks for the split areas all pass. Where a public-behavior check exists, results match the pre-split screen.; SC-004 Existing architecture-boundary checks report no new violations after the work.; SC-005 An independent review confirms: no second global finance store, no new parallel folder tree, and no change to shared-ledger / investment / tank product meaning.; SC-006 Every product slice other layers import has a public entry; a sample of cross-slice imports uses those entries and does not reach through internal helpers.; SC-007 Overview and workspace route pages are thin assemblers. A reviewer can see the same “page mounts assembly” pattern on every main route.; SC-008 The living structure guide matches the tree on slices, public-entry rules, and page thinness. A spot-check finds no contradictory placement advice.

## Data Model

本 feature 無新業務實體。「資料模型」＝可追蹤的熱點、放置缺陷、拆分產物與交付切片。
權威標記與改列規則見本 living spec Data Model／Contracts。
## Entities
### Hotspot
| 欄位 | 說明 |
|------|------|
| `id` | 穩定短碼 |
| `name` | 人可讀 |
| `path` | repo 相對路徑 |
| `approx_lines` | 2026-08-18 掃描約略行數（訊號，非門檻） |
| `why_oversized` | 混雜／放置原因 |
| `suggested_splits` | 建議職責切分 |
| `mark` | `must_split` \| `observe` |
| `kind` | `mixed_screen` \| `placement` \| `observe` |
| `slice` | 交付切片 |
| `status` | `todo` \| `done` \| `reclassified` |
### SplitUnit
拆分後的職責單元（實作時填路徑）。`parent_hotspot` → 多個 SplitUnit。
### DeliverySlice
| `id` | 熱點 | 完成條件 |
|------|------|----------|
| S0 | 清冊本文 | 本檔與契約齊，tasks 可引用 |
| S1 | HS-tankMonthlyPublicApi、HS-monthReportDeepImport、HS-fsdDocDrift（初更） | 公開入口存在；深路徑改完；fsd 切片表含現況 |
| S2 | HS-dashboardPage | 頁薄、本體在 widget、`@/pages/dashboard` 仍可用 |
| S3 | HS-ledgerExpenseForm | 欄位／匯率區抽出；原檔薄編排 |
| S4 | HS-txList | 篩選／列表／inline 表單抽出 |
| S5 | HS-scheduleCreate | 四步視圖 + validate 抽出 |
| S6 | HS-banksPanel | 機構表單 vs 子資金表單 |
| S7 | HS-portfolioInstruments | 新增／編輯表單抽出 |
| S8 | HS-ledgerMembers | 成員／邀請／參與者分開 |
| S9 | 文件終對 | fsd 與樹一致；CHANGELOG；無未處理 must_split |
## 必拆清冊（掃描 2026-08-18；clarify 鎖定）
`status` 實作時更新。改列僅適用 `kind=mixed_screen`，且須把該列 `mark` 改 `observe`、`status` 改 `reclassified`，並寫 `reclassify_reason`。
| id | name | path | ~lines | kind | mark | status | suggested_splits | slice |
|----|------|------|--------|------|------|--------|------------------|-------|

## API Contracts

### Contract: Hotspot inventory（046）

## Purpose

熱點清冊欄位與標記語意（FR-001、FR-003、SC-001）。

## Required fields（每列）

| Field | Required | Notes |
|-------|----------|-------|
| id | yes | 穩定短碼 |
| name | yes | 人可讀 |
| path | yes | repo 相對路徑（可多路徑） |
| mark | yes | `must_split` \| `observe` |
| kind | yes | `mixed_screen` \| `placement` \| `observe` |
| suggested_splits | yes | 職責切分摘要 |
| why_oversized | yes | 為何過大／混雜／放置錯誤 |
| status | yes | `todo` \| `done` \| `reclassified` |

可選：`approx_lines`、`slice`、`reclassify_reason`

## Completeness rules

- MUST 包含 clarify 鎖定的六個混雜畫面 + 四項放置缺陷
- MUST 另列掃描時點名的 observe 項（健康編排、測試、型別、整包 slice）
- `observe` 必須寫明不強制理由
- v1 完成集合 = 清冊中 `mark=must_split` 且尚未合法改列者

## Reclassify（僅 mixed_screen）

允許把 `must_split` → `observe` 當且僅當：

1. 實看該檔已是薄編排（職責已在子檔，本檔只串接），且
2. 同一交付切片把 `status` 改 `reclassified`，並填 `reclassify_reason`，且
3. 不是 `kind=placement`

禁止默默略過（git 有拆檔 diff 或清冊有改列列，二者須居其一）。

## Canonical location

- 權威表：[../data-model.md](../data-model.md)
- 允許在 `docs/task.md` 加一句指針連回本 feature；**勿**新建 `docs/plans/`

### Contract: Placement public APIs

## Purpose

S1／S2 必須落地的公開入口形狀（FR-006、FR-007）。

## `features/tank-monthly-details`

新建 `src/features/tank-monthly-details/index.ts`：

```ts
export { getTankMonthlyDetails } from "./lib/getTankMonthlyDetails";
```

Widget 與其他跨 slice 呼叫端只許走 `@/features/tank-monthly-details`。

## `widgets/tank-monthly-details`

新建 `src/widgets/tank-monthly-details/index.ts`：

```ts
export { TankMonthlyDetailsDialog } from "./ui/TankMonthlyDetailsDialog";
export type { TankMonthlyDetailsDialogProps } from "./ui/TankMonthlyDetailsDialog";
```

`personal-workspace` 改 `import { TankMonthlyDetailsDialog } from "@/widgets/tank-monthly-details"`。

Fallow：`widgets` 為單一 zone，widget→widget 不報 boundary；仍須走公開入口（專案慣例，非法 fallow 例外）。

## `features/month-report`

`index.ts` 已匯出 `BillPaymentStatsSection`、`InvestmentStatsTable`。`widgets/month-report/ui/LedgerPanel.tsx` 必須改為只從 `@/features/month-report` 取這兩個符號（與既有 `LedgerTable` 等相同）。

## `pages/dashboard` + `widgets/dashboard-workspace`

| 路徑 | 職責 |
|------|------|
| `src/widgets/dashboard-workspace/index.ts` | 匯出 workspace 預設元件 |
| `src/widgets/dashboard-workspace/ui/…` | 總覽本體（淨資產／本月／近期列／共享捷徑） |
| `src/pages/dashboard/ui/DashboardPage.tsx` | 只掛 workspace（對齊 `PersonalPage`） |
| `src/pages/dashboard/index.ts` | `export { default } from "./ui/DashboardPage"` 不變 |

`App.tsx` 繼續 `lazy(() => import("@/pages/dashboard"))`。`DashboardPage.test.tsx` 可繼續從 `@/pages/dashboard` 測（行為等價），不必改測入口。

### Contract: Public entry compatibility（046）

## Purpose

拆分後對外匯入契約（FR-006、FR-011、SC-006）。

## Default rule（內部拆檔）

| Before | After (default) |
|--------|-----------------|
| `import { X } from "@/features/<slice>"` | 仍有效；`index.ts` re-export |
| `import Foo from "@/pages/dashboard"` | 仍有效；頁改薄後 default 仍是總覽 |
| `import Foo from "…/LedgerExpenseForm"` | 仍有效；原檔變薄編排或 re-export |
| `import { useFinanceStore } from "@/shared/model/finance/store"` | 仍有效；不改 store barrel |

## Required change（放置缺陷；同切片改呼叫端）

這些**舊路徑本身就是缺陷**，必須在 S1 改呼叫端，不得再當正式入口：

| Forbidden after S1 | Required |
|--------------------|----------|
| `@/features/tank-monthly-details/lib/getTankMonthlyDetails` | `@/features/tank-monthly-details` |
| `@/widgets/tank-monthly-details/ui/TankMonthlyDetailsDialog` | `@/widgets/tank-monthly-details` |
| `@/features/month-report/ui/BillPaymentStatsSection` | `@/features/month-report` |
| `@/features/month-report/ui/InvestmentStatsTable` | `@/features/month-report` |

同 slice 測試可用相對路徑。

## Forbidden

- 為「乾淨」而一次性全庫改 deep import（與放置修復無關者）
- 新增 `@/core/*` 或第二個 finance store
- feature  import 另一個 feature（抽出時上移 widget 或下沉 shared）
- SPA import `#fn/*`

### Contract: Slice delivery（046）

## Purpose

分切片交付與 feature 驗收（FR-010、SC-009）。

## Slice definition

一「切片」= 可合併單元，對應 [data-model.md](../data-model.md) 的 S1…S9（S0 為本目錄產物，已在 plan 完成）。

建議可合併群組：S1 單獨；S2 單獨；S3–S5 可各一 commit；S6–S8 可各一 commit；S9 收尾。不得把六畫面打成單一不可回滾 PR 當唯一路徑。

## Per-slice MUST

1. 行為等價（標籤、流程、權限結果不變）
2. `yarn typecheck` + 受影響 Vitest 通過
3. 公開入口符合 [public-entry-compat.md](./public-entry-compat.md)
4. 更新 [data-model.md](../data-model.md) 該列 `status`
5. 若改列 mixed_screen：填 `reclassify_reason`（[hotspot-inventory.md](./hotspot-inventory.md)）
6. 合入 `main` 時更新 `CHANGELOG.md`（中文 UTF-8；含 SHA 連結）
7. 若改變 slice／入口敘述 → 同步 `docs/fsd.md`

## Feature done MUST

- 清冊所有 `must_split` 為 `done` 或合法 `reclassified`
- 無 `placement` 列停留在 `todo`
- `yarn typecheck`、相關／全量 Vitest、`yarn fallow:boundaries` 無**新增**違規
- `docs/fsd.md` 與樹一致（SC-008）
- 交付紀錄可看出多於一個增量

## Explicitly not required per intermediate slice

- 等全部 must_split 完成才允許合併
- 每片強制完整 E2E
- 硬行數上限

## Architecture & ADR Link

不新增平行架構樹、不拆 `manage-ledgers` slice、不加第二個 store。UI 拆在既有 feature／widget 內。總覽對齊其他路由：`pages/*` 只掛 `widgets/*-workspace`。跨 slice 只走 `index.ts`。

Key decisions:
- **1. 二次拆分 vs 重做 002**: 只重開「又混雜」或「從未變薄」的畫面，加上放置缺陷。不重拆已是薄編排的抽屜／面板（帳本抽屜、個人投資面板、App 殼）。 - **Rationale**: spec Assumptions；002 清冊已過期，但多數編排層仍健康。重拆健康檔違反「勿為行數而拆」。 - **Alternatives considered**: 依行數重掃前十大（會誤傷 orchestrator）；只出清冊不拆（clarify 選項 C，已否決）。
- **2. 完成定義與改列**: 完成 = 單一主要職責 + 薄編排可審 + 行為等價。**無**硬行數上限。鎖定的混雜畫面若實看已是薄編排，可改列 `observe`，但**同一切片必須在清冊寫理由**。放置缺陷不可改列。 - **Rationale**: clarify A + B；FR-002／FR-003。 - **Alternatives considered**: 一律硬拆（clarify A，已否決）；默默略過（clarify C，已否決）。
- **3. 總覽頁放置**: 新增 `widgets/dashboard-workspace`，把現 `DashboardPage` 本體（含近期流水／投資列）搬進去。`pages/dashboard` 變與 `pages/personal` 相同的薄掛載；`@/pages/dashboard` 預設 export 不變，既有測可繼續 import 頁入口。 - **Rationale**: FR-007／SC-007；FSD「頁只組裝」。Fallow 的 `widgets` 是單一 zone，新 widget 不破邊界。 - **Alternatives considered**: 本體留在 `pages/dashboard/ui` 只切子檔 → 頁仍肥，違反「與其他路由同一模式」。搬到 `features/` → 總覽是組裝不是單一動詞。
- **4. 流水列表：inline 表單留在 widget**: 篩選列、列表列、inline 新建／編輯表單抽成 **同一** `widgets/transaction-list` 內的兄弟檔。記帳抽屜繼續 lazy `add-transaction`。**不要**把 inline 表單搬進 `add-transaction`（那會把 widget 專用快速列與完整抽屜纏在同一 feature）。 - **Rationale**: widget 本來就組裝多個 feature；同 slice 拆檔不造成 feature↔feature。 - **Alternatives considered**: inline 表單下沉 `add-transaction` → 該 feature 同時服務抽屜與列表，邊界更糊。抽 hook 到 `shared` → 無跨動詞複用需求。
- **5. 排程精靈**: 四步 UI 抽成同 feature 的 step 視圖（種類／金額與帳戶／週期／起迄預覽）；表單狀態與 `validateStep` 抽到同目錄 hook／純函式。`ScheduleCreateForm` 只做步驟列與導航。 - **Rationale**: 檔內已有 `formStep === 1..4` 清楚切面（約 L388／420／504／626）。 - **Alternatives considered**: 只抽 validate 留巨型 JSX（編排仍不可審）；四步做成獨立 route（產品行為變更，禁止）。
- **6. 支出表單**: 保留已抽出的收據區／分攤編輯／helpers／唯讀視圖。再抽「基本欄位」與「外幣／匯率帶入」區塊；submit／hydrate effect 留在薄編排檔。公開 `LedgerExpenseForm` default export 不變。 - **Rationale**: 002 已抽過周邊，殘留仍是單一 820 行函式。 - **Alternatives considered**: 再抽收據（已獨立）；把表單搬到 widget（帳本抽屜仍要嵌這個 feature）。
- **7. 銀行面板／投資標的／帳本成員**: - `BanksPanel`：機構表單 vs 子資金（帳號／卡）表單分開；dirty／slot 編排留原檔。 - `PortfolioInstrumentsPanel`：對齊個人投資——抽出新增／編輯表單，列表＋篩選留編排。 - `LedgerMembersPanel`：成員表、邀請、參與者三段分開（002 建議切面；實況又長回去）。 - **Rationale**: 各檔仍把列表與表單寫在同一函式。 - **Alternatives considered**: 三檔改列 observe（clarify 選項 B 已否決，除非實看已是薄編排並寫理由）。
- **8. 公開入口**: - `features/tank-monthly-details/index.ts` 匯出 `getTankMonthlyDetails` - `widgets/tank-monthly-details/index.ts` 匯出 `TankMonthlyDetailsDialog` - `PersonalLayout` 改從 widget 入口 import - `LedgerPanel` 已從 `@/features/month-report` 拿一部分，剩餘 `BillPaymentStatsSection`／`InvestmentStatsTable` 改走同一入口（index 已匯出） - **Rationale**: FR-006；公開入口見本 living spec Contracts。 - **Alternatives considered**: 把 `getTankMonthlyDetails` 下沉 `shared/model/finance` → 過重，只有這個 dialog 用。允許深路徑「反正 Fallow widgets 沒 autoDiscover」→ 違反 FR-006 與 fsd 慣例。
- **10. 驗證**: 每片：`yarn typecheck` + 受影響 Vitest。S1／S2 與 feature 結束跑 `yarn fallow:boundaries`。不強制新 E2E。抽出的 `validateStep` 等純函式補最小測。 - **Rationale**: FR-009／constitution IV。 - **Alternatives considered**: 每片全量 E2E（過慢）；只靠人工點選（不足 SC-003）。
- **11. 明確不做**: 不恢復對帳單解析；不拆 `manage-ledgers` 整包 slice；不加 store；不改 sync／schema；不以 bundle 為目標；不重寫 `docs/task.md` 歷史路徑（頂多加一句指針到 046）。 - **Rationale**: spec Out of Scope；`docs/task.md` 是歷史完成清單。 - **Alternatives considered**: 順手拆 App.tsx 訂閱（038／後續）；合併 pay-bank-bill 與 pay-credit-card-bill（產品邊界，另案）。

Full decision record: [docs/adr/046-folder-component-size.md](../docs/adr/046-folder-component-size.md).
