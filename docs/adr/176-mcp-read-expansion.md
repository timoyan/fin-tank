# ADR 176：MCP 唯讀能力擴充（個人進階資產報表＋共享投資簿）

- **狀態**：已採用（2027-01-03）
- **規格**：[176-mcp-read-expansion.md](../../specs/176-mcp-read-expansion.md)

## 背景

fin-tank MCP Server 原提供 20 個工具（個人日常收支／水箱／科目讀寫＋共享帳本讀寫），落後站內「聊聊」與產品現況：外部 AI 無法查詢個人投資持倉、年度配息、淨資產時間軸、個人貸款、退休試算進度、定期排程，且共享投資簿雖已建妥 `allow_mcp_access` 開關與 Spec 174 簿內持倉，卻尚無任何對應 MCP 工具。

## 決策

1. **個人進階 6 個唯讀工具歸屬既有 `finance:read`（`personal.read`）**
   - 新增 `get_portfolio_holdings`、`get_dividend_year`、`get_net_worth_history`、`get_loans`、`get_retirement_summary`、`list_schedules`，直接復用既有 `#fn/chatReads/domains/*` 與 `#fn/mcp/*` 查詢邏輯，確保與網頁版及站內「聊聊」零計算誤差。
   - 既有已授權的外部 MCP Client 免重新授權即可使用；`list_schedules` 嚴格套用 `resource_constraints.fundingIds`（含轉帳 `to_funding_id` 與空陣列 `[]`）。
2. **共享投資簿 3 個唯讀工具使用獨立 OAuth Scope（`finance:portfolio-books:read`）**
   - 將既有 `Capability` `"portfolio.read"` 對應至新 OAuth scope `finance:portfolio-books:read`，絕不由 `finance:read` 或 `finance:ledgers:read` 隱含授予。
   - 新增 `list_portfolio_books`、`get_portfolio_book_holdings`、`list_portfolio_book_trades`，全數維持嚴格唯讀（零寫入／零刪除），並重用 `listSharedPortfolioHoldings` 與全帳本成本基準（`allBookCostBasis`）計算 `uninvested_cash_ref`，對齊 Spec 174 口徑；`totalBookEquityNative` 同時納入登入成員與訪客參與者（`participant_id`）。
3. **資源限縮優先於 MCP 開關檢查（強化 Anti-Enumeration，零 D1 Migration）**
   - 於既有 `oauth_grants.resource_constraints` JSON 欄位擴充選填 `portfolioBookIds`（對稱 `ledgerIds`），同步補齊 `GET /api/oauth/client`、`GET /api/oauth/grants`、`AuthorizeConsentPage`、`ConsentResourceSelector`、`OAuthGrantsPanel` 與 4 語系（`zh-TW`/`en`/`ja`/`ko`）。
   - `authorizeSharedContainer` 先檢查 `resourceConstraints`（`ledgerIds`／`portfolioBookIds`）再檢查 `allowExternalAgent === false`，確保探測授權範圍外的容器一律回傳 `resource_constrained`（統一「不存在」）並寫入稽核日誌，不洩漏未授權容器是否關閉 MCP。

## 取捨

- **個人進階唯讀不另拆 `finance:portfolio:read`**：換取既有外部 Agent 零重授權摩擦與授權頁簡潔，與現有 `get_personal_snapshot`／`get_invest_year` 歸屬一致；跨人共享投資簿仍維持獨立 scope 與三層守門（成員身分＋`portfolioBookIds`＋`allow_mcp_access`）。
- **`list_schedules` 的 `next_run_date` 與 `note` 目前為 `null`**：D1 `schedules` 表未獨立存這兩欄，保留欄位結構供日後擴充，不為此更動 D1 schema。
