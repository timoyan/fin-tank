# 053 月格 hover 浮起與長高

Living spec for AI context. ADR: [docs/adr/053-calendar-cell-hover.md](../docs/adr/053-calendar-cell-hover.md)

## Overview & Requirements

在 `MonthCalendarGrid` 為本月日格加入 pointer hover：浮起（z-index＋陰影），若內容溢出預設 `cellMaxHeight` 則暫時解除／放寬高度上限以露出列；leave 恢復。格位用外層佔位避免永久撐壞 grid。觸控／未 hover 維持格內捲動。

| ID | Requirement |
|----|-------------|
| FR-001 | System MUST 在指標進入**本月**日格時，提供可見的浮起回饋（層級與陰影／邊框等，使該格明顯疊在鄰格之上）。 |
| FR-002 | System MUST 在指標進入本月日格且該格內容超出預設可見高度時，暫時提高該格可用高度，使已渲染列可在不依賴預設上限內捲動的情況下讀完；若內容極多，MAY 在展開態保留上限並允許展開態內捲動。 |
| FR-003 | System MUST 在指標離開該格後恢復預設高度上限與非浮起外觀。 |
| FR-004 | System MUST 將此行為實作於共用月格殼，使月度統計日曆與排程月曆行為一致。 |
| FR-005 | System MUST 在未 hover 時維持既有預設格高上限與格內可捲行為（049／050）。 |
| FR-006 | System MUST NOT 對非本月佔位格做內容展開長高。 |
| FR-007 | System MUST NOT 因本 feature 改變日曆資料口徑、金額色慣例（052）、或格內編輯能力。 |

**Success**: SC-001 審查者可在 10 秒內對一個「原本需捲」的本月格完成：hover → 讀完可見列 → 移出恢復。; SC-002 月度統計與排程月曆在同一操作下行為一致（皆浮起；需捲則長高）。; SC-003 未 hover 時，多筆日本月格仍可僅靠格內捲動讀完（不依賴 hover）。

## Data Model

無持久化實體。
## UI state（暫存）
| State | Meaning |
|-------|---------|
| Hovered in-month cell key | 目前浮起／可能展開的本月格 |
| Overflow on hover | 該格內容是否曾超出預設可視高度 |
不寫入 store／D1。

## API Contracts

### Contract: MonthCalendarGrid hover expand

**Feature**: 053-calendar-cell-hover  
**Component**: `MonthCalendarGrid`

## Behavior

| Condition | Behavior |
|-----------|----------|
| No hover | **All** day cells (in-month with/without content, out-of-month pads) share the **same fixed height** (`cellMaxHeight`, default 160). Content that does not fit scrolls inside the cell. |
| Pointer enters in-month cell | Float via portal (`position: fixed`, z-index above report dialog). Always grow height (`height: auto`) and pass `revealFullText: true` so labels／notes wrap and show **full text** (no ellipsis). Floated panel **keeps the same width** as the grid cell. |
| Pointer leaves | Restore fixed resting height; clear float. |
| Out-of-month pad | No float expand. |

## Props

Existing props unchanged. Resting uniform height uses `max(cellMinHeight, cellMaxHeight)` (defaults both 160).

## Out of scope

- Tap-to-pin, keyboard expand parity
- Changing spend/schedule row markup or amount colors
- Different resting heights for “busy” vs empty days

## Architecture & ADR Link

Key decisions:
- **1. 展開是否撐開 CSS grid row**: 外層格位固定佔位（minHeight＝預設格高）；內層在 hover 時 `position: absolute`＋提高 `z-index` 浮起展開，避免永久拉高整列 grid。 - **Rationale**: Spec 要求移出後版面恢復、不永久撐壞格網。 - **Alternatives considered**: 僅提高 `max-height` 留在 flow——會撐高整列，鄰格空白變高，體驗差。
- **2. 「有 scroll 才長高」**: 未 hover 時 `gridAutoRows` 固定為同一 `cellHeight`（預設 160），有內容／無內容／佔位格同高；僅 hover 浮起，有溢出才 `height: auto` 顯示全內容（不再用 360 截斷）。 - **Rationale**: 使用者明確要求正常態等高；浮起才長高且要全內容。 - **Alternatives considered**: `minmax(88, 1fr)` 讓列被內容或剩餘空間拉高——會造成「忙日／空日」或列間高度不一致感。
- **3. 觸控**: 僅 pointer hover（`onMouseEnter`／`Leave` 或 `:hover`＋JS 測溢出）；不新增 tap-to-pin。未 hover 維持 overflow 捲動。 - **Rationale**: FR／US3；實作簡單。 - **Alternatives considered**: 長按釘住——超出 v1。

Full decision record: [docs/adr/053-calendar-cell-hover.md](../docs/adr/053-calendar-cell-hover.md).
