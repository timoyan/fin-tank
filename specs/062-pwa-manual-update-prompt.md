# 062 PWA manual update prompt

Living spec for AI context. ADR: [docs/adr/062-pwa-manual-update-prompt.md](../docs/adr/062-pwa-manual-update-prompt.md)

## Overview & Requirements

Switch from auto-update SW takeover to a header prompt so users control when the new build activates.

| ID | Requirement |
|----|-------------|
| FR-001 | VitePWA `registerType: "prompt"` |
| FR-002 | SW only `skipWaiting` on `SKIP_WAITING` message |
| FR-003 | `pwaUpdate` exposes `needRefresh` + `updateServiceWorker()` |
| FR-004 | Header CTA beside 「Fin Tank」 when refresh needed |
| FR-005 | Desktop + mobile styles via `--ft-*` |
| FR-006 | visibility / online / periodic poll for updates |

**Out of scope**: force-update policy; custom update toast elsewhere.

## Data Model

No schema changes.

## Contracts

Client ↔ SW message `{ type: "SKIP_WAITING" }` only.

## Architecture

`vite.config.ts`, `sw.ts`, `shared/lib/pwa/pwaUpdate.ts`, `AppHeader`, `main.tsx` registration. See ADR.
