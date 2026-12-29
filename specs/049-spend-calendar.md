# 049 月度統計日曆花銷檢視

Living spec for AI context. ADR: [docs/adr/049-spend-calendar.md](../docs/adr/049-spend-calendar.md)

## Overview & Requirements

在個人「月度統計」[`LedgerPanel`](../../src/widgets/month-report/ui/LedgerPanel.tsx) 新增第四 pill **日曆**，以週一為首的月格瀏覽選定月份每日個人交易明細（科目／金額／備註摘要）。資料純 client：從既有 Zustand `transactions` 篩選與分桶；無新 API／schema／sync。v1 僅瀏覽，不在格內新增／編輯。UI 與純函式掛在既有 [`features/month-report`](../../src/features/month-report/)，由 widget 組裝。

| ID | Requirement |
|----|-------------|
| FR-001 | System MUST 在個人「月度統計」提供與「收支／投資／銀行」同層的「日曆」分頁。 |
| FR-002 | System MUST 以月曆格（一週七欄、週一起算）顯示選定月份的每一天。 |
| FR-003 | System MUST 在有交易的日期格內列出該日個人交易明細，至少包含科目標示、金額與備註摘要（有備註時）。 |
| FR-004 | System MUST 提供選定月份的上一月／下一月導覽。 |
| FR-005 | System MUST 在統計工具列年份變更且目前日曆月份不屬於該年時，將日曆月份調整到該年內的合法月份。 |
| FR-006 | System MUST 只納入個人日常流水中符合日曆口徑的交易：排除已刪除、投資買入／賣出、系統／初始化科目；MUST 包含轉帳與一般收支等其餘日常類別。 |
| FR-007 | System MUST NOT 在日曆格內提供新增或編輯交易（v1 僅瀏覽）。 |
| FR-008 | System MUST NOT 將此日曆掛在流水列表外層（不得以列表｜日曆取代主流水列表）。 |
| FR-009 | System MUST NOT 在共享帳本「統計」中提供本功能（本 feature 範圍外）。 |
| FR-010 | System MUST 在窄螢幕下仍可閱讀格內主要明細，且單日多筆時可於格內捲動。 |

**Success**: SC-001 從流水開啟月度統計後，使用者可在 10 秒內切到日曆並辨識當月至少一日的花銷明細（有資料時）。; SC-002 在含至少 20 筆當月交易的資料下，切換相鄰月份後，日曆格內容在一次操作內完成更新且無空白錯誤畫面。; SC-003 100% 的日曆可見交易符合 FR-006 口徑（抽樣人工對照流水／月報排除規則）。; SC-004 在約 375 寬視窗，審查者可在不橫向拖曳整個日曆的前提下讀取格內科目與金額（允許格內垂直捲動）。

## Data Model

無新持久化實體。以下為 client 視圖模型（由既有 `Transaction` 派生）。
## Existing: Transaction（個人流水）
沿用 [`types.ts`](../../src/shared/model/finance/types.ts)：
| 欄位 | 日曆用途 |
|------|----------|
| `date` | `YYYY-MM-DD`；分桶鍵與月篩選 |
| `category_id` | 科目標示；系統／初始化排除 |
| `amount` / `currency` | 顯示（原幣、`formatMoney`） |
| `description` | 備註摘要 |
| `dest_funding_id` | 非 null ⇒ 轉帳（仍顯示） |
| `kind` | `buy`／`sell` 排除 |
| `is_deleted` | `1` 排除 |
## View: CalendarMonthKey
- 字串 `YYYY-MM`（與 `tx.date` 前綴一致；內部可用 `YYYY.MM` 僅若與既有 monthKey 工具對齊，對外顯示用年／月文案）。
## View: MonthGridCell
| 欄位 | 說明 |
|------|------|
| `date` | `YYYY-MM-DD` 或 null（佔位） |
| `inMonth` | 是否屬於選定月 |
| `dayOfMonth` | 顯示用日數字 |
| `transactions` | 該日通過口徑的 `Transaction[]`（僅 `inMonth`） |
`buildMonthGrid(yearMonth, txsByDate)` → `MonthGridCell[]`（通常 35 或 42 格）。
## View: DayTxBucket
`Map<YYYY-MM-DD, Transaction[]>`，由 `groupSpendCalendarTxs(transactions, categories, groups, yearMonth)` 產出：
1. Filter：未刪除、非 buy/sell、非系統／初始化科目；**含轉帳**。
2. Filter：`date` 落在 `yearMonth`。
3. Group by `date`；同日內建議按 `updated_at` 降序（與流水列表相近）。
## State (UI only)
| 狀態 | 位置 | 說明 |
|------|------|------|
| `activeTab` | `LedgerPanel` | 擴充 `"calendar"` |
| `calendarMonth` | `LedgerPanel` 或 grid | `YYYY-MM`；隨 `reportYear` clamp |
無 Zustand 新欄位。

## API Contracts

