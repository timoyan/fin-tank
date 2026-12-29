# ADR 037: Remove liabilities from net worth

**Date**: 2026-09-27
**Status**: Accepted

## Context
Dashboard「淨資產」subtracted credit-card (liability) balances and showed a liabilities column, which conflicted with product intent (assets + holdings; loans already out of NW).

## Decision
1. `getTanksNetWorthTwd` sums **assets only** — stop adding/subtracting liability portion.
2. Remove liabilities summary column / `totalLiabilities` plumbing from net-worth card UI; clarify copy that NW excludes liabilities.
3. Also tighten bank-section crowding: compact visible「繳費」「紀錄」actions and denser account card list (same feature ship).

## Consequences
- **Positive**: NW matches 「assets + holdings」mental model; less summary clutter.
- **Negative**: Users who mentally netted cards against assets must relearn; card debt still exists on tanks.
