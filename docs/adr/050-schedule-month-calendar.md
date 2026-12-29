# ADR 050: 可重用月曆與排程發生日檢視

**Date**: 2026-09-27
**Status**: Accepted

## Context

抽出與領域無關的月格 helpers／UI 到 `shared`；月度統計 `SpendCalendarGrid` 改用 shared 殼；排程右側在新建 CTA／表單下方掛 `ScheduleMonthCalendar`，以 `enumerateOccurrences` 展開 v2 未暫停規則發生日。

## Decision

1. **1. Shared 放置** — helpers → `shared/lib/monthCalendar.ts`；UI → `shared/ui/MonthCalendarGrid.tsx` - **Rationale**: FSD 禁止 feature 互引；兩消費者（month-report、manage-schedules） - **Alternatives**: entities/calendar — 無領域實體，過重

2. **2. 發生日資料** — `enumerateOccurrences(rule, monthStart, monthEnd)`；過濾 `v2`、未刪、未暫停 - **Rationale**: 與補登引擎一致；規格要求格內發生日 - **Alternatives**: 只顯示 nextOccurrence — 不符合「每天格子」

3. **3. 掛點** — `ScheduleWorkspace` 空狀態 CTA 下＋表單下；`onSelectSchedule` 由 Layout 注入 - **Rationale**: 對齊「新建排程下面」；表單開啟仍可對照月曆

## Consequences

- **Positive**: helpers → `shared/lib/monthCalendar.ts`；UI → `shared/ui/MonthCalendarGrid.tsx` - **Rationale**: FSD 禁止 feature 互引；兩消費者（month-report、manage-schedules） - **Alternatives**: entities/calendar — 無領域實體，過重
- **Negative**: Deferred follow-ups stay out of this ADR unless a later feature reopens them.
