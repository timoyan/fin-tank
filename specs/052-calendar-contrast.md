# 052 月曆深色對比優化

Living spec for AI context. ADR: [docs/adr/052-calendar-contrast.md](../docs/adr/052-calendar-contrast.md)

## Overview & Requirements

在深色主題下提高共用月格殼（日期／週標／格界）與日曆列內容（科目、備註）的可讀性；**非轉帳金額正負色與轉帳金額色必須與個人流水列表一致**（`TransactionListRows` 慣例），不得改用儀表板／月報摘要較亮色。無 schema／API／新路由；實作落在既有 `MonthCalendarGrid`、`SpendCalendarGrid`、`ScheduleMonthCalendar`。

| ID | Requirement |
|----|-------------|
| FR-001 | System MUST 提升深色主題下月度統計日曆的可讀性，涵蓋至少：科目（或轉帳）短標、金額、可選備註，以及本月格的日期與格界層級。 |
| FR-002 | System MUST 讓日曆格內非轉帳金額的正負色語意與個人流水列表一致（延用既有產品慣例；不得改用另一套僅出現在統計摘要的較亮／較暗色來表達同一語意）。 |
| FR-003 | System MUST 維持轉帳列與一般收支的視覺區分（標籤與金額不使用一般收支正負色冒充）。 |
| FR-004 | System MUST 將月格殼（週標、日期、本月／非本月格界與底）的對比改善套用到所有使用該共用月格的畫面，使月度統計日曆與排程月曆不出現殼層對比分叉。 |
| FR-005 | System MUST NOT 因本 feature 改變日曆資料口徑、分頁入口、編輯能力，或新增獨立路由／熱力圖／只顯示合計的簡化格。 |
| FR-006 | System MUST NOT 在未另開產品約定的前提下，把全產品流水列表的正負色慣例一併改掉；本 feature 範圍是日曆可讀性，不是重定全站金額色票。 |

**Success**: SC-001 審查者在深色主題、未調整系統字級的前提下，可於 10 秒內從月度統計日曆指出當月至少一日的支出或收入金額，且不與流水列表的正負語意衝突。; SC-002 抽樣對照至少 5 筆非轉帳流水：日曆與流水列表的正負色語意 100% 一致。; SC-003 抽樣至少 1 筆轉帳：日曆不以一般收支正負色呈現該金額。; SC-004 月度統計日曆與排程共用月格在「日期／格界可辨」上通過同一目視檢查清單（兩者皆通過或皆記錄為已知限制，不得一只過一只不過）。

## Data Model

本 feature **不新增／不修改** 持久化實體或 sync 欄位。
## Presentation conventions（非實體）
| 慣例 | 定義 | 真相來源 |
|------|------|----------|
| 非轉帳收入色 | 金額 &gt; 0 | 個人流水列表列金額色 |
| 非轉帳支出色 | 金額 &lt; 0（或流水慣例之支出呈現） | 同上 |
| 轉帳金額色 | 中性；通常顯示絕對值 | 流水列表轉帳列 |
| 月格殼對比 | 本月格可辨、非本月較弱 | `MonthCalendarGrid` 呈現 |
既有領域實體（`Transaction`、排程發生日摘要等）欄位與口徑維持 049／050；本 feature 只約束**如何上色與加亮**。

## API Contracts

### Contract: Calendar dark-theme contrast

**Feature**: 052-calendar-contrast  
**Consumers**: `MonthCalendarGrid`、`SpendCalendarGrid`、`ScheduleMonthCalendar`  
**Color source of truth (amounts)**: `TransactionListRows`（個人流水列表）

## Amount colors (MUST)

| Case | Color | Notes |
|------|-------|--------|
| Non-transfer, amount &gt; 0 | `#10b981` | Same as transaction list income |
| Non-transfer, amount &lt; 0 | `#f43f5e` | Same as transaction list expense |
| Transfer amount | `#e2e8f0` | Absolute value; not signed green/red |
| Zero / neutral (e.g. schedule) | `#e2e8f0` (or equivalent slate) | Must not look like income/expense |

