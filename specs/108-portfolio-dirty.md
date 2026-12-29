# 108 Portfolio dirty WS push

Living spec for AI context. ADR: [docs/adr/108-portfolio-dirty.md](../docs/adr/108-portfolio-dirty.md)

## Overview & Requirements

Add `portfolio_dirty` on the existing UserPresence WS channel so shared investment-book writes notify online members. Client debounce → direct invalidate（see [109](./109-ws-direct-invalidate.md)）. Stretch shared poll when WS is healthy even with portfolio co-edit needs.

| ID | Requirement |
|----|-------------|
| FR-001 | Protocol `{ type: "portfolio_dirty", bookIds, at }` on same `/api/ws` (server＋client parsers) |
| FR-002 | After portfolio sync push writes, fan-out to `portfolio_members` (best-effort) |
| FR-003 | Invite accept＋members mutate＋participants write notify for that book |
| FR-004 | Client parse → debounce → ~~`triggerSync("ledgers")`~~ **superseded by 109**: direct `applySyncInvalidate` (`ledgers`／`portfolio`) |
| FR-005 | `sharedPollIntervalMs` stretches when `wsConnected` even if `needsPortfolioPoll` |
| FR-006 | Notify failures must not fail originating HTTP／sync |
| FR-007 | Out of scope: `scope=portfolios`, watermark, personal WS, drop poll |

**Success**: Protocol／notify unit tests（SC-001／002）; sync dirty＋notify（SC-003）; client debounce path（SC-004）; poll stretch tests（SC-005）.

## Data Model

No D1 schema change. Fan-out from `portfolio_members.user_id`. Sync push context adds `dirtyBookIds`.

## API Contracts

WS server→client: `{ "type": "portfolio_dirty", "bookIds": ["…"], "at": number }`.

HTTP triggers (after D1 commit): sync portfolio entities; portfolio invite accept; members PATCH／DELETE; participants create／update／delete.

## Architecture & ADR Link

- Protocol: `functions/lib/ledgerPushProtocol.ts`＋`src/shared/sync/ledgerPushProtocol.ts`
- Notify: `functions/lib/portfolioNotify.ts`
- Push: `syncPush/portfolio.ts` `dirtyBookIds` → `sync.ts` notify
- Client: `ledgerPushWs.ts`、`useClientSyncRhythm.ts`、`syncScope.ts`

Full decision record: [docs/adr/108-portfolio-dirty.md](../docs/adr/108-portfolio-dirty.md).
