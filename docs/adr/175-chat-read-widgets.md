# ADR 175: Server-Deterministic Read-Only Cards in AI Chat (Option B1)

- **Date**: 2027-01-03
- **Status**: Accepted
- **Living Spec**: [specs/175-chat-read-widgets.md](../../specs/175-chat-read-widgets.md)

## Context

`AiStreamPractice` previously rendered assistant responses solely as `ReactMarkdown` text/tables plus `ChatDraftCard` for write confirmations. High-frequency read-only queries (monthly cashflow, net worth & tanks, personal holdings, retirement progress) benefit from compact visual KPI cards, proportional bars, and navigation shortcuts. We evaluated adopting Google's A2UI protocol (`@a2ui/react` 0.17.x) vs. a server-deterministic allowlisted card catalog.

## Decision

Adopt **Option B1 (A2UI-inspired server-deterministic read-only widgets)** without installing `@a2ui/react`:

1. **Deterministic Backend Construction**: Four closed widget kinds (`month_cashflow_summary`, `net_worth_snapshot`, `portfolio_holdings_summary`, `retirement_progress`) are built directly from verified `chatReads` tool outputs in `apps/web/functions/lib/chatReads/widgets.ts` via `runChatReadWithWidget`. Unauthorized or error tool results never emit a widget.
2. **SSE Preamble Transport**: `streamChatSseResponse` emits `{ tools, draft?, widgets? }` in the existing `{"choices":[],"context":...}` preamble before model text chunks (falling back to the raw `toolContext` array when both `draft` and `widgets` are absent). Per-turn widgets are deduplicated by `kind` (latest wins) and capped at 2.
3. **Strict Write & Domain Isolation**: `chat_event_drafts` + `ChatDraftCard` remain untouched. `net_worth_snapshot` enforces `net_worth_twd = tanks_twd + investments_twd` (excluding shared portfolio books and personal loans) while keeping `getBalances` JSON output backward-compatible.
4. **Native Design System & Resilience**: Frontend cards under `apps/web/src/widgets/ai-chat/ui/readWidgets/` reuse `--ft-*` tokens (3 themes, zero hardcoded colors, zero Tailwind), 4-locale `react-i18next` keys, and strict runtime sanitization (`typeof v === "number"`) that silently drops unknown/malformed payloads in `sessionStorage`.

## Consequences

- **Positive**: Zero extra LLM prompt/completion tokens, zero new runtime dependencies (stays well within the 105 KB `largestJsChunk` budget), instant card rendering before text streaming completes, zero D1 migrations, and 100% Constitution VI & glossary compliance.
- **Trade-offs**: Adding a new card kind requires adding a typed builder and allowlisted React component rather than letting the LLM compose arbitrary layouts. If `@a2ui/react` reaches 1.0 and model structured output reliability improves, these 4 cards can be registered directly as Custom Catalog components.
