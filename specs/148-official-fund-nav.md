# 148 基金淨值改用官方開放資料（SITCA + TDCC）

Living spec. ADR [148](../docs/adr/148-official-fund-nav.md)（取代 [ADR 025](../docs/adr/025-fundrich-nav-source.md)）。

## 1. Overview & Requirements

以台灣官方開放資料（OGDL，免費免金鑰）全面取代非官方基富通（`fundrich`）API，支援個人投資持倉中之境內與境外基金淨值同步與名稱／代碼關鍵字搜尋：

- **境內基金（`sitca_fund`）**：投信投顧公會 / data.gov.tw #11109 — `https://www.sitca.org.tw/MemberK0000/F/03/nav.csv`（UTF-8 CSV）。
- **境外基金（`tdcc_fund`）**：集保結算所 OpenAPI 3-4 — `https://openapi.tdcc.com.tw/v1/opendata/3-4`（JSON 陣列）。

| ID | Requirement |
|----|-------------|
| FR-001 | 前後端移除 `fundrich`；支援之價格資料來源為 `sitca_fund`、`tdcc_fund`、`tw_stock`、`us_stock` |
| FR-002 | 解析 SITCA UTF-8 CSV（剝除 `\uFEFF` BOM、支援引號欄位），將 `TWD`/`NTD`/`TW`/`新台幣`/`新臺幣` 對應為 `"TWD"`、`USD`/`US`/`美元` 對應為 `"USD"`；以全域唯一正規化 `基金統編` 為主代碼（fallback `受益憑證代號`），`altCodes` 收錄相異之 `受益憑證代號`，排除跨投信碰撞的 `基金代號` |
| FR-003 | 解析 TDCC OpenAPI `3-4` JSON（剝除 key 前導 `\uFEFF` 如 `"\ufeff基金代碼"`），以 `ISINCODE`（fallback `基金代碼`）為主鍵並保留最新 `日期` 列，對應支援幣別 |
| FR-004 | 提供需登入之 `GET /api/fund-search?provider=<sitca_fund|tdcc_fund>&q=<query>&currency=<TWD|USD?>`，最多回傳 20 筆符合項目（`code`、`name`、`currency`、`price`、`asOfDate`） |
| FR-005 | `GET /api/fund-nav` 統一複用既有 D1 `market_price_cache` 服務 `sitca_fund` 與 `tdcc_fund`（回傳快取列實際 `currency`，非寫死），零 D1 schema 異動 |
| FR-006 | `fund` 類別標的透過 `allowedDataSourceProvidersForInstrument` 開放連結 `sitca_fund` 或 `tdcc_fund`；USD 預設 `tdcc_fund`、TWD 預設 `sitca_fund` |
| FR-007 | `PortfolioSyncDataSourceForm` 提供供應商切換、關鍵字搜尋列與緊湊結果清單（沿用既有 `--ft-*` token、`inputStyle`、`btnGhost`、`AppSelect`，local `useState` ≤ 5），移除過時的「ISIN（選填）」欄位 |
| FR-008 | `sql/schema.sql` 保留舊表 `fundrich_nav_cache` 不動，維持既有 D1 資料庫相容性 |
| FR-009 | 舊 `fundrich` 連結於前端 hydrate/normalize 及 `/api/sync` push 時自動解除（`data_source_provider`/`data_source_code`/`last_synced_nav_date` 清為 `null`），保留既有 `last_price` 與 `last_price_at` |

## 2. Data Model

零資料庫結構異動，完全複用既有資料表：

- `market_price_cache(provider, code, price, as_of_date, currency, name, fetched_on, updated_at)`：寫入 `provider = 'sitca_fund' | 'tdcc_fund'`、實際 `currency`（`TWD`／`USD`）與台北日 `fetched_on`（`YYYY-MM-DD`）。
- `instruments.{data_source_provider, data_source_code, last_synced_nav_date}`：支援 `"sitca_fund"`、`"tdcc_fund"`、`"tw_stock"`、`"us_stock"`；舊 `"fundrich"` 自動解除。
- `fundrich_nav_cache`：保留於 `sql/schema.sql` 不再讀寫。

## 3. API & Client Contracts

- **`GET /api/fund-nav?provider=<sitca_fund|tdcc_fund>&code=<code>`**（需登入）：
  - 代號格式不符回 `400`；命中同日 `market_price_cache` 回 `200`（`X-Cache: DAY`）；未命中經 `fetchOfficialFundNavSingleFlight` 查目錄並 upsert 回 `200`（`X-Cache: MISS`），信封 `{ ok: true, provider, code, price, currency, asOfDate, fundName }`。
  - 上游失敗或查無代碼回 `200` `{ ok: false, provider, code, error }`（不寫快取）。
- **`GET /api/fund-search?provider=<sitca_fund|tdcc_fund>&q=<query>&currency=<TWD|USD?>`**（需登入）：
  - 供應商、關鍵字或幣別不合法回 `400`；正常回 `200` `{ ok: true, provider, results: [{ code, name, currency, price, asOfDate }] }`（最多 20 筆）；上游錯誤回 `200` `{ ok: false, provider, error }`。
- **快取與併發**：三層快取——D1 `market_price_cache`（單筆日快取）、isolate 記憶體＋受保護 Cloudflare `caches.default`（精簡目錄 JSON，12h TTL）、以及 single-flight 合併併發請求。
- **前端 Helpers**：
  - `apps/web/src/shared/api/fundNav.ts`：`FundSearchItem`、`FundSearchResult`、`searchOfficialFunds`。
  - `apps/web/src/shared/model/finance/fundNavSource.ts`：`normalizeSitcaFundCode`、`isValidSitcaFundCode`、`normalizeTdccFundCode`、`isValidTdccFundCode`。
  - `apps/web/src/shared/model/finance/fundNavSync.ts`：`PriceDataSourceProvider`、`isFundPriceProvider`、`allowedDataSourceProvidersForInstrument`、`isAllowedDataSourceProviderForInstrument`、`defaultDataSourceProviderForInstrument`、`formatFundDataSourceProviderLabel`。

## 4. Architecture & ADR Link

決策、官方更新頻率、前端觸發時機與查詢連結見 [ADR 148](../docs/adr/148-official-fund-nav.md)。相關檔案：

- **後端**：`apps/web/functions/lib/officialFundNav.ts`（+ `officialFundNav.test.ts`）、`apps/web/functions/api/fund-nav.ts`（+ `fund-nav.api.test.ts`）、`apps/web/functions/api/fund-search.ts`（+ `fund-search.api.test.ts`）、`apps/web/functions/lib/syncPush/personal.ts`
- **前端**：`apps/web/src/shared/api/fundNav.ts`、`apps/web/src/shared/model/finance/{fundNavSource,fundNavSync,portfolio,types}.ts`、`apps/web/src/shared/model/finance/financeActions/{personalPortfolio,types}.ts`、`apps/web/src/shared/sync/fundNavAutoSync.ts`、`apps/web/src/features/portfolio-actions/ui/{PortfolioSyncDataSourceForm,usePersonalPortfolioWorkspace}.tsx`
