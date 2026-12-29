# ADR 022: Tighten accounts layout

**Date**: 2026-09-27
**Status**: Accepted

## Context
After 021 collapsed forms, the 017 left/right split left an empty left column. Users still needed bank vs other regions without wasting horizontal space.

## Decision
1. Replace two-column forms|list with **in-page「銀行｜其他」segment** under a short intro; full-width list for the active segment.
2. Place「新增」on the **segment row** (bank menu vs other direct add); remove duplicate section H3 / 「銀行列表」labels.
3. Keep 021 `activeFormSlot` + dirty confirm when switching segments; form renders under segment row above list.
4. Default segment `'banks'` on every mount — Settings drawer unmounts accounts tab, so no URL/localStorage memory.
5. Segment chrome visually subordinate to settings tabs (no copy of `.settings-tabs`).

## Consequences
- **Positive**: Full-width list; no idle empty left column; same create/edit semantics.
- **Negative**: Managing「其他」requires one segment click; must not confuse with top settings tabs.
