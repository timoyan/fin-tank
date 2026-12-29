# 035 Codebase optimizations

Living spec for AI context. ADR: [docs/adr/035-codebase-optimizations.md](../docs/adr/035-codebase-optimizations.md)

## Overview & Requirements

Route-level and bank-statement drawer code-splitting to shrink entry JS.

| ID | Requirement |
|----|-------------|
| FR-001 | Lazy route pages in `App.tsx` + Suspense |
| FR-002 | Lazy `BankStatementParseDrawer` (isolates pdfjs) |

## Data Model

None.

## Contracts

None.

## Architecture

- `App.tsx` lazy routes; `TransactionListPanel` lazy drawer
- See ADR
