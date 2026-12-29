# 066 React 19 modernization

Living spec for AI context. ADR: [docs/adr/066-react-19-modernization.md](../docs/adr/066-react-19-modernization.md)

## Overview & Requirements

Adopt React 19 idioms for refs, context, async forms, and document metadata without breaking PWA/Panda/tests.

| ID | Requirement |
|----|-------------|
| FR-001 | Direct `ref` props (no `forwardRef`) on modernized surfaces |
| FR-002 | `<Context value>` not `.Provider` |
| FR-003 | Auth / OAuth forms use action-driven state |
| FR-004 | Submit controls track action pending |
| FR-005 | Native title/meta in route trees |
| FR-006 | Immediate feedback on destructive/optimistic actions |
| FR-007 | Build supports modern tooling; Compiler phased |
| FR-008 | Backward-compatible with tests / mobile / tokens |

**Out of scope**: full Compiler force-enable; rewriting unrelated UI.

## Data Model

No schema changes. Pattern contract: `contracts/react-19-patterns.md`.

## Contracts

Internal React patterns only — no HTTP API change.

## Architecture

Touch auth pages, OAuth consent, shared UI primitives, Vite pipeline. See ADR.
