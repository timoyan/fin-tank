# 140 台股／ETF 收盤價自動同步（TWSE / TPEx）

Living spec. ADR [140](../docs/adr/140-tw-stock-price-sync.md)。

## 1. Overview & Requirements

比照既有機制（[025-fundrich-nav-source.md](./025-fundrich-nav-source.md)），為個人投資持倉中的 **TWD 計價台股與台股 ETF（上市 TWSE 與上櫃 TPEx）** 提供免金鑰官方收盤價自動同步、手動刷新、解除連結與到期排程預同步，不影響既有基富通基金同步與共享投資簿。

| ID | Requirement |
|----|-------------|
| FR-001 | 個人投資持倉依 `asset_class` 與 `currency` 決定資料來源：`fund` → `fundrich`、`TWD` 之 `stock`/`etf` → `tw_stock`；非 `TWD` 股票／ETF（如 `USD`）本階段不開放連結 |
| FR-002 | 接受合法台股／ETF 代號（`/^[0-9][A-Z0-9]{3,5}$/`，如 `2330`、`0050`、`00878`、`00679B`、`2881A`），自動 trim、轉大寫並剝除 `.TW`／`.TWO` 後綴 |
| FR-003 | 後端免金鑰優先查詢 TWSE 主站 `STOCK_DAY_ALL?response=open_data`（UTF-8 CSV，盤後即時更新；異常／缺欄時自動回退至 TWSE OpenAPI JSON），上市查無才回退查詢 TPEx `tpex_mainboard_daily_close_quotes`（上櫃） |
| FR-004 | 正確轉換民國年交易日（含閏年檢核）為 ISO `YYYY-MM-DD`，並拒絕空值、`"--"`、`"---"`、`0` 或非數值收盤價，區分停牌無成交與查無代號 |
| FR-005 | 使用跨用戶 D1 時段快取 `market_price_cache(provider, code)`（依 `Asia/Taipei` 15:00 盤後切點：`YYYY-MM-DD#pre`／`YYYY-MM-DD#post`）與 isolate 內 single-flight 全市場快照 Map（防空陣列快取汙染、失敗清除 `inflight` 可重試） |
| FR-006 | 強制比對來源幣別與標的幣別一致（`TWD`），不符一律拒絕寫入 |
| FR-007 | 個人投資卡片、「資料來源」表單（合法 `symbol` 自動預填、隱藏 ISIN 欄、`key={activeInstrument.id}` 重置）、手動「立即同步」／「解除連結」與「投資詳情」彈窗（「收盤價資料來源」）皆完整支援 TWD 台股／ETF |
| FR-008 | 自動背景同步（開頁／取消隱藏 >24h 過期刷新、略過隱藏標的）與到期 `invest_buy` 排程預同步同步涵蓋已連結 TWD 台股／ETF，且 `/api/sync` push 與前端 `normalizeInstrument` 完整保留 `"tw_stock"` |
| FR-009 | 不更動 `instruments` 表欄位、`fundrich_nav_cache` 與共享投資簿 |

## 2. Data Model

純增量表 `market_price_cache`（定義於 `sql/schema.sql`、`sql/schema_reset.sql`、`sql/migrate_market_price_cache_140.sql`）：

| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| `provider` | `TEXT` | `NOT NULL` (PK 1) | `'tw_stock'`（預留未來 `'us_stock'` 等擴充） |
| `code` | `TEXT` | `NOT NULL` (PK 2) | 正規化代號（如 `'0050'`、`'2330'`、`'00679B'`） |
| `price` | `REAL` | `NOT NULL` | 收盤價（`> 0`） |
| `as_of_date` | `TEXT` | `NOT NULL` | 交易日 ISO `YYYY-MM-DD` |
| `currency` | `TEXT` | `NOT NULL` | `'TWD'` |
| `name` | `TEXT` | `NULL` | 交易所中文名稱 |
| `fetched_on` | `TEXT` | `NOT NULL` | `Asia/Taipei` 快取時段鍵（`YYYY-MM-DD#pre`／`YYYY-MM-DD#post`，以台北 15:00 為盤後切點） |
| `updated_at` | `INTEGER` | `NOT NULL` | 更新毫秒時間戳 |

複用既有 `instruments.{data_source_provider, data_source_code, last_synced_nav_date}`（無主表遷移）。

## 3. API & Client Contracts

- **`GET /api/fund-nav?provider=tw_stock&code=<code>`**（需 `requireUser`）：
  - 格式不符回 `400` `{ error: "台股／ETF 代號格式錯誤" }`。
  - 命中當日 `market_price_cache` 回 `200`（`X-Cache: DAY`）；未命中呼叫 `fetchTwStockQuoteSingleFlight` 並 upsert 回 `200`（`X-Cache: MISS`），信封 `{ ok: true, provider: "tw_stock", code, price, currency: "TWD", asOfDate, fundName }`。
  - 上游失敗、查無代號或停牌無收盤價回 `200` `{ ok: false, provider: "tw_stock", code, error }`（不寫髒快取）。
- **前端 API 與 Helpers**：
  - `apps/web/src/shared/api/fundNav.ts`：`FETCH_TIMEOUT_MS = 12_000`（`ky` `timeout: false` + `AbortController`，同時處理 `AbortError` / `TimeoutError`）。
  - `apps/web/src/shared/model/finance/fundNavSource.ts`：`normalizeTwStockCode`、`TW_STOCK_CODE_RE`、`isValidTwStockCode`。
  - `apps/web/src/shared/model/finance/fundNavSync.ts`：`defaultDataSourceProviderForInstrument`、`isInstrumentPriceSyncable`、`normalizeDataSourceCode`、`isValidDataSourceCode`、`formatFundDataSourceProviderLabel`（`tw_stock` → `"台灣證交所／櫃買"`）。

## 4. Architecture & ADR Link

決策見 [ADR 140](../docs/adr/140-tw-stock-price-sync.md)。相關檔案：

- **SQL**：`sql/schema.sql`、`sql/schema_reset.sql`、`sql/migrate_market_price_cache_140.sql`
- **後端**：`apps/web/functions/lib/twStockQuote.ts`、`apps/web/functions/api/fund-nav.ts`、`apps/web/functions/lib/syncPush/personal.ts`
- **前端**：`apps/web/src/shared/api/fundNav.ts`、`apps/web/src/shared/model/finance/{fundNavSource,fundNavSync,portfolio,types}.ts`、`apps/web/src/shared/model/finance/financeActions/{personalPortfolio,types}.ts`、`apps/web/src/shared/sync/fundNavAutoSync.ts`、`apps/web/src/features/portfolio-actions/ui/{PortfolioSyncDataSourceForm,usePersonalPortfolioWorkspace,PersonalPortfolioPanel,PositionDetailDialog}.tsx`
- **測試**：`twStockQuote.test.ts`、`fund-nav.api.test.ts`、`sync.api.test.ts`、`fundNavSource.test.ts`、`fundNavSync.test.ts`、`portfolio.test.ts`、`fundNavAutoSync.test.ts`、`store.test.ts`、`PersonalPortfolioPanel.test.tsx`、`PositionDetailDialog.test.tsx`
