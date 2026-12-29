# 040 Merge bank rules

Living spec for AI context. ADR: [docs/adr/040-merge-bank-rules.md](../docs/adr/040-merge-bank-rules.md)

## Overview & Requirements

Statement parsing rules live on `Bank`; remove global Bank Rules tab; migrate old profiles.

| ID | Requirement |
|----|-------------|
| FR-001 / 004–005 | CRUD rules in account/bank context; parse uses bank rule; LLM text + hints JSON |
| FR-002–003 | Remove global Bank Rules tab; migrate existing global rules |

## Data Model

`Bank.statement_rules_text?`, `Bank.statement_hints_json?`. `BankStatementProfile` deprecated after migration.

## Contracts

Store/sync fields on Bank; import-bank-statement consumes them.

## Architecture

- `BanksPanel` inline editors; drop global rules UI; migration on hydrate/sync
- See ADR
