# 059 schedule-inline-form

Living spec for AI context. ADR: [docs/adr/059-schedule-inline-form.md](../docs/adr/059-schedule-inline-form.md)

## Overview & Requirements

簡化 `/schedule` 右欄：idle 時只顯示月曆，移除佔位文案與重複「＋新建排程」；新建僅由左側「新建」進入。將 `ScheduleCreateForm` 從 4-step wizard 改為**單頁四區** scroll 表單，儲存時一次驗證並 scroll 至第一個錯誤區。沿用既有 step 子元件作 section 內容；`ScheduleLayout`／`ScheduleWorkspace` 狀態機（creating／selected／rebuild）不變。

| ID | Requirement |
|----|-------------|
| FR-001 | 右側工作區在 idle（未選取、非新建、非重建）時 MUST 在**外層 `glass-panel` 容器內**只渲染 `ScheduleMonthCalendar`（撐滿可用高度）；MUST NOT 渲染 workspace 標題列（`h2` 編輯/新增/排程）、`ScheduleCreateForm`、佔位文案「請從左側選擇一條排程，或新建規則」或「＋新建排程」按鈕。 |
| FR-002 | 新建 MUST 僅由左側 `ScheduleRulesPanel`「新建」觸發；`ScheduleWorkspace` MUST NOT 再暴露 `onStartCreate` 給右欄 CTA（prop 可移除或 dead）。 |
| FR-003 | 點列表 v2 項或月曆項 MUST 開啟**預填編輯**表單；點「新建」MUST 開啟**空白新建**表單；兩者標題分別為「編輯排程／新增排程／重建為新規則」。月曆發生日 chip 的 click MUST 觸發與列表選取相同的編輯開啟路徑（經 `ScheduleLayout.onSelectSchedule`）。 |
| FR-004 | 表單 MUST 改為**單頁分區**呈現（四個邏輯區：種類、金額與帳戶、週期、起迄與預覽）；MUST NOT 使用 step wizard UI（step chips、「上一步／下一步」）。 |
| FR-005 | 「儲存排程」MUST 執行與現行等價的全欄位驗證（`validateScheduleCreateStep` 1–4）；失敗 MUST 顯示第一個錯誤並 scroll 至對應分區（`data-section` 或 ref）。 |
| FR-006 | 編輯態 MUST 保留暫停／恢復、刪除（含 confirm）、清除選取；新建態 MUST 保留取消；刪除二次確認行為不變（006）。 |
| FR-007 | 手機 `ScheduleLayout` list→detail 行為 MUST 不 regression；`showBack` 返回列表仍可用。 |
| FR-008 | 不改變 `ScheduleRule` 領域模型、sync、補登邏輯；僅 UI／表單呈現與工作區空狀態。 |
| FR-009 | 左側 v2「啟用中」列表 MUST 依 `nextOccurrence(rule, today)` **升冪**排序（最近發生日在上）；無後續期次者排最後；同日期再依名稱 `localeCompare('zh-Hant')`。 |

**Success**: SC-001 使用者從進入 `/schedule` 到開始填新建表單 ≤ **2 次點擊**（導覽進頁 + 左側「新建」），且右欄無多餘 CTA。; SC-002 編輯既有排程時，使用者**無需**點「下一步」即可在同一 scroll 內看到全部四個分區（抽樣 3 種 kind：cash／transfer／invest_buy）。; SC-003 現有 `ScheduleWorkspace.test.tsx`、`ScheduleCreateForm.test.tsx`、`ScheduleRulesPanel.test.tsx` 更新後全綠；新增／更新案例覆蓋 idle 右欄、無 wizard 按鈕、儲存 scroll-on-error。; SC-004 006 spec 中 FR-001c（選中即編輯）、刪除 confirm、暫停保留等行為在 manual quickstart 抽樣中仍成立。

## Data Model

**Date**: 2026-08-27
本 feature **不新增**持久化實體；僅 UI 狀態與表單呈現。
## UI State（ScheduleLayout）
| 欄位 | 型別 | 說明 |
|------|------|------|
| `selectedId` | `string \| null` | 選中的 v2 排程 id |
| `creating` | `boolean` | 左側「新建」觸發 |
| `rebuildFromId` | `string \| null` | legacy 重建來源 id |
**Derived workspace mode**:
| Mode | 條件 | 右欄內容 |
|------|------|----------|
| `idle` | `!creating && !selectedId && !rebuildFromId` | 月曆 only（撐滿高度） |
| `creating` | `creating` | 空白表單 only（無月曆） |
| `editing` | `selectedId` | 預填表單 + 暫停/刪除（無月曆） |
| `rebuilding` | `rebuildFromId` | 預填（legacy）表單 only（無月曆） |
## Left panel list order
| 區塊 | 排序 |
|------|------|
| v2「啟用中」 | `nextOccurrence(rule, today)` 升冪；無 next 排最後；同日期依名稱 |
| legacy 對照 | 維持 store 順序（未變） |
## Form Section Map（原 wizard step）
| Section id | 原 step | 子元件 | 驗證 step |
|------------|---------|--------|-----------|
| `kind` | 1 | `ScheduleCreateKindStep` | 1 |
| `amount` | 2 | `ScheduleCreateAmountStep` | 2 |
| `frequency` | 3 | `ScheduleCreateFrequencyStep` | 3 |
| `preview` | 4 | `ScheduleCreatePreviewStep` | 4 |
## ScheduleRule（不變）
沿用 `@/entities/schedule` / `normalizeSchedule`；save payload 與 `ScheduleCreateForm.handleSave` 現行邏輯一致。
## Removed Props / UI
- `ScheduleWorkspace.onStartCreate` — 移除右欄新建 CTA 後不再需要
- `ScheduleCreateForm.formStep` — UI state 移除；可保留內部 `firstErrorSection` 供 scroll