### Contract: Spend Calendar View

**Feature**: 049-spend-calendar  
**Consumers**: `SpendCalendarGrid`、`LedgerPanel`

## Filter: `isSpendCalendarTx`

輸入：`Transaction` + 排除科目 id 集合（`monthStatsExcludedCategoryIds(state)`）。

回傳 true 當且僅當：

1. `is_deleted !== 1`
2. `kind` 正規化後不是 `buy` 且不是 `sell`
3. `category_id` 不在排除集合（轉帳若科目仍為系統科目則排除；一般轉帳科目通常可顯示）
4. **不**因 `dest_funding_id != null` 而排除

## Pure API

```ts
buildMonthGrid(yearMonth: string /* YYYY-MM */, weekStartsOn: 1): {
  date: string | null;
  inMonth: boolean;
  day: number | null;
}[]

groupSpendCalendarTxs(
  txs: Transaction[],
  excludedCategoryIds: Set<string>,
  yearMonth: string,
): Map<string, Transaction[]>

clampMonthToYear(yearMonth: string, year: number): string
```

## UI contract: LedgerPanel tab

- Labels（順序）：`收支` | `投資` | `銀行` | `日曆`
- `activeTab === "calendar"` 時渲染 `SpendCalendarGrid`，傳入：
  - `reportYear`
  - `transactions`／categories／groups（或已算好的 buckets）
  - 既有 rates 僅若顯示需換算——v1 用原幣，可不傳 rates
- 格內列：科目短標（轉帳顯示「轉帳」）、`formatMoney`、可選 truncate 備註；不可觸發編輯

## Out of scope

- URL `calMonth`／`txView`

## Architecture & ADR Link

日曆是月報視圖之一，掛在既有 `features/month-report`，由 `widgets/month-report` 的 `LedgerPanel` 組裝；不另開 `features/spend-calendar`（避免 feature 同層互引與多餘 slice）。

Key decisions:
- **1. 掛點：第四 pill vs 收支內子視圖**: `LedgerPanel` 新增 `activeTab: "calendar"` 與第四 pill「日曆」，與收支／投資／銀行同層。 - **Rationale**: 規格要求「同層分頁」；不干擾既有科目×月矩陣；發現成本高。 - **Alternatives considered**: 收支 tab 內「矩陣｜日曆」切換——會讓收支 tab 變複雜，且與「投資／銀行」並列語意較弱。
- **2. 資料口徑：對齊月投影 vs 對齊流水列表**: 排除 `is_deleted`、`kind` 為 `buy`／`sell`、系統／初始化科目（`monthStatsExcludedCategoryIds`）。**保留轉帳**（`dest_funding_id != null`），即使 `affectsMonthProjection` 排除轉帳。 - **Rationale**: Spec FR-006／Edge Cases 明確要求日曆顯示轉帳以便看當日動向；與月報矩陣刻意不同。 - **Alternatives considered**: 完全重用 `affectsMonthProjection`——會隱藏轉帳，違背定案。
- **3. 月份狀態與 `reportYear` 聯動**: 日曆月份為 `LedgerPanel`（或 `SpendCalendarGrid`）local state，格式 `YYYY-MM`。預設：若 `reportYear === 今年` 則用當月，否則用該年 `12`。當 `reportYear` 變更且目前月份年份不符時，`clampMonthToYear(month, year)` 夾到同年（保留月號若 1–12 合法，否則 01）。 - **Rationale**: 工具列已有年份；日曆需要月級導覽；避免 URL 膨脹（規格未要求深連日曆月）。 - **Alternatives considered**: `?calMonth=` URL——超出 v1 範圍；跨元件複雜度無必要。
- **4. 互動：瀏覽 only**: 格內明細不可點開編輯／新增；列為靜態文字（或 `div`），非 button 導向 `TransactionDrawer`。 - **Rationale**: 全螢幕月報與記帳 drawer 疊層體驗差；FR-007。 - **Alternatives considered**: 點擊關閉報表再開編輯——流程跳躍，v1 不做。
- **5. 週起始與格版面**: 週一起算；7 欄 CSS grid；非本月佔位格空白不列明細；本月格內多筆 `overflow-y: auto`；金額用 `formatMoney`＋既有正負／轉帳色。 - **Rationale**: 台灣習慣週一；對齊流水列視覺。 - **Alternatives considered**: 週日首——較不符合在地；熱力圖——規格排除。
- **6. FSD 放置**: `lib/spendCalendar.ts` + `ui/SpendCalendarGrid.tsx` 在 `features/month-report`；widget 只組裝。 - **Rationale**: 同報表領域；constitution 單一 store、禁止同層互引。 - **Alternatives considered**: 新 `features/spend-calendar`——需由 widget 同時 import 兩個 feature，可接受但多餘；entities 不適合放 UI。

Full decision record: [docs/adr/049-spend-calendar.md](../docs/adr/049-spend-calendar.md).
