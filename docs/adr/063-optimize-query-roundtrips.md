# ADR 063: Optimize query round-trips

**Date**: 2026-09-27
**Status**: Accepted

## Context

After 060 keyset/index work, hot paths still paid avoidable cost: `GET /api/sync` ran 25+ sequential D1 selects even when most tables were empty; MCP `getMonthStats` used `date LIKE`; `getPersonalSnapshot` awaited independent queries serially; year report ran `getMonthProjection` twelve times over the same tx list.

## Decision

1. **Batch probe on incremental sync**: When `since > 0` and not mid-table cursor (`!cursor || cursor.i === 0`), one `DB.batch` of `SELECT 1 … LIMIT 1` probes; skip full keyset pulls for empty tables. `since === 0` / mid-cursor skip probe.
2. **Month stats range predicates**: `date >= monthStart AND date < nextMonthStart` for index range scans.
3. **Parallel snapshot**: After rates load, `Promise.all` funding / positions / month stats / recent txs.
4. **`getYearProjections`**: Single O(N) bucket pass; `LedgerPanel` uses it. No schema or sync wire-format changes.

## Consequences

- **Positive**: Empty incremental sync ≈ 1–3 D1 round-trips; MCP and year UI cheaper with same numbers.
- **Negative**: Probe path is another branch to keep aligned with table inventory; must never diverge cursor/keyset contracts from 038/060.
