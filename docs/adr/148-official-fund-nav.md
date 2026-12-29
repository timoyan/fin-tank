# ADR 148: Official Open Data fund NAV sources (SITCA + TDCC)

## Status
Accepted (supersedes [ADR 025](025-fundrich-nav-source.md))

## Context
Previously, personal mutual fund NAV syncing used FundRich's unofficial frontend API (`apis.fundrich.com.tw/FRSDataCenter/GetFundDetail`). To rely solely on legal, zero-key official open data (OGDL) sources for both domestic and offshore mutual funds, we switched cleanly to SITCA and TDCC OpenAPI.

## Decision
1. **Domestic funds (`sitca_fund`)**: Fetch `https://www.sitca.org.tw/MemberK0000/F/03/nav.csv` (UTF-8 CSV, BOM-stripped, quoted fields handled). Canonical key is globally unique `基金統編` (fallback `受益憑證代號`), with `altCodes` containing `受益憑證代號` when distinct. Per-company `基金代號` (e.g. `DDO03`) collides across fund houses and is excluded from lookup keys.
2. **Offshore funds (`tdcc_fund`)**: Fetch `https://openapi.tdcc.com.tw/v1/opendata/3-4` (JSON array, BOM-stripped object keys such as `"\ufeff基金代碼"`). Deduplicate by `ISINCODE` (fallback `基金代碼`), keeping the row with the latest `日期`.
3. **Caching & Search**: Cache slimmed `OfficialFundCatalogEntry[]` catalogs per Taipei day in isolate memory + guarded Cloudflare `caches.default` with single-flight coalescing. Reuse existing D1 `market_price_cache` for per-instrument daily quotes across all four providers (`sitca_fund`, `tdcc_fund`, `tw_stock`, `us_stock`), returning the cached row's actual `currency`. Expose authenticated `GET /api/fund-search` for keyword lookup by fund name or code.
4. **Migration**: Legacy `fundrich` links auto-unlink on `normalizeInstrument` and `/api/sync` push while preserving `last_price` and `last_price_at` (same precedent as legacy `eastspring`). No D1 schema migration is needed; `fundrich_nav_cache` remains untouched in `sql/schema.sql` for backwards compatibility.

## Update Cadence & Triggers

### Upstream Official Release Cadence
- **Domestic funds (`sitca_fund`)**: Updated on Taiwan business days (equity funds typically evening/next day; funds investing overseas are typically **T+1**).
- **Offshore funds (`tdcc_fund`)**: Updated on business days; due to cross-timezone reporting, NAV dates are typically **T+1 to T+2**.
- Weekends and public holidays retain the previous business day's NAV.

### Frontend Trigger Timing
1. **Auto-sync on portfolio open/switch**: Checks `last_synced_nav_date` anchored at `00:00` `Asia/Taipei`; if older than **24 hours** (or never synced), syncs in the background. **Hidden instruments are skipped.**
2. **Due `invest_buy` schedule pre-sync**: Attempts to refresh linked prices before back-filling due periodic investment units.
3. **Manual sync**: Clicking「立即同步」in the「資料來源」dialog or「一鍵同步」in the personal portfolio header (both with 60s cooldown;「一鍵同步」syncs all visible linked instruments including fresh ones while skipping hidden ones).

All sync paths verify that the returned `currency` matches `instrument.currency` before updating `last_price`. Timeouts or upstream errors safely leave the existing price unchanged.

### Backend 3-Layer Cache
1. **D1 day-cache (`market_price_cache`)**: Keyed by `(provider, code)` and `Asia/Taipei` calendar day; same-day repeat lookups return cached rows without hitting upstream.
2. **Catalog cache (isolate memory + guarded Cloudflare `caches.default`, path `v2`, 12h TTL)**: Shares the slimmed parsed catalog across fund lookups and keyword searches without re-downloading the full ~8.2 MB TDCC JSON on each request.
3. **Single-flight coalescing**: Concurrent misses for the same provider/day share one upstream fetch.

## Reference & Lookup Links
- **Domestic funds (SITCA CSV, look up `基金統編`)**: <https://www.sitca.org.tw/MemberK0000/F/03/nav.csv>
- **data.gov.tw dataset #11109**: <https://data.gov.tw/dataset/11109>
- **Offshore funds (TDCC OpenAPI `3-4`, look up `ISINCODE`)**: <https://openapi.tdcc.com.tw/v1/opendata/3-4>
- **TDCC OpenAPI docs**: <https://openapi.tdcc.com.tw/tdcc-opendata-api-docs>
- **FundClear (基金資訊觀測站 — fund renames, history, dividends, ISIN lookup)**: <https://www.fundclear.com.tw/>
