# 065 Mobile invest & bank cards

Living spec for AI context. ADR: [docs/adr/065-mobile-invest-bank-cards.md](../docs/adr/065-mobile-invest-bank-cards.md)

## Overview & Requirements

Mirror 064’s single-month card pattern for personal invest spend and bank bill-pay month stats under 768px.

| ID | Requirement |
|----|-------------|
| FR-001 | Mobile invest → `MobileInvestCards`; desktop table stays |
| FR-002 | Mobile bank → `MobileBankCards`; desktop stays |
| FR-003 | Scrollable month tabs with center-on-select |
| FR-004 | Invest summary by currency |
| FR-005 | Per-instrument cards + hide-zero (default on) |
| FR-006 | Bank total summary card |
| FR-007 | Per-bank cards + hide-zero |
| FR-008 | `--ft-*` / glass-panel / touch targets |

**Out of scope**: shared portfolio month PnL (075); changing calc rules.

## Data Model

No schema changes.

## Contracts

UI only.

## Architecture

Month-report invest/bank sections branch on viewport. See ADR.
