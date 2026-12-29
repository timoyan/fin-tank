# 057 loan-inline-detail

Living spec for AI context. ADR: [docs/adr/057-loan-inline-detail.md](../docs/adr/057-loan-inline-detail.md)

## Overview & Requirements

Replace the loan-detail **dialog-as-primary** UX with an **inline master–detail** on `LoansPanel`: list selection drives on-page detail (summary + timeline) and existing `LoanManagePanel` (rate / prepay / delete). Keep `?loan=` as selection deep link (select + show inline; no modal required). Update `LoansPanel` tests accordingly.

| ID | Requirement |
|----|-------------|
| FR-001 | Selecting an open loan from the loans list MUST open a loan-management surface (dialog/workspace) that shows that loan’s detail and management controls, **without expanding the main loans list height**. |
| FR-002 | Inside that surface, changing selection among open loans MUST update the detail and management content in place (no close-then-reopen cycle to switch loans). |
| FR-003 | The detail pane MUST include the key loan attributes users rely on today in the detail view (at minimum: identity/kind, balances/principal/payment, rate, term/dates, grace, payment day, debit account, related categories as currently shown). |
| FR-004 | For a selected open loan, users MUST be able to adjust rate, prepay, and delete from the management pane of the same surface. |
| FR-005 | The selected loan’s activity timeline MUST be visible in the detail pane (same surface as edit controls). |
| FR-006 | The workspace MUST show an open-loan list on one side (or stacked on narrow viewports) with the clicked/selected loan highlighted, and detail + edit on the other side. |
| FR-007 | URL deep links that identify a loan MUST open that loan’s workspace on the loans tab. |
| FR-008 | Closing the workspace (clearing the loan URL state / back navigation) MUST leave the user in the personal loans area with the compact list restored. |
| FR-009 | Create-loan and empty-state behaviors MUST remain available; list filters for open vs paid-off MUST not lose existing information architecture without a documented replacement. |
| FR-010 | Visual presentation MUST follow the product design system (ocean-glass tokens); selected list row in the workspace MUST be visually distinct. |

**Success**: SC-001 Users can switch between two open loans and complete a view of each loan’s detail in under 5 seconds without closing a dialog.; SC-002 100% of open-loan rate adjust / prepay / delete actions available today remain available from the on-page management area for a selected loan.; SC-003 For loans with history, timeline rows remain visible after the dialog-centric flow is removed or demoted (no loss of 016 history content).; SC-004 Deep-linking to a loan still lands on that loan’s detail/edit context on first load in ≥95% of valid-id cases in manual/automated checks.; SC-005 On a narrow viewport, users can select a loan and reach rate-adjust or prepay controls without opening a modal.

## Data Model

No new persisted entities. Selection is UI/URL state.
## LoanSelection (client)
| Field | Source | Notes |
|-------|--------|--------|
| `loanId` | `?loan=` query (nuqs) | null = none selected |
| Selected `Loan` | `loans.find(id)` | open loans editable; missing id → clear |
## LoanDetailView (presentation)
Uses existing `Loan`, `LoanRatePeriod[]`, funding, categories, `listLoanDetailTimeline` rows — unchanged domain shapes from 016.
## Relationships
```text
LoansPanel
  ├── list(open loans) → set loanId
  ├── LoanDetailView(loanId)     # summary + timeline
  └── LoanManagePanel(loanId)    # rate / prepay / delete
```

## API Contracts

### Contract: loan inline selection

**Surface**: Personal workspace「貸款」tab

## Selection

| Action | Result |
|--------|--------|
| Click open loan row | `loan={id}` set; row selected; inline detail + manage for that id; **no** `role="dialog"` |
| Click another open loan | `loan` updates; inline content switches |
| `?tab=loans&loan={id}` load | Same as selected |
| Clear `loan` (back / delete) | No selection; no stuck dialog |

## Inline regions (selected open loan)

1. **Detail**: key attributes + activity timeline (read-only rows)
2. **Manage**: adjust rate, prepay, delete (existing behaviors)

## Non-goals

- Change loan engine math
- Redesign create form beyond selecting new loan after create

## Architecture & ADR Link

Stay in `features/manage-loans`; extract presentational detail view; panel owns selection sync with URL.

Key decisions:
- **Inline detail replaces dialog as primary**: Stop opening `LoanDetailDialog` on list click. Render detail (fields + timeline) inline below/with the selected loan alongside `LoanManagePanel`. Delete or stop mounting the dialog unless a rare fallback remains unused.
- **Unify selection — `selectedId` ↔ `?loan=`**: Single selection source: URL `loan` param via `usePersonalLoanDetail` (or keep local state mirrored). List click sets `loan` id; deep link selects same id; clear param clears selection. Do not open a modal when param is set.
- **Extract `LoanDetailView` from dialog body**: Move summary rows + timeline list into `LoanDetailView` used by the panel. Remove portal dialog shell.
- **Layout = list → detail → manage (stacked)**: Match screenshot spirit: list on top, then selected loan’s detail + manage stacked (manage already titled「… · 管理」). Timeline under detail summary.

Full decision record: [docs/adr/057-loan-inline-detail.md](../docs/adr/057-loan-inline-detail.md).
