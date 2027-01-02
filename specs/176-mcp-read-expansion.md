# Spec 176: MCP 唯讀能力擴充（個人進階資產報表＋共享投資簿）

- **狀態**：已落地（2027-01-03）
- **ADR**：[docs/adr/176-mcp-read-expansion.md](../docs/adr/176-mcp-read-expansion.md)

## 概要

擴充 fin-tank MCP Server（`TOOL_NAMES` 由 20 → 29，嚴格唯讀、零 D1 migration、既有 20 工具 100% 向後相容）：

### 1. 個人進階唯讀（6 工具，`finance:read` / `personal.read`）

| 工具 | 參數 | 行為 |
|---|---|---|
| `get_portfolio_holdings` | `{}` | 復用 `readPortfolioHoldings`，回傳個人股票／ETF／基金持倉、總市值、成本、未實現損益、報酬率與共享投資簿個人份額摘要 |
| `get_dividend_year` | `{ year?: YYYY }` | 復用 `readDividendYear`（預設台北當年，驗證 1970–2100），回傳年度配息總額、逐月與逐標的彙總 |
| `get_net_worth_history` | `{ limit?: 1..24 }` | 復用 `readNetWorthHistory`（預設 12，嚴格驗證 1–24 整數），回傳月度淨資產時間軸與變化摘要 |
| `get_loans` | `{ status?: open\|paid_off\|all }` | 復用 `readLoans`（預設 `open`），回傳貸款清單、當前生效利率與進行中總餘額 |
| `get_retirement_summary` | `{}` | 復用 `readRetirementSummary`，回傳與 `/retirement` 同口徑的退休試算進度與結論摘要 |
| `list_schedules` | `{ include_disabled?: boolean }` | `#fn/mcp/scheduleReads`，排除軟刪、預設僅啟用中、上限 100 筆含 `truncated`；若授權含 `fundingIds` 限縮則僅回傳來源／目標水箱皆在允許清單內的排程 |

### 2. 共享投資簿唯讀（3 工具，新獨立 Scope `finance:portfolio-books:read` / `portfolio.read`）

| 工具 | 參數 | 行為 |
|---|---|---|
| `list_portfolio_books` | `{}` | 僅回傳具成員資格、未軟刪、`allow_mcp_access !== 0` 且在 `portfolioBookIds`（若有）內的共享投資簿與成員資本權益（含訪客參與者 `participant_id`） |
| `get_portfolio_book_holdings` | `{ book_id, asset_class?: stock\|etf\|fund }` | 透過 `resolvePortfolioBookAccess` 守門；全體累計總市值／總成本／已實現／配息後再截斷清單至 50 筆，並以全帳本成本（`allBookCostBasis`）計算本位幣 `uninvested_cash_ref` |
| `list_portfolio_book_trades` | `{ book_id, instrument_id?, type?: buy\|sell\|dividend, from?, to?, limit?: 1..200 }` | 透過 `resolvePortfolioBookAccess` 守門；嚴格驗證 `limit` 為 1–200 整數（預設 50），依日期新到舊回傳未軟刪交易流水含 `truncated` |

### 3. 授權守門、資源限縮與 4 語系 UI

- **獨立 Scope**：`SCOPE_FINANCE_PORTFOLIO_BOOKS_READ = "finance:portfolio-books:read"`，不隱含於 `finance:read` 或 `finance:ledgers:read`；`tools/list` 依授權濾除，未授權 `tools/call` 回 HTTP 403 + `insufficient_scope`。
- **資源限縮與 Anti-Enumeration**：`oauth_grants.resource_constraints` 擴充選填 `portfolioBookIds`；`authorizeSharedContainer` 先檢核 `resourceConstraints` 再檢核 `allowExternalAgent === false`，避免洩漏授權外容器之 `allow_mcp_access` 狀態，拒絕時寫入 `authz_audit_events`。
- **OAuth API 與前端 UI**：`GET /api/oauth/client` 回傳 `available_resources.shared_portfolio_books`、`GET /api/oauth/grants` 回傳 `constraint_labels.portfolio_books`；`AuthorizeConsentPage`、`ConsentResourceSelector`、`OAuthGrantsPanel` 與 4 語系 `oauth.json`（`zh-TW`/`en`/`ja`/`ko`）完整支援。
