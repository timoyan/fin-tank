# ADR 025: Fundrich NAV source

**Date**: 2026-09-27
**Status**: Accepted

## Context
Personal fund NAV used Eastspring (瀚亞) and ISIN-oriented flows. Product standardized on Fundrich (基富通) `GetFundDetail` by fundId, with shared same-day cache and removal of Eastspring.

## Decision
1. **Upstream**: Workers `fetchFundrichByFundId` → `POST …/GetFundDetail` with uppercase fundId; map `newPrice` / date / currency / `cName`.
2. **Provider**: Only `"fundrich"`; normalize legacy `"eastspring"` → unlinked (clear provider/code/`last_synced_nav_date`, keep price).
3. **Identity**: `normalizeFundrichFundId` → `^[A-Z0-9]{3,16}$`; store `data_source_code` as fundId (ISIN optional UI check only).
4. **Cache**: D1 `fundrich_nav_cache` keyed by fund_id; same Taipei calendar day → serve cache, no upstream; upsert on miss; isolate single-flight SHOULD.
5. **Link flow**: Fetch NAV first; currency must match instrument; set price + `last_synced_nav_date`; show source name in toast, never overwrite `instrument.name`. Keep 60s manual throttle, 24h background, pre-schedule sync.

## Consequences
- **Positive**: One provider; cross-user same-day cache cuts upstream load; Eastspring UI/proxy gone.
- **Negative**: Spec drafts that said「ISIN as primary key」are superseded by fundId; cross-isolate cold races may double-hit upstream.
