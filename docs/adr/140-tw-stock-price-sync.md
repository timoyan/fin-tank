# ADR 140: 台股／ETF 收盤價自動同步（TWSE / TPEx 官方 OpenAPI）

**Date**: 2026-12-17  
**Status**: Accepted  

## Context

個人投資頁面原本僅對基金（`asset_class === "fund"`）提供基富通（`fundrich`）淨值自動同步；台股與台股 ETF（上市及上櫃債券 ETF）持倉仍需手動輸入市價。非官方 Yahoo Finance 在 Cloudflare Workers 出口 IP 上經常遭遇 `429` 或 Crumb/Cookie 封鎖；因此本階段（Option B）優先導入零金鑰、免註冊的台灣官方交易所 OpenAPI，完整複用既有 `fund-nav` 同步管線。

## Decision

1. **統一供應商 `tw_stock`（TWSE 上市優先 → TPEx 上櫃回退，零 API Key）** — 上市優先抓證交所主站 `https://www.twse.com.tw/exchangeReport/STOCK_DAY_ALL?response=open_data`（UTF-8 CSV，盤後即時更新；異常或格式變更時自動回退至 `https://openapi.twse.com.tw/v1/exchangeReport/STOCK_DAY_ALL` JSON），上市查無再查櫃買中心 `https://www.tpex.org.tw/openapi/v1/tpex_mainboard_daily_close_quotes`。使用者不需區分上市或上櫃，只需輸入代號（自動正規化 trim／大寫並剝除 `.TW`／`.TWO` 後綴，通過 `/^[0-9][A-Z0-9]{3,5}$/` 檢核）。
2. **兩層快取（D1 `market_price_cache` 跨用戶盤後時段快取 ＋ Isolate Single-Flight 市場快照 Map）** —
   - 新增純增量表 `market_price_cache(provider, code, price, as_of_date, currency, name, fetched_on, updated_at, PRIMARY KEY (provider, code))`（不動既有 `instruments` 與 `fundrich_nav_cache`），以 `(provider, code)` 為複合主鍵，未來補做美股供應商（如 `us_stock`）無須再改 schema。
   - 僅將使用者實際查詢到的標的寫入 D1（避免將 TPEx 上萬筆權證寫入 D1）；`fetched_on` 與 isolate 記憶體單次飛行 Map 皆以台北 15:00 為切點採 `YYYY-MM-DD#pre`／`YYYY-MM-DD#post`（早上查過的人於盤後可立即拿到當日最新收盤價），且加上 `if (map.size > 0)` 避免維護空回應汙染快取、失敗時於 `finally` 清除 `inflight` 可立即重試。
3. **嚴格解析民國年日期與停牌防呆** — `parseRocDate` 支援 6–7 碼民國年與斜線格式並以 `Date.UTC` 來回檢核真實日曆（正確處理民國閏年）；`parseTwClosingPrice` 拒絕空白、`"--"`、`"---"`、`0` 與非數值，區分「查無代號」與「最近交易日無有效收盤價（停牌／無成交）」，絕不誤寫 `0` 覆蓋持倉市價。
4. **複用 `GET /api/fund-nav`、`syncPush`、`normalizeInstrument` 與既有自動同步管線** —
   - 擴充 `GET /api/fund-nav` 支援 `provider = "tw_stock"`；前端 `fetchFundNav` 將逾時放寬至 `12_000` ms 並傳入 `timeout: false` 避開 `ky` 預設 10 秒搶先逾時。
   - 後端 `syncPush/personal.ts` 與前端 `portfolio.ts` 的 `normalizeInstrument` 同步放行 `"fundrich"` 與 `"tw_stock"`（維持淘汰舊 `"eastspring"`）。
   - 僅對 `currency === "TWD"` 的 `stock`／`etf` 與 `fund` 開放連結（`USD` 個股／ETF 暫不顯示「資料來源」按鈕）；開啟「資料來源」表單時若 `symbol` 符合台股代號自動預填並隱藏 ISIN 欄，並於 `PersonalPortfolioPanel` 與 `PositionDetailDialog` 同步顯示「收盤價資料來源」。

## Consequences

- **Positive**: 零 API Key、零環境變數即可在線上自動同步全台上市與上櫃股票／ETF 收盤價（含開頁 >24h 自動同步、略過隱藏標的與到期定期定額預同步）；既有基富通基金同步 100% 無回歸；`market_price_cache` 複合主鍵已預留未來擴充美股。
- **Negative**: 正式上線前需對遠端 D1 執行一次冪等建表遷移 `sql/migrate_market_price_cache_140.sql`；美股／美股 ETF（`USD`）收盤價同步留待後續階段補齊。
