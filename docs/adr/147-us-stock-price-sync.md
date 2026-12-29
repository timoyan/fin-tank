# ADR 147：美股／美股 ETF 收盤價同步（Finnhub）

- **狀態**：已採用（2026-12-22）
- **規格**：[147-us-stock-price-sync.md](../../specs/147-us-stock-price-sync.md)

## 背景

[ADR 140](./140-tw-stock-price-sync.md) 已為個人投資持倉的 **TWD 台股／ETF** 建立 `market_price_cache(provider, code)` 與 `GET /api/fund-nav` 架構，但 **USD 計價美股與美股 ETF** 仍只能手動更新市價。

## 決策

1. **維持 `asset_class` 不拆分，以 `(asset_class, currency)` 路由**
   - 不新增 `us_stock` 等 `asset_class` 列舉；繼續沿用 `stock` / `etf` / `fund`。
   - `defaultDataSourceProviderForInstrument` 將 `(stock | etf) + USD` 對應到 `us_stock`，`(stock | etf) + TWD` 維持 `tw_stock`，`fund` 維持 `fundrich`。
2. **採用 Finnhub `GET /api/v1/quote`（僅伺服器端 `X-Finnhub-Token`）**
   - 金鑰 `FINNHUB_API_KEY` 僅透過 Cloudflare Pages Secret 注入伺服器端，經 `X-Finnhub-Token` header 傳送，絕不暴露給前端或出現在 query string／錯誤訊息。
   - 明確區分缺金鑰、`401`/`403`（金鑰無效）、`429`（速率限制）、連線／JSON 解析失敗與 `{ c <= 0 | t <= 0 }`（查無報價）。
3. **複用 `market_price_cache(provider='us_stock', code)`（零 D1 schema 異動）**
   - 以 `America/New_York` 16:00 作為 `#pre`／`#post` 快取時段切點（透過 `Intl.DateTimeFormat` 自動處理 EDT/EST 夏冬令時間切換），並搭配 isolate 內 single-flight Map（`bucket::code` + `fetchRef`、失敗即清除不黏滯）。
   - `fund-nav.ts` 抽出共用 `handleMarketStock` helper，讓 `tw_stock` 與 `us_stock` 共用同一套 D1 快取讀寫與錯誤處理殼。
4. **範圍限定個人投資持倉**
   - 比照 ADR 140，本階段僅開放個人投資持倉（不含共享投資簿 `portfolio_*`），亦不更動 `instruments` schema 與 `fundrich_nav_cache`。

## 取捨

- **Finnhub API Key vs 免金鑰非官方端點**：多一組免費 secret 管理成本，換取比非官方爬蟲更穩定的 Cloudflare Workers 出口連線與明確速率限制語意。
- **不納入共享投資簿**：減少本刀影響面與權限同步複雜度；未來若需擴充可複用既有 `usStockQuote.ts` 與 `market_price_cache`。
