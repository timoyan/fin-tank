# ADR 049: 月度統計日曆花銷檢視

**Date**: 2026-09-27
**Status**: Accepted

## Context

在個人「月度統計」`LedgerPanel`（`apps/web/src/widgets/month-report`）新增第四 pill **日曆**，以週一為首的月格瀏覽選定月份每日個人交易明細（科目／金額／備註摘要）。資料純 client：從既有 Zustand `transactions` 篩選與分桶；無新 API／schema／sync。v1 僅瀏覽，不在格內新增／編輯。UI 與純函式掛在既有 `features/month-report`，由 widget 組裝。

## Decision

1. **1. 掛點：第四 pill vs 收支內子視圖** — `LedgerPanel` 新增 `activeTab: "calendar"` 與第四 pill「日曆」，與收支／投資／銀行同層。 - **Rationale**: 規格要求「同層分頁」；不干擾既有科目×月矩陣；發現成本高。 - **Alternatives considered**: 收支 tab 內「矩陣｜日曆」切換——會讓收支 tab 變複雜，且與「投資／銀行」並列語意較弱。

2. **2. 資料口徑：對齊月投影 vs 對齊流水列表** — 排除 `is_deleted`、`kind` 為 `buy`／`sell`、系統／初始化科目（`monthStatsExcludedCategoryIds`）。**保留轉帳**（`dest_funding_id != null`），即使 `affectsMonthProjection` 排除轉帳。 - **Rationale**: Spec FR-006／Edge Cases 明確要求日曆顯示轉帳以便看當日動向；與月報矩陣刻意不同。 - **Alternatives considered**: 完全重用 `affectsMonthProjection`——會隱藏轉帳，違背定案。

3. **3. 月份狀態與 `reportYear` 聯動** — 日曆月份為 `LedgerPanel`（或 `SpendCalendarGrid`）local state，格式 `YYYY-MM`。預設：若 `reportYear === 今年` 則用當月，否則用該年 `12`。當 `reportYear` 變更且目前月份年份不符時，`clampMonthToYear(month, year)` 夾到同年（保留月號若 1–12 合法，否則 01）。 - **Rationale**: 工具列已有年份；日曆需要月級導覽；避免 URL 膨脹（規格未要求深連日曆月）。 - **Alternatives considered**: `?calMonth=` URL——超出 v1 範圍；跨元件複雜度無必要。

4. **4. 互動：瀏覽 only** — 格內明細不可點開編輯／新增；列為靜態文字（或 `div`），非 button 導向 `TransactionDrawer`。 - **Rationale**: 全螢幕月報與記帳 drawer 疊層體驗差；FR-007。 - **Alternatives considered**: 點擊關閉報表再開編輯——流程跳躍，v1 不做。

5. **5. 週起始與格版面** — 週一起算；7 欄 CSS grid；非本月佔位格空白不列明細；本月格內多筆 `overflow-y: auto`；金額用 `formatMoney`＋既有正負／轉帳色。 - **Rationale**: 台灣習慣週一；對齊流水列視覺。 - **Alternatives considered**: 週日首——較不符合在地；熱力圖——規格排除。

6. **6. FSD 放置** — `lib/spendCalendar.ts` + `ui/SpendCalendarGrid.tsx` 在 `features/month-report`；widget 只組裝。 - **Rationale**: 同報表領域；constitution 單一 store、禁止同層互引。 - **Alternatives considered**: 新 `features/spend-calendar`——需由 widget 同時 import 兩個 feature，可接受但多餘；entities 不適合放 UI。

7. **Structure** — 日曆是月報視圖之一，掛在既有 `features/month-report`，由 `widgets/month-report` 的 `LedgerPanel` 組裝；不另開 `features/spend-calendar`（避免 feature 同層互引與多餘 slice）。

## Consequences

- **Positive**: `LedgerPanel` 新增 `activeTab: "calendar"` 與第四 pill「日曆」，與收支／投資／銀行同層。 - **Rationale**: 規格要求「同層分頁」；不干擾既有科目×月矩陣；發現成本高。 - **Alternatives considered**: 收支 tab 內「矩陣｜日曆」切換——會讓收支 tab 變複雜，且與「投資／銀行」並列語意較弱。
- **Negative**: Deferred follow-ups stay out of this ADR unless a later feature reopens them.
