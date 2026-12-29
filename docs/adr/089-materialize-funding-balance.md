# ADR 089: Materialize funding location balances

**Date**: 2026-09-23  
**Status**: Accepted  

## Context

Net worth tank figures and account-row balances were projected by scanning every personal transaction (plus bank bill payments) on each read. As ledgers grew, that became an O(N) cost for a number that changes only on write. `funding_locations.balance` already existed in schema and sync payloads but was not maintained or trusted for UI.

## Decision

1. **Reuse `funding_locations.balance`** as the materialized native-currency water level. No new table.
2. **Read path**: `getTanksWithBalances` mirrors stored balances into Tank shapes for dashboard / personal net-worth tanks. It must not scan the full transaction list.
3. **Write path**: After any local change that affects water levels (cash txs, transfers, bill payments, portfolio cash legs, loan prepays), rebuild all active funding balances from the ledger projection (`projectTanksWithBalancesFromLedger`), bump `updated_at` on changed rows, then sync-on-write.
4. **Heal**: After a personal-scope sync, if active balances are all zero but balance-affecting events exist, rebuild once and push. Force local resync rebuilds after full pull then pushes.
5. **Server**: MCP / native `listFundingLocations` reads the column; it must not SELECT all user transactions to project balances.

## Consequences

- **Positive**: Everyday net-worth tank and account UI are O(accounts). Ledger projection remains for rebuild and tests. Sync protocol unchanged (LWW on funding rows).
- **Negative**: Writes still O(N) full rebuild (acceptable for personal ledgers; delta accounting deferred). Until heal/push, remote/MCP may briefly show zero balances. Personal portfolio market value and shared-book equity stay client-side over full local detail (out of scope).
