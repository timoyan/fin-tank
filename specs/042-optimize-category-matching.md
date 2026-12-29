# 042 Optimize Category Matching

Living spec for AI context. ADR: [docs/adr/042-optimize-category-matching.md](../docs/adr/042-optimize-category-matching.md)

## Overview & Requirements

Optimize bank statement category mapping by injecting user's historical category preferences (extracted from local `ledgerExpenses`) into the LLM system prompt (Few-Shot Prompting). As an added fast-path optimization, exact matches will bypass the LLM entirely.

| ID | Requirement |
|----|-------------|
| FR-001 | System MUST implement LLM Few-Shot Prompting by sending the user's frequently used category mappings to the backend as context, allowing the LLM to learn historical habits during statement parsing. |
| FR-002 | System MUST indicate to the user if a category was assigned via historical preference versus an LLM guess. |
| FR-003 | System MUST fall back to the existing keyword/LLM logic if no personalized match is found. |

**Success**: SC-001 Over 80% of recurring statement items are mapped to the correct category without manual intervention.; SC-002 Processing time per statement does not increase by more than 1 second.; SC-003 User corrections to pre-selected categories decrease by 50% compared to the pure LLM baseline.

## Data Model

## Data Models
No new database tables or core business entities are created. The `BankStatementDraftRow` type will have its `categorySource` type broadened (if needed) or utilize the existing `"history" | "llm"` values to reflect the new mapping logic.
```typescript
// Existing definition:
export type BankStatementDraftRow = {
  // ...
  categorySource?: "keyword" | "llm" | "manual" | "history" | null;
}
```
## Contracts
### POST `/api/parse-bank-statement`
The multipart form data contract is updated to accept an optional `historicalMappings` JSON string.
```typescript
// Incoming FormData:
// [existing fields...]
// historicalMappings: string
// Example parsed historicalMappings:
type HistoricalMappings = {
  [normalizedDescription: string]: {
    categoryId: string;
    count: number;
  }
}
```

## API Contracts

No dedicated HTTP/API contract files for this feature (UI / client-local or covered by existing sync).

## Architecture & ADR Link

Modifications stay in `import-bank-statement` + `parse-bank-statement` Pages Function (FSD).

Key decisions:
- **Exact-match fast path** + LLM few-shot for fuzzy descriptions
- **Top-100** historical mappings bound payload／context
- Optional `historicalMappings` on `POST /api/parse-bank-statement`

Full decision record: [docs/adr/042-optimize-category-matching.md](../docs/adr/042-optimize-category-matching.md).
