# ADR 059: schedule-inline-form

**Date**: 2026-09-27
**Status**: Accepted

## Context

簡化 `/schedule` 右欄：idle 時只顯示月曆，移除佔位文案與重複「＋新建排程」；新建僅由左側「新建」進入。將 `ScheduleCreateForm` 從 4-step wizard 改為**單頁四區** scroll 表單，儲存時一次驗證並 scroll 至第一個錯誤區。沿用既有 step 子元件作 section 內容；`ScheduleLayout`／`ScheduleWorkspace` 狀態機（creating／selected／rebuild）不變。

## Decision

1. **R1 — 現行右欄 empty 與新建入口** — 刪除 `ScheduleWorkspace` 中 `empty && (...)` 區塊（L199–207）；移除 `onStartCreate` prop 與 `ScheduleLayout` 傳入的右欄新建 handler。

2. **R2 — Wizard → 單頁分區** — `ScheduleCreateForm` 同時 mount 四個 `ScheduleCreate*Step`，以 `<section data-section="kind|amount|frequency|preview">` + 分區 `<h3>` 包裝；刪除 `formStep` UI 與 next/prev；`handleSave` 仍 `for (s=1..4) validateScheduleCreateStep`，第一個失敗 `scrollIntoView` 對應 section。

3. **R3 — 表單 + 月曆垂直堆疊** — 維持 `ScheduleWorkspace` return 順序：header → form（若 open）→ `ScheduleMonthCalendar`；idle 時僅 header（可選精簡）+ 月曆。

4. **R4 — Header 在 idle 時** — `empty` 時不渲染 workspace 標題列（`showBack || !empty` 已控制）；idle 右欄視覺上只有月曆 panel 內容。

5. **R5 — 測試策略** — 更新 `ScheduleWorkspace.test.tsx` — 新增 idle 無佔位／無右側新建；`ScheduleCreateForm.test.tsx` — 斷言無「下一步」、儲存缺欄 scroll（可 mock `scrollIntoView`）；保留 FR-001c 編輯預填、暫停保留、刪除 confirm。

6. **R6 — Mobile** — 不變 `ScheduleLayout` `showDetail` 條件；新建仍 `setCreating(true)` → detail 全屏；表單改單頁後窄螢幕更受益（少 step 切換）。

7. **Structure** — 不新增 slice；在 `manage-schedules` 內重構表單與 workspace empty 分支。

## Consequences

- **Positive**: 刪除 `ScheduleWorkspace` 中 `empty && (...)` 區塊（L199–207）；移除 `onStartCreate` prop 與 `ScheduleLayout` 傳入的右欄新建 handler。
- **Negative**: Deferred follow-ups stay out of this ADR unless a later feature reopens them.
