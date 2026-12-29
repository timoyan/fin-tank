# ADR 144: 個人 CSV 明細匯出（D1 唯讀端點、UTF-8 BOM 與文字欄公式中和）

**Date**: 2026-12-20  
**Status**: Accepted  

## Context

`fin-tank` 雖已在月度／年度統計報表提供年度科目矩陣匯出（`BudgetPlan_Export_YYYY_...csv`），但使用者缺乏可直接匯入 Excel（Windows／macOS）與 Google Sheets 的個人明細 CSV（日常收支／轉帳、投資交易明細、配息明細）。自讀模型收斂（`099`–`114`）後，前端 Zustand store 僅為寫入緩衝與 LWW overlay，不保證包含完整歷史交易與已軟刪除維度名稱；同時匯出內容需兼顧中文相容性（UTF-8 BOM）、試算表公式注入防護與負數支出可加總性。

## Decision

1. **新增伺服器端 D1 唯讀匯出端點 `GET /api/export/csv`（零 schema 變更）** —
   - 直接自 Cloudflare D1 查詢完整歷史個人交易（`WHERE t.user_id = ? AND t.is_deleted = 0`），避免依賴前端寫入緩衝或多次分頁呼叫 `/api/transactions`。
   - 強制 `requireUser` 認證、`Cache-Control: no-store` 與確定性 ASCII 下載檔名 `fin-tank-<dataset>-<YYYY|YYYY-MM>.csv`，並以 `X-Export-Row-Count` 回傳實際資料列數。
2. **三份 MECE 資料集切分與歷史維度名稱保留** —
   - 依 `transactions.kind` 精確切分為互斥且完備的三類個人資料集：`transactions`（`NULL`／`'cash'`，含轉帳）、`investments`（`'buy'`／`'sell'`／`'fee'`／`'realized'`）與 `dividends`（`'dividend'`，以 `div-*` ↔ 同期間活躍 `drip-*` 判定 `再投資` vs `現金`，完全對齊 `dividendYearStats.ts`）。
   - 所有維度 `LEFT JOIN`（`categories`、`category_groups`、`funding_locations`、`banks`、`positions`、`instruments`）皆以 `user_id = t.user_id` 隔離且不加 `is_deleted = 0`，保留停用科目／帳戶與已清倉標的之歷史名稱（缺失時回填「已移除標的」）。
3. **RFC 4180 + UTF-8 BOM + CRLF 與文字欄專屬公式注入中和** —
   - 輸出固定以 UTF-8 BOM（`\uFEFF`）開頭、CRLF（`\r\n`）換行，0 筆空期間仍回傳完整表頭列。
   - 僅對文字欄位套用公式注入中和（首字元為 `=`、`+`、`-`、`@`、`\t`、`\r` 時前綴 `'`）；數值欄位（`原幣金額`、`原幣配息金額`、`鎖定匯率`、`折合台幣`、`數量`）維持未加引號之有限數值，確保負數支出於 Excel／Google Sheets 仍可直接 `SUM()` 加總。
4. **前端收斂為單一 FSD slice `features/export-csv`（與既有報表匯出並存）** —
   - 將下載客戶端 `exportCsvClient.ts` 與統一匯出區塊 `CsvExportSection.tsx` 封裝於 `apps/web/src/features/export-csv/`，重用 `AppSelect`、`.ft-btn.ft-btn--panel-primary` 與 `--ft-*` tokens。
   - 同時掛載於「設定 → 資料」（桌機與手機共用）與統計報表 `LedgerPanel` 的「明細匯出」快捷對話框（`DialogShell`，使用 `layer="dialog"` 確保低於 `AppSelect` 下拉 `3000` 並採用 `var(--ft-surface)`）；`exportCsvClient.ts` 以 `setTimeout(..., 1000)` 延後釋放 Object URL，避免 Safari／iOS WebKit 中斷下載。保留 `LedgerToolbar` 既有年度科目矩陣 `📥 匯出 CSV` 按鈕不變。
5. **個人範圍限定與無隱私遮罩干擾** —
   - v1 排除共享帳本與共享投資簿、不發明「投資水箱」，且不套用畫面上的金額隱藏遮罩，確保匯出為可用於分析備份的真實數值。

## Consequences

- **Positive**: 零 D1 migration 與零新增相依套件即提供跨平台 Excel／Google Sheets 友善的個人明細匯出；兼顧帳號隔離、公式注入防護、負數運算正確性、Safari/iOS WebKit 下載穩定度與窄螢幕（≥ 375px）體驗。
- **Negative**: 共享帳本／共享投資簿 CSV 匯出留待後續需求；單年度匯出於單次請求內組裝，若未來出現極大規模年度資料量再考慮串流方案。
