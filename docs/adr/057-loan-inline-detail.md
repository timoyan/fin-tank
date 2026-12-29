# ADR 057: loan-inline-detail

**Date**: 2026-09-27
**Status**: Accepted

## Context

Replace the loan-detail **dialog-as-primary** UX with an **inline master–detail** on `LoansPanel`: list selection drives on-page detail (summary + timeline) and existing `LoanManagePanel` (rate / prepay / delete). Keep `?loan=` as selection deep link (select + show inline; no modal required). Update `LoansPanel` tests accordingly.

## Decision

1. **Inline detail replaces dialog as primary** — Stop opening `LoanDetailDialog` on list click. Render detail (fields + timeline) inline below/with the selected loan alongside `LoanManagePanel`. Delete or stop mounting the dialog unless a rare fallback remains unused.

2. **Unify selection — `selectedId` ↔ `?loan=`** — Single selection source: URL `loan` param via `usePersonalLoanDetail` (or keep local state mirrored). List click sets `loan` id; deep link selects same id; clear param clears selection. Do not open a modal when param is set.

3. **Extract `LoanDetailView` from dialog body** — Move summary rows + timeline list into `LoanDetailView` used by the panel. Remove portal dialog shell.

4. **Layout = list → detail → manage (stacked)** — Match screenshot spirit: list on top, then selected loan’s detail + manage stacked (manage already titled「… · 管理」). Timeline under detail summary.

5. **Structure** — Stay in `features/manage-loans`; extract presentational detail view; panel owns selection sync with URL.

## Consequences

- **Positive**: Stop opening `LoanDetailDialog` on list click. Render detail (fields + timeline) inline below/with the selected loan alongside `LoanManagePanel`. Delete or stop mounting the dialog unless a rare fallback remains unused.
- **Negative**: Deferred follow-ups stay out of this ADR unless a later feature reopens them.
