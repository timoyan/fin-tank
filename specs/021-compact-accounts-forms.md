# 021 Compact accounts forms

Living spec for AI context. ADR: [docs/adr/021-compact-accounts-forms.md](../docs/adr/021-compact-accounts-forms.md)

## Overview & Requirements

Compress「管理設定 → 帳戶」left create/edit column on the 017 two-column baseline: section title-row add entry, forms default collapsed, one expanded form at a time under its section, cancel + dirty confirm, intro one-line tip. No funding model / store write / list actions / drawer width changes.

| ID | Requirement |
|----|-------------|
| FR-001 | Desktop keeps left forms / right list; scope is left density only |
| FR-002 / 002a | Section title rows with right-side add; bank = single add → menu types |
| FR-003–004a | No permanent triple forms; max one form under owning section header |
| FR-005–006a | List edit opens left form; cancel required; save/cancel returns to collapsed |
| FR-007 | Dirty cancel/switch → confirm discard |
| FR-008–009 | ~1440×900 browse: bank+other headers visible without left scroll; narrow same rules |
| FR-010–011 | Field semantics unchanged; intro one-line + expandable full copy |

## Data Model

No persisted schema change. Client UI: `activeFormSlot`, intro expand, form baselines for dirty.

## Contracts

Interaction: browse = headers+add only; expand under section; cancel/dirty/save; 017 breakpoints unchanged. Testids: `funding-section-add-bank|other`, `funding-form-*`, `funding-accounts-intro`.

## Architecture

- **UI**: `manage-funding` — `FundingManager` coordinates slot; `BanksPanel` / `OtherFundingPanel`; `SectionAddMenu`
- **CSS**: `.funding-accounts-intro*`, `.funding-section-heading*`, `.funding-add-menu*`
- See ADR for trade-offs
