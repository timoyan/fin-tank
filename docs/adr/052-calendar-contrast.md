# ADR 052: 月曆深色對比優化

**Date**: 2026-09-27
**Status**: Accepted

## Context

在深色主題下提高共用月格殼（日期／週標／格界）與日曆列內容（科目、備註）的可讀性；**非轉帳金額正負色與轉帳金額色必須與個人流水列表一致**（`TransactionListRows` 慣例），不得改用儀表板／月報摘要較亮色。無 schema／API／新路由；實作落在既有 `MonthCalendarGrid`、`SpendCalendarGrid`、`ScheduleMonthCalendar`。

## Decision

1. **1. 金額正負色：流水列表 vs 月報／儀表板摘要色** — 日曆與排程月格內**非轉帳**金額使用與 `TransactionListRows` 相同語意色：收入 `#10b981`、支出 `#f43f5e`；**轉帳**金額 `#e2e8f0`（絕對值、不帶正負色）。禁止改用 `#34d399`／`#f87171`（儀表板／LedgerStats 等摘要慣例）表達同一語意。 - **Rationale**: Spec FR-002／FR-006 與 049 Assumption「延用流水列表正負色」；先前未走 Spec Kit 時曾誤用摘要色，已確認偏離。 - **Alternatives considered**: (a) 改全站流水列表為較亮色以「統一對比」——超出本 feature 範圍，需另開產品約定；(b) 日曆獨用較亮色——造成兩套正負語意，否決。

2. **2. 可讀性要動哪些層** — - **殼**（`MonthCalendarGrid`）：加亮週標／本月日期、加強本月格 border／底，弱化非本月格；caption 次要文字一級加亮。 - **花銷列**（`SpendCalendarGrid`）：科目／轉帳標籤與備註加亮一級；列分隔線略增；金額字重可 ≥ 流水列但**色碼不變**。 - **排程列**（`ScheduleMonthCalendar`）：名稱加亮；金額色對齊同一流水正負慣例（排程無轉帳語意時，零額用中性灰白即可）。 - **Rationale**: Spec Story 1–2；殼一改兩邊共用畫面一起過 SC-004。 - **Alternatives considered**: 只改花銷格、不動殼——排程月曆仍過淡，違反 FR-004；抽 CSS token／`--ft-amount-*` ——可讀性 v1 不需要新設計系統表面。

3. **3. 驗收方式** — quickstart 目視＋與流水列表並排對照色語意；回歸既有 Vitest；不做 WCAG 對比自動門檻進 CI。 - **Rationale**: Spec Assumptions 明確；對比是設計審查項。 - **Alternatives considered**: 加 axe／對比比對測試——成本高、色碼硬編碼 fragile，留待未來無障礙 feature。

4. **4. 與既有 WIP 的關係** — 分支上已有未提交樣式改動時，implement 以本 research／contract 為準對齊（尤其金額色）；changelog 摘要寫「保留流水正負色、加亮殼與標籤」。 - **Rationale**: 補走 Spec Kit 後不得再漂回摘要色。 - **Alternatives considered**: 丟棄 WIP 重寫——浪費；直接合併不對照 contract——風險再偏離。

5. **Structure** — 延續 049／050 結構；對比是呈現層調整，不抽新 feature slice、不抽色票模組（除非 implement 發現三處重複且 tasks 決定抽取）。

## Consequences

- **Positive**: 日曆與排程月格內**非轉帳**金額使用與 `TransactionListRows` 相同語意色：收入 `#10b981`、支出 `#f43f5e`；**轉帳**金額 `#e2e8f0`（絕對值、不帶正負色）。禁止改用 `#34d399`／`#f87171`（儀表板／LedgerStats 等摘要慣例）表達同一語意。 - **Rationale**: Spec FR-002／FR-006 與 049 Assumption「延用流水列表正
- **Negative**: Deferred follow-ups stay out of this ADR unless a later feature reopens them.
