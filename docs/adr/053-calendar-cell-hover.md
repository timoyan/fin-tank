# ADR 053: 月格 hover 浮起與長高

**Date**: 2026-09-27
**Status**: Accepted

## Context

在 `MonthCalendarGrid` 為本月日格加入 pointer hover：浮起（z-index＋陰影），若內容溢出預設 `cellMaxHeight` 則暫時解除／放寬高度上限以露出列；leave 恢復。格位用外層佔位避免永久撐壞 grid。觸控／未 hover 維持格內捲動。

## Decision

1. **1. 展開是否撐開 CSS grid row** — 外層格位固定佔位（minHeight＝預設格高）；內層在 hover 時 `position: absolute`＋提高 `z-index` 浮起展開，避免永久拉高整列 grid。 - **Rationale**: Spec 要求移出後版面恢復、不永久撐壞格網。 - **Alternatives considered**: 僅提高 `max-height` 留在 flow——會撐高整列，鄰格空白變高，體驗差。

2. **2. 「有 scroll 才長高」** — 未 hover 時 `gridAutoRows` 固定為同一 `cellHeight`（預設 160），有內容／無內容／佔位格同高；僅 hover 浮起，有溢出才 `height: auto` 顯示全內容（不再用 360 截斷）。 - **Rationale**: 使用者明確要求正常態等高；浮起才長高且要全內容。 - **Alternatives considered**: `minmax(88, 1fr)` 讓列被內容或剩餘空間拉高——會造成「忙日／空日」或列間高度不一致感。

3. **3. 觸控** — 僅 pointer hover（`onMouseEnter`／`Leave` 或 `:hover`＋JS 測溢出）；不新增 tap-to-pin。未 hover 維持 overflow 捲動。 - **Rationale**: FR／US3；實作簡單。 - **Alternatives considered**: 長按釘住——超出 v1。

## Consequences

- **Positive**: 外層格位固定佔位（minHeight＝預設格高）；內層在 hover 時 `position: absolute`＋提高 `z-index` 浮起展開，避免永久拉高整列 grid。 - **Rationale**: Spec 要求移出後版面恢復、不永久撐壞格網。 - **Alternatives considered**: 僅提高 `max-height` 留在 flow——會撐高整列，鄰格空白變高，體驗差。
- **Negative**: Items explicitly deferred in plan/research remain out of scope.
