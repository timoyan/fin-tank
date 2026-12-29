# ADR 137: 個人基金／ETF 配息記錄、DRIP 再投資與作廢設計

**Date**: 2026-12-13  
**Status**: Accepted  

## Context

個人投資頁面原有持倉僅支援「加碼」、「賣出」、「更新市價」與基金「資料來源」，使用者若要記錄基金或 ETF 的配息（含常見的配息再投資 DRIP 與誤登刪除作廢），只能手動切換至日常流水抽屜自行選科目填寫，既沒有對應持倉的「累計配息」與明細歸屬，也缺乏無「配息」科目時的安全預設。此外，使用者明確區分「基金／ETF 配息」與「股票股息」，不希望在股票持倉顯示按鈕或誤用「股息」科目，且本次改動不變動 D1 SQL schema 或後端 API。

## Decision

1. **零 D1／SQL Schema 變動，沿用既有 `transactions` 與 sync 通道** — 配息主紀錄寫入既有 `transactions` 表（`kind: "dividend"`、`id: div-<positionId>-<ts>`、`quantity: null`、`position_id: <positionId>`）；勾選配息再投資（DRIP）時同批寫入配對 `kind: "buy"`（`id: drip-<positionId>-<ts>`、`category_id: "system-buy"`、`amount: -amount`、`quantity: reinvestQuantity`），與 `div-*` 正負相抵使水箱淨變動為 0。沿用 `syncPush/personal.ts` 既有的 `category_groups → categories → transactions` 順序與 LWW 合併，無須修改 SQL schema 或 API。
2. **僅基金／ETF 持倉開放配息入口** — 透過純函式 `canRecordDividendAssetClass(assetClass)` 閘門，僅 `asset_class` 正規化為 `"fund"` 或 `"etf"` 的持倉卡片顯示「配息」按鈕；`stock` 持倉不顯示。「投資詳情」於 `canRecordDividendAssetClass(cls) || totalDividends > 0` 時顯示「累計配息」摘要（遵循 `amountsVisible` 遮罩）。
3. **幣別繼承標的與寫入當下鎖定匯率，並保護 `Position` 儲存投影純度** — `recordDividend` 繼承 `Instrument.currency`（`"TWD"` / `"USD"`），寫入時鎖定 `rates[currency]`（`"TWD"` 或缺／無效匯率為 `1.0`），避免後續即時匯率波動回算歷史配息；日期預設 `todayLocalYmd()`。寫入 store 時經 `toPositionRow` 剝除 `PositionView` 衍生欄位。
4. **DRIP 原子性作廢與賣超防護** — `deletePositionDividend` 依配對前綴 `div-` / `drip-` 原子軟刪兩筆交易並還原水箱餘額；存在配對 `drip-*` 時，必須先經 `replayCancelPositionBuy` 重放持倉買賣序確認後續不會賣超（且即時更新後續 `realized-*` 已實現損益），否則阻擋刪除並回傳錯誤。配息列與 `drip-*` 買入列在詳情內一律不可編輯，`drip-*` 亦不提供獨立「取消買入」入口，只能從對應配息列的「刪除配息」一併作廢。
5. **精準「配息」科目預選與冪等自動補齊（不覆蓋使用者自訂列）** — `pickDefaultDividendCategoryId` 僅匹配未刪除、名稱含 `"配息"` 且不含 `"非配息"` 的 `type: "income"` 科目（優先 `"投資"` 群組），刻意排除僅名為 `"股息"` 之科目，以免 ETF／基金配息誤歸入股息；無匹配時表單預設 UI 專用 sentinel `AUTO_DIVIDEND_CATEGORY_VALUE`（顯示「投資 · 配息（送出時自動建立）」），送出時由 `ensureDefaultDividendCategory` 檢查 merged store/seeds：若 `"投資"` 群組或預設 `"配息"` 科目缺漏才補建（使用具多租戶複合主鍵安全性的固定預設 ID `group_invest_default` / `cat_invest_dividend_default`，若預設 ID 已被使用者改名或改類為現役列則改採 `group_invest_<ts>` / `cat_invest_dividend_<ts>`，不覆蓋既有自訂設定）。

## Consequences

- **Positive**: 線上零 SQL migration 風險；離線與多裝置同步沿用既有 `transactions` 與 `category_groups` / `categories` 通道；月度投資損益與總覽「近期投資流水」自動納入配息收入（`affectsMonthProjection` 與 `isPersonalInvestmentTransaction` 已支援 `dividend`），同時不影響共享投資簿與 `buy`/`sell` 本金淨流動口徑；線上環境未建過「配息」科目也能單步完成記帳。
- **Negative**: 使用者已於舊版本在一般流水手動用「股息」記過的 ETF／基金紀錄，不會成為新表單的預設科目（需手動挑選或使用自動建立的「投資 · 配息」）；不支援直接編輯單筆已入帳配息列（誤登時以「刪除配息」作廢再重記）。
