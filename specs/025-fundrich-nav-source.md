# 025 Fundrich NAV source

Living spec for AI context. ADR: [docs/adr/025-fundrich-nav-source.md](../docs/adr/025-fundrich-nav-source.md)

## Overview & Requirements

Personal fund NAV **only** via Fundrich fundId; Eastspring removed; same-day D1 cache; link requires successful fetch + currency match.

| ID | Requirement |
|----|-------------|
| FR-001* | Link via Fundrich fundId (uppercase); query must succeed before save; currency match; write NAV on link; never overwrite name |
| FR-002–002a | Fundrich only; auto-unlink Eastspring; keep price/history |
| FR-003–011 | Manual sync; fail keeps price; 60s throttle; 24h/pre-schedule; freshness label; unlink; funds only; show source name on success |
| FR-012–016 | Uppercase normalize; shared cache one row/fundId; same-day cache hit skips upstream; upsert on fetch; isolate single-flight |

\*Living truth = plan/research fundId (not legacy ISIN-as-code wording in early FR drafts).

## Data Model

- Instrument: `data_source_provider` ∈ {`fundrich`, null}; `data_source_code` = uppercase fundId
- D1 `fundrich_nav_cache`: fund_id PK, nav, nav_date, currency, fund_name, fetched_on (Taipei day), updated_at

## Contracts

`GET /api/fund-nav?provider=fundrich&code=…` — normalize → cache → optional upstream → validate currency.

## Architecture

- Workers Fundrich client + cache table; UI single Fundrich source in personal portfolio
- See ADR
