# 175 Chat Read-Only Data Cards (AI Chat Read Widgets)

Living spec for AI context. ADR: [docs/adr/175-chat-read-widgets.md](../docs/adr/175-chat-read-widgets.md)

## 1. Overview & Requirements

Adds a closed, allowlisted set of 4 server-deterministic read-only data cards to AI chat (`POST /api/chat` + `apps/web/src/widgets/ai-chat/`) without altering `ChatDraftCard`, D1 schema, or LLM token usage.

| ID | Requirement |
|----|-------------|
| FR-001–004 | Closed allowlist of 4 kinds (`month_cashflow_summary`, `net_worth_snapshot`, `portfolio_holdings_summary`, `retirement_progress`) built deterministically from verified `chatReads` outputs, emitted in the SSE `context` preamble (max 2 deduplicated per turn, latest wins, zero extra LLM tokens). |
| FR-005 | `month_cashflow_summary`: `YYYY-MM`, income/expense/net KPIs, top 5 expense categories with proportional CSS bars (or empty state), and `/` shortcut. |
| FR-006 | `net_worth_snapshot`: `net_worth_twd = tanks_twd + investments_twd` (excluding shared portfolio books & personal loans), top 6 active asset tanks ordered by `abs(balance_twd)` desc with bank-qualified `銀行 · 帳戶名` labels and non-TWD currency indicators, `+N more`, and `/personal` shortcut. |
| FR-007 | `portfolio_holdings_summary`: total market value, unrealized P&L + return %, top 5 holdings with per-holding unrealized P&L and semantic gain/loss coloring, `+N more` / empty state, and `/personal` shortcut. |
| FR-008 | `retirement_progress`: deterministic status (`unconfigured | empty | on_track | near | gap`), progress bar clamped to `0..100%`, surplus/gap, age horizon, guided setup state, and `/retirement` (desktop) / `/more?tab=retirement` (phone) shortcut. |
| FR-009–013 | 4-locale i18n (`zh-TW`/`en`/`ja`/`ko`, no prohibited terms), `--ft-*` tokens across 3 themes, 375px narrow-screen truncation & 44px phone touch targets, `sessionStorage` persistence with strict sanitization (silently dropping malformed/unknown cards), zero `ChatDraftCard` regressions, zero D1 migrations or new runtime libraries. |

## 2. Data Model

Zero D1 schema changes. Transient per-turn `ChatReadWidget` discriminated union (`apps/web/functions/lib/chatReads/widgets.ts` & `apps/web/src/widgets/ai-chat/ui/readWidgets/types.ts`):
- `MonthCashflowSummaryWidget`: `month`, `income_twd`, `expense_twd`, `net_twd`, `top_categories[]` (max 5: `name`, `amount_twd`, `share_pct`).
- `NetWorthSnapshotWidget`: `net_worth_twd`, `tanks_twd`, `investments_twd`, `top_tanks[]` (max 6: `name`, `bank_name`, `currency`, `balance_native`, `balance_twd`), `remaining_tank_count`.
- `PortfolioHoldingsSummaryWidget`: `total_market_twd`, `total_cost_twd`, `total_unrealized_pnl_twd`, `total_return_pct`, `holding_count`, `holdings[]` (max 5: `symbol`, `name`, `asset_class`, `market_value_twd`, `unrealized_pnl_twd`, `return_pct`), `remaining_count`.
- `RetirementProgressWidget`: `configured`, `status`, `current_age`, `target_retirement_age`, `liquid_pool_twd`, `fire_target_twd`, `progress_pct`, `surplus_or_gap_twd`.

Frontend `Turn.widgets?: ChatReadWidget[]` persists in `ft-chat-thread:${userId}` (`sessionStorage`), survives `keepLatestContext`, and is excluded from `priorPayload`.

## 3. API & Renderer Contracts

- **SSE Preamble (`streamChatSseResponse`)**: Emits `{"choices":[],"context":{"tools":[...],"draft":...,"widgets":[...]}}` when `draft` or `widgets` exist; preserves raw `toolContext` array when both are absent.
- **Backend Dispatcher**: `runChatReadWithWidget` in `#fn/chatReads` returns `{ content, widget }`; `runChatRead` delegates to it for single-source authz and argument parsing. `getBalancesWithWidget` preserves `getBalances` JSON string verbatim.
- **Frontend Renderer**: `ChatReadWidgetList` mounted in `ChatMessageItem` above text/markdown; shortcut `<Link>` invokes `onNavigateTx` (closes phone dock).

## 4. Architecture & ADR Link

- **Backend**: `apps/web/functions/lib/chatReads/widgets.ts`, `personal.ts`, `chatReads.ts`, `chatTurn.ts`, `apps/web/functions/api/chat.ts`.
- **Frontend**: `apps/web/src/widgets/ai-chat/ui/readWidgets/{types,formatHelpers,ChatReadWidgetList,MonthCashflowWidgetCard,NetWorthSnapshotWidgetCard,PortfolioHoldingsWidgetCard,RetirementProgressWidgetCard}.ts(x)`, `chatHelpers.ts`, `ChatMessageItem.tsx`, and 4-locale `chat.json`.
- See [ADR 175](../docs/adr/175-chat-read-widgets.md).