**MUST NOT** use `#34d399` / `#f87171` for these calendar amount rows.

## Label / note contrast (SHOULD)

| Element | Guidance |
|---------|----------|
| Spend category label | Brighter than pre-052 muted slate (e.g. toward `#cbd5e1`); transfer label may stay violet family (`#c4b5fd`) |
| Spend description | Secondary but readable on cell bg (e.g. `#94a3b8`, not near-invisible slate-500) |
| Schedule name | Same brightness tier as spend category |

## MonthCalendarGrid shell (MUST for FR-004)

| Element | Guidance |
|---------|----------|
| Weekday headers | Clearly readable on dark bg |
| In-month day number | Stronger than pad days |
| In-month cell border / fill | Noticeably stronger than pre-052 near-invisible borders |
| Out-of-month cells | Weaker than in-month; must not dominate |

## Out of scope

- Changing `TransactionListRows` / product-wide amount tokens
- Data filters, tabs, routes, edit-in-cell
- WCAG automated CI gates

## Architecture & ADR Link

延續 049／050 結構；對比是呈現層調整，不抽新 feature slice、不抽色票模組（除非 implement 發現三處重複且 tasks 決定抽取）。

Key decisions:
- **1. 金額正負色：流水列表 vs 月報／儀表板摘要色**: 日曆與排程月格內**非轉帳**金額使用與 `TransactionListRows` 相同語意色：收入 `#10b981`、支出 `#f43f5e`；**轉帳**金額 `#e2e8f0`（絕對值、不帶正負色）。禁止改用 `#34d399`／`#f87171`（儀表板／LedgerStats 等摘要慣例）表達同一語意。 - **Rationale**: Spec FR-002／FR-006 與 049 Assumption「延用流水列表正負色」；先前未走 Spec Kit 時曾誤用摘要色，已確認偏離。 - **Alternatives considered**: (a) 改全站流水列表為較亮色以「統一對比」——超出本 feature 範圍，需另開產品約定；(b) 日曆獨用較亮色——造成兩套正負語意，否決。
- **2. 可讀性要動哪些層**: - **殼**（`MonthCalendarGrid`）：加亮週標／本月日期、加強本月格 border／底，弱化非本月格；caption 次要文字一級加亮。 - **花銷列**（`SpendCalendarGrid`）：科目／轉帳標籤與備註加亮一級；列分隔線略增；金額字重可 ≥ 流水列但**色碼不變**。 - **排程列**（`ScheduleMonthCalendar`）：名稱加亮；金額色對齊同一流水正負慣例（排程無轉帳語意時，零額用中性灰白即可）。 - **Rationale**: Spec Story 1–2；殼一改兩邊共用畫面一起過 SC-004。 - **Alternatives considered**: 只改花銷格、不動殼——排程月曆仍過淡，違反 FR-004；抽 CSS token／`--ft-amount-*` ——可讀性 v1 不需要新設計系統表面。
- **3. 驗收方式**: quickstart 目視＋與流水列表並排對照色語意；回歸既有 Vitest；不做 WCAG 對比自動門檻進 CI。 - **Rationale**: Spec Assumptions 明確；對比是設計審查項。 - **Alternatives considered**: 加 axe／對比比對測試——成本高、色碼硬編碼 fragile，留待未來無障礙 feature。
- **4. 與既有 WIP 的關係**: 分支上已有未提交樣式改動時，implement 以本 research／contract 為準對齊（尤其金額色）；changelog 摘要寫「保留流水正負色、加亮殼與標籤」。 - **Rationale**: 補走 Spec Kit 後不得再漂回摘要色。 - **Alternatives considered**: 丟棄 WIP 重寫——浪費；直接合併不對照 contract——風險再偏離。

Full decision record: [docs/adr/052-calendar-contrast.md](../docs/adr/052-calendar-contrast.md).