## API Contracts

### Contract: Schedule Create Form Layout

**Feature**: `059-schedule-inline-form`  
**Component**: `ScheduleCreateForm`

## Structure

Single `<form>` with four stacked sections:

```tsx
<form data-testid="schedule-edit-form">
  <section data-section="kind" data-testid="schedule-section-kind">
    <h3>種類</h3>
    <ScheduleCreateKindStep ... />
  </section>
  <section data-section="amount" data-testid="schedule-section-amount">
    <h3>金額與帳戶</h3>
    <ScheduleCreateAmountStep ... />
  </section>
  <section data-section="frequency" data-testid="schedule-section-frequency">
    <h3>週期</h3>
    <ScheduleCreateFrequencyStep ... />
  </section>
  <section data-section="preview" data-testid="schedule-section-preview">
    <h3>起迄與預覽</h3>
    <ScheduleCreatePreviewStep ... />
  </section>
  {formError && <p role="alert">...</p>}
  <div className="settings-form-actions">
    <button type="submit">儲存排程</button>
    <button type="button">取消</button>
  </div>
</form>
```

## MUST NOT appear

- Step chip row (`1. 種類` … `4. 起迄／預覽`) with active step styling
- Buttons: 「上一步」「下一步」
- Conditional render `{formStep === n && ...}` hiding sections

## Validation on submit

1. Loop `s = 1..4`: `validateScheduleCreateStep(s, input)`
2. On first error:
   - `setFormError(err)`

### Contract: Schedule Workspace Layout

**Feature**: `059-schedule-inline-form`  
**Consumers**: `ScheduleLayout`, `ScheduleWorkspace`, `ScheduleRulesPanel`

## Desktop grid

```
┌─────────────────────┬──────────────────────────────────┐
│ ScheduleRulesPanel  │ ScheduleWorkspace                │
│ [排程] [新建]       │                                  │
│ 列表（依下期升冪）  │  idle: ScheduleMonthCalendar     │
│                     │        (full height)             │
│                     │  form open: header + form only   │
│                     │  (calendar hidden)               │
└─────────────────────┴──────────────────────────────────┘
```

## Mode: idle

- **Right column MUST render**: `ScheduleMonthCalendar` only (inside glass panel); calendar MUST fill available panel height (`fillAvailableHeight`).
- **Caption**: 「顯示進行中的排程日期 · 點選項目可編輯」
- **Outer chrome allowed in idle**: the right column MAY keep the existing `glass-panel` wrapper (`ScheduleWorkspace` root div) for grid alignment; that wrapper is **not** considered extra idle content.
- **Inner content in idle**: only `ScheduleMonthCalendar` (no header row, no form, no placeholder).
- **Right column MUST NOT render**:
  - Text: 「請從左側選擇一條排程，或新建規則」
  - Button: 「＋新建排程」
  - `ScheduleCreateForm`
  - Workspace title row (no `h2` 排程/編輯/新增)

## Mode: creating

- Trigger: left panel `onCreateNew()` only.
- Title: 「新增排程」
- Form: empty defaults
- List: `creating` hint 「正在新建…」
- No 暫停/刪除
- **MUST NOT** render `ScheduleMonthCalendar`

## Mode: editing

- Trigger: list select or calendar `onSelectSchedule` (from idle only)
- Title: 「編輯排程」
- Form: `initialRule` prefilled
- Actions: 暫停/恢復、刪除（confirm）、清除選取
- **MUST NOT** render `ScheduleMonthCalendar`

## Architecture & ADR Link

不新增 slice；在 `manage-schedules` 內重構表單與 workspace empty 分支。

Key decisions:
- **R1 — 現行右欄 empty 與新建入口**: 刪除 `ScheduleWorkspace` 中 `empty && (...)` 區塊（L199–207）；移除 `onStartCreate` prop 與 `ScheduleLayout` 傳入的右欄新建 handler。
- **R2 — Wizard → 單頁分區**: `ScheduleCreateForm` 同時 mount 四個 `ScheduleCreate*Step`，以 `<section data-section="kind|amount|frequency|preview">` + 分區 `<h3>` 包裝；刪除 `formStep` UI 與 next/prev；`handleSave` 仍 `for (s=1..4) validateScheduleCreateStep`，第一個失敗 `scrollIntoView` 對應 section。
- **R3 — 表單 + 月曆垂直堆疊**: 維持 `ScheduleWorkspace` return 順序：header → form（若 open）→ `ScheduleMonthCalendar`；idle 時僅 header（可選精簡）+ 月曆。
- **R4 — Header 在 idle 時**: `empty` 時不渲染 workspace 標題列（`showBack || !empty` 已控制）；idle 右欄視覺上只有月曆 panel 內容。
- **R5 — 測試策略**: 更新 `ScheduleWorkspace.test.tsx` — 新增 idle 無佔位／無右側新建；`ScheduleCreateForm.test.tsx` — 斷言無「下一步」、儲存缺欄 scroll（可 mock `scrollIntoView`）；保留 FR-001c 編輯預填、暫停保留、刪除 confirm。
- **R6 — Mobile**: 不變 `ScheduleLayout` `showDetail` 條件；新建仍 `setCreating(true)` → detail 全屏；表單改單頁後窄螢幕更受益（少 step 切換）。

Full decision record: [docs/adr/059-schedule-inline-form.md](../docs/adr/059-schedule-inline-form.md).
