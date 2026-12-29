# 050 可重用月曆與排程發生日檢視

Living spec for AI context. ADR: [docs/adr/050-schedule-month-calendar.md](../docs/adr/050-schedule-month-calendar.md)

## Overview & Requirements

抽出與領域無關的月格 helpers／UI 到 `shared`；月度統計 `SpendCalendarGrid` 改用 shared 殼；排程右側在新建 CTA／表單下方掛 `ScheduleMonthCalendar`，以 `enumerateOccurrences` 展開 v2 未暫停規則發生日。

| ID | Requirement |
|----|-------------|
| FR-001 | System MUST 在排程右側「新建排程」下方提供月曆檢視（空狀態與表單開啟時皆可見）。 |
| FR-002 | System MUST 以週一起算月格顯示選定月，格內為該日發生日對應的排程摘要（名稱＋金額）。 |
| FR-003 | System MUST 僅納入未刪除、未暫停、`rule_model === "v2"` 的規則發生日。 |
| FR-004 | System MUST 允許點格內排程以選取該規則進入編輯。 |
| FR-005 | System MUST 提供跨領域共用的月格殼（導覽＋週欄＋格），供排程與月度統計花銷日曆使用，且兩 feature 不得互相 import。 |
| FR-006 | System MUST 保持月度統計日曆的既有花銷篩選與呈現行為。 |

**Success**: SC-001 使用者可在排程空狀態 10 秒內看到當月至少一筆發生日（有資料時）。; SC-002 月度統計日曆回歸：既有單元測與手動路徑無行為回歸。; SC-003 花銷與排程日曆共用同一月格殼元件（程式碼審查可確認單一 shared UI）。

## Data Model

## ScheduleOccurrenceItem（視圖）
| 欄位 | 說明 |
|------|------|
| `ruleId` | ScheduleRule.id |
| `name` | 顯示名 |
| `kind` | 規則 kind |
| `amount` | 金額 |
| `currency` | 幣別 |
`Map<YYYY-MM-DD, ScheduleOccurrenceItem[]>` 由當月列舉產生。
無新持久化實體。

## API Contracts

### Contract: MonthCalendarGrid + schedule occurrences

## MonthCalendarGrid

```ts
type MonthCalendarGridProps = {
  yearMonth: string; // YYYY-MM
  onYearMonthChange: (next: string) => void;
  caption?: React.ReactNode;
  renderDayContent: (date: string) => React.ReactNode;
};
```

週一起算；紫系月導覽對齊月報。

## scheduleMonthOccurrences

輸入：`ScheduleRule[]`、`yearMonth`  
輸出：`Map<string, ScheduleOccurrenceItem[]>`  
過濾：`is_deleted !== 1`、`is_paused !== 1`、`rule_model === "v2"`  
範圍：`YYYY-MM-01` … 月末日呼叫 `enumerateOccurrences`。

## Architecture & ADR Link

Key decisions:
- **1. Shared 放置**: helpers → `shared/lib/monthCalendar.ts`；UI → `shared/ui/MonthCalendarGrid.tsx` - **Rationale**: FSD 禁止 feature 互引；兩消費者（month-report、manage-schedules） - **Alternatives**: entities/calendar — 無領域實體，過重
- **2. 發生日資料**: `enumerateOccurrences(rule, monthStart, monthEnd)`；過濾 `v2`、未刪、未暫停 - **Rationale**: 與補登引擎一致；規格要求格內發生日 - **Alternatives**: 只顯示 nextOccurrence — 不符合「每天格子」
- **3. 掛點**: `ScheduleWorkspace` 空狀態 CTA 下＋表單下；`onSelectSchedule` 由 Layout 注入 - **Rationale**: 對齊「新建排程下面」；表單開啟仍可對照月曆

Full decision record: [docs/adr/050-schedule-month-calendar.md](../docs/adr/050-schedule-month-calendar.md).
