# ADR 021: Compact accounts forms

**Date**: 2026-09-27
**Status**: Accepted

## Context
On MacBook-class heights,「管理設定 → 帳戶」left column always stacked three full create forms (bank / child / other), forcing vertical scroll before users could even find「新增」. Moving buttons alone was not enough.

## Decision
1. **Progressive disclosure**: Default browse state shows section title rows + add entry only; full forms expand on demand under the owning section header.
2. **Single form slot**: `FundingManager` owns `activeFormSlot: null | 'bank' | 'child' | 'other'` across Banks/Other panels — at most one expanded form.
3. **Bank add menu**: One「新增」→ menu「銀行」|「帳號／信用卡」(disabled when no banks); `SectionAddMenu` mirrors `RowOverflowMenu` (Esc / outside click).
4. **Cancel + dirty**: Every expanded form has「取消」; dirty uses baseline snapshot + `window.confirm` before cancel/slot switch; save success clears slot.
5. **Intro**: One-line short tip by default; full copy behind expand/`details`. No funding model, list「編輯／⋯」, or drawer width changes.

## Consequences
- **Positive**: Laptop left column browse state fits without scroll; create/edit parity preserved via expand-on-demand.
- **Negative**: Extra click to open create forms; RTL must open menus before asserting fields.
