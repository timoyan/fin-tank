# ADR 013: 基金淨值同步（瀚亞代理＋快取）

**Date**: 2026-09-27  
**Status**: Accepted  

## Context

基金標的需外部淨值，但供應商無公開 CORS API。需手動／排程買入前／投資頁新鮮度觸發同步，並節流，寫回既有 `setInstrumentPrice` 欄位。

## Decision

1. **連結** — 僅資產類別「基金」；v1 供應商＝瀚亞投信＋ISIN；擴充 `Instrument`（不另開關聯表）。
2. **Workers 代理** — `functions/api/fund-nav.ts` 抓 HTML、解析淨值／日期／幣別；`system_configs` 短 TTL 快取兼節流。
3. **觸發** — 手動；排程 `invest_buy` 前自動（編排在 `shared/sync/`，不進純 `scheduleEngine`）；投資頁開啟／切換時對 >24h 未成功同步的已連結基金嘗試一次。
4. **幣別** — 與標的幣別驗證；不符則失敗、不寫價。

## Consequences

- **Positive**: 避開 CORS；快取滿足節流；引擎保持可單測。
- **Negative**: HTML 解析 fragile；僅一供應商；頁面開啟可能多打代理。
