# ADR 046: 目錄結構與過大畫面二次拆分

**Date**: 2026-09-27
**Status**: Accepted

## Context

002 已拆過一次前列熱點，之後功能成長讓六個生產畫面再度混雜多個職責，且出現放置缺陷（總覽頁過肥、兩個 slice 無公開入口、月報走深路徑、`docs/fsd.md` 過期）。本 feature **不重做架構**：在既有 FSD slice 內依職責拆檔、補公開入口、把總覽本體下沉到 widget。行為凍結。清冊與改列規則見 living spec [046-folder-component-size](../../specs/046-folder-component-size.md)。

## Decision

1. **1. 二次拆分 vs 重做 002** — 只重開「又混雜」或「從未變薄」的畫面，加上放置缺陷。不重拆已是薄編排的抽屜／面板（帳本抽屜、個人投資面板、App 殼）。 - **Rationale**: spec Assumptions；002 清冊已過期，但多數編排層仍健康。重拆健康檔違反「勿為行數而拆」。 - **Alternatives considered**: 依行數重掃前十大（會誤傷 orchestrator）；只出清冊不拆（clarify 選項 C，已否決）。

2. **2. 完成定義與改列** — 完成 = 單一主要職責 + 薄編排可審 + 行為等價。**無**硬行數上限。鎖定的混雜畫面若實看已是薄編排，可改列 `observe`，但**同一切片必須在清冊寫理由**。放置缺陷不可改列。 - **Rationale**: clarify A + B；FR-002／FR-003。 - **Alternatives considered**: 一律硬拆（clarify A，已否決）；默默略過（clarify C，已否決）。

3. **3. 總覽頁放置** — 新增 `widgets/dashboard-workspace`，把現 `DashboardPage` 本體（含近期流水／投資列）搬進去。`pages/dashboard` 變與 `pages/personal` 相同的薄掛載；`@/pages/dashboard` 預設 export 不變，既有測可繼續 import 頁入口。 - **Rationale**: FR-007／SC-007；FSD「頁只組裝」。Fallow 的 `widgets` 是單一 zone，新 widget 不破邊界。 - **Alternatives considered**: 本體留在 `pages/dashboard/ui` 只切子檔 → 頁仍肥，違反「與其他路由同一模式」。搬到 `features/` → 總覽是組裝不是單一動詞。

4. **4. 流水列表：inline 表單留在 widget** — 篩選列、列表列、inline 新建／編輯表單抽成 **同一** `widgets/transaction-list` 內的兄弟檔。記帳抽屜繼續 lazy `add-transaction`。**不要**把 inline 表單搬進 `add-transaction`（那會把 widget 專用快速列與完整抽屜纏在同一 feature）。 - **Rationale**: widget 本來就組裝多個 feature；同 slice 拆檔不造成 feature↔feature。 - **Alternatives considered**: inline 表單下沉 `add-transaction` → 該 feature 同時服務抽屜與列表，邊界更糊。抽 hook 到 `shared` → 無跨動詞複用需求。

5. **5. 排程精靈** — 四步 UI 抽成同 feature 的 step 視圖（種類／金額與帳戶／週期／起迄預覽）；表單狀態與 `validateStep` 抽到同目錄 hook／純函式。`ScheduleCreateForm` 只做步驟列與導航。 - **Rationale**: 檔內已有 `formStep === 1..4` 清楚切面（約 L388／420／504／626）。 - **Alternatives considered**: 只抽 validate 留巨型 JSX（編排仍不可審）；四步做成獨立 route（產品行為變更，禁止）。

6. **6. 支出表單** — 保留已抽出的收據區／分攤編輯／helpers／唯讀視圖。再抽「基本欄位」與「外幣／匯率帶入」區塊；submit／hydrate effect 留在薄編排檔。公開 `LedgerExpenseForm` default export 不變。 - **Rationale**: 002 已抽過周邊，殘留仍是單一 820 行函式。 - **Alternatives considered**: 再抽收據（已獨立）；把表單搬到 widget（帳本抽屜仍要嵌這個 feature）。

7. **7. 銀行面板／投資標的／帳本成員** — - `BanksPanel`：機構表單 vs 子資金（帳號／卡）表單分開；dirty／slot 編排留原檔。 - `PortfolioInstrumentsPanel`：對齊個人投資——抽出新增／編輯表單，列表＋篩選留編排。 - `LedgerMembersPanel`：成員表、邀請、參與者三段分開（002 建議切面；實況又長回去）。 - **Rationale**: 各檔仍把列表與表單寫在同一函式。 - **Alternatives considered**: 三檔改列 observe（clarify 選項 B 已否決，除非實看已是薄編排並寫理由）。

8. **8. 公開入口** — - `features/tank-monthly-details/index.ts` 匯出 `getTankMonthlyDetails` - `widgets/tank-monthly-details/index.ts` 匯出 `TankMonthlyDetailsDialog` - `PersonalLayout` 改從 widget 入口 import - `LedgerPanel` 已從 `@/features/month-report` 拿一部分，剩餘 `BillPaymentStatsSection`／`InvestmentStatsTable` 改走同一入口（index 已匯出） - **Rationale**: FR-006；公開入口契約見 living spec。 - **Alternatives considered**: 把 `getTankMonthlyDetails` 下沉 `shared/model/finance` → 過重，只有這個 dialog 用。允許深路徑「反正 Fallow widgets 沒 autoDiscover」→ 違反 FR-006 與 fsd 慣例。

9. **10. 驗證** — 每片：`yarn typecheck` + 受影響 Vitest。S1／S2 與 feature 結束跑 `yarn fallow:boundaries`。不強制新 E2E。抽出的 `validateStep` 等純函式補最小測。 - **Rationale**: FR-009／constitution IV。 - **Alternatives considered**: 每片全量 E2E（過慢）；只靠人工點選（不足 SC-003）。

10. **11. 明確不做** — 不恢復對帳單解析；不拆 `manage-ledgers` 整包 slice；不加 store；不改 sync／schema；不以 bundle 為目標；不重寫 `docs/task.md` 歷史路徑（頂多加一句指針到 046）。 - **Rationale**: spec Out of Scope；`docs/task.md` 是歷史完成清單。 - **Alternatives considered**: 順手拆 App.tsx 訂閱（038／後續）；合併 pay-bank-bill 與 pay-credit-card-bill（產品邊界，另案）。

11. **Structure** — 不新增平行架構樹、不拆 `manage-ledgers` slice、不加第二個 store。UI 拆在既有 feature／widget 內。總覽對齊其他路由：`pages/*` 只掛 `widgets/*-workspace`。跨 slice 只走 `index.ts`。

## Consequences

- **Positive**: 只重開「又混雜」或「從未變薄」的畫面，加上放置缺陷。不重拆已是薄編排的抽屜／面板（帳本抽屜、個人投資面板、App 殼）。 - **Rationale**: spec Assumptions；002 清冊已過期，但多數編排層仍健康。重拆健康檔違反「勿為行數而拆」。 - **Alternatives considered**: 依行數重掃前十大（會誤傷 orchestrator）；只出清冊不拆（clarify 選項 C，已否決）。
- **Negative**: Deferred follow-ups stay out of this ADR unless a later feature reopens them.
