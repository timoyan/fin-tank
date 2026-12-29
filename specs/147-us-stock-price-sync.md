# 147 美股／美股 ETF 收盤價同步（Finnhub）

Living spec. ADR [147](../docs/adr/147-us-stock-price-sync.md)。

## 1. Overview & Requirements

比照台股同步架構（[140-tw-stock-price-sync.md](./140-tw-stock-price-sync.md)），為個人投資持倉中的 **USD 計價美股與美股 ETF** 提供透過 Finnhub 的收盤價同步、手動刷新、解除連結、開頁／取消隱藏自動背景同步與到期排程預同步。僅限個人投資持倉，不影響共享投資簿。

| ID | Requirement |
|----|-------------|
| FR-001 | 個人投資持倉依 `(asset_class, currency)` 路由：`fund` → `fundrich`、`TWD` 之 `stock`/`etf` → `tw_stock`、`USD` 之 `stock`/`etf` → `us_stock`；其他幣別暫不開放連結 |
| FR-002 | 合法美股／ETF 代號經 trim、轉大寫、剝除尾端 `.US`、將 `-` 轉為 `.` 後須符合 `/^[A-Z][A-Z0-9]{0,5}(?:\.[A-Z0-9]{1,4})?$/`（前後端完全對齊） |
| FR-003 | 後端代理呼叫 Finnhub `GET https://finnhub.io/api/v1/quote`，透過 `X-Finnhub-Token` header 傳送 `FINNHUB_API_KEY`，不暴露給瀏覽器端 |
| FR-004 | 驗證 `c`、`t` 為有限正數且可轉為有效美東交易日 `YYYY-MM-DD`（防禦 `Invalid Date`），區分缺金鑰、`401`/`403`、`429`、連線失敗、JSON 格式錯誤與查無報價 |
| FR-005 | 複用跨用戶 D1 時段快取 `market_price_cache(provider='us_stock', code)`（依 `America/New_York` 16:00 切 `YYYY-MM-DD#pre`／`YYYY-MM-DD#post`，自動處理 EDT/EST）與 isolate 內 single-flight Map（失敗清除不黏滯） |
| FR-006 | 強制驗證來源回傳幣別與標的幣別一致（`USD`），不符或失敗皆保留原手動市價且不寫入錯誤快取 |
| FR-007 | 「資料來源」表單（合法 `symbol` 自動預填、隱藏 ISIN 欄、「Finnhub（美股）」、「美股／ETF 代號」）、手動「立即同步」／「解除連結」與「投資詳情」彈窗（「收盤價資料來源」）皆支援 `us_stock` |
| FR-008 | 開頁／取消隱藏超過 24h 自動背景同步、到期 `invest_buy` 排程預同步，以及 `/api/sync` push/pull 完整保留 `us_stock` 與正規化代號，並略過已隱藏標的 |
| FR-009 | 零 D1 schema 變更、零新增 npm 依賴，不影響 `fundrich`／`tw_stock` 與共享投資簿 |

## 2. Data Model

零資料庫結構異動，完全複用既有資料表：

- `market_price_cache(provider, code, price, as_of_date, currency, name, fetched_on, updated_at)`：寫入 `provider = 'us_stock'`、`currency = 'USD'`、`fetched_on = <NY YYYY-MM-DD>#(pre|post)`。
- `instruments.{data_source_provider, data_source_code, last_synced_nav_date}`：新增支援值 `"us_stock"`。

## 3. API & Client Contracts

- **`GET /api/fund-nav?provider=us_stock&code=<code>`**（需 `requireUser`）：
  - 代號格式不符回 `400` `{ error: "美股／ETF 代號格式錯誤" }`。
  - 命中當期 `market_price_cache` 回 `200`（`X-Cache: DAY`）；未命中呼叫 `fetchUsStockQuoteSingleFlight` 並 upsert 回 `200`（`X-Cache: MISS`），信封 `{ ok: true, provider: "us_stock", code, price, currency: "USD", asOfDate, fundName }`。
  - 缺金鑰、上游失敗或查無報價回 `200` `{ ok: false, provider: "us_stock", code, error }`（不寫快取）。
  - `handleTwStock` 與 `handleUsStock` 共用 `apps/web/functions/api/fund-nav.ts` 內的 `handleMarketStock` helper。
- **前端 Helpers**：
  - `apps/web/src/shared/model/finance/fundNavSource.ts`：`US_STOCK_CODE_RE`、`normalizeUsStockCode`、`isValidUsStockCode`。
  - `apps/web/src/shared/model/finance/fundNavSync.ts`：`PriceDataSourceProvider = "fundrich" | "tw_stock" | "us_stock"`、`isStockPriceProvider`、`formatFundDataSourceProviderLabel`（`us_stock` → `"Finnhub（美股）"`）。

## 4. Architecture & ADR Link

決策見 [ADR 147](../docs/adr/147-us-stock-price-sync.md)。相關檔案：

- **後端**：`apps/web/functions/lib/usStockQuote.ts`（+ `usStockQuote.test.ts`）、`apps/web/functions/api/fund-nav.ts`（+ `fund-nav.api.test.ts`）、`apps/web/functions/lib/syncPush/personal.ts`（+ `sync.api.test.ts`）
- **前端**：`apps/web/src/shared/model/finance/{fundNavSource,fundNavSync,portfolio,types}.ts`、`apps/web/src/shared/model/finance/financeActions/{personalPortfolio,types}.ts`、`apps/web/src/shared/sync/fundNavAutoSync.ts`、`apps/web/src/features/portfolio-actions/ui/{PortfolioSyncDataSourceForm,usePersonalPortfolioWorkspace,PositionDetailDialog}.tsx`
- **前端測試**：`fundNavSource.test.ts`、`fundNavSync.test.ts`、`portfolio.test.ts`、`store.test.ts`、`fundNavAutoSync.test.ts`、`PersonalPortfolioPanel.test.tsx`、`PositionDetailDialog.test.tsx`
