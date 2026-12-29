# 144 個人 CSV 明細匯出（含 UTF-8 BOM）

Living spec. ADR [144](../docs/adr/144-csv-export.md)。

## 1. Overview & Requirements

提供個人帳務三類互斥且完備（MECE）的 CSV 明細匯出（日常流水、投資交易明細、配息明細），支援指定單月或全年度，輸出含 UTF-8 BOM、CRLF 換行與 RFC 4180 跳脫的檔案，確保 Excel（Windows／macOS）與 Google Sheets 開啟中文無亂碼且負數支出可直接加總。零 D1 schema 變更，保留既有統計報表年度科目矩陣 `📥 匯出 CSV` 按鈕不變。

| ID | Requirement |
|----|-------------|
| FR-001 | 支援三類互斥且完備（MECE）之個人資料集：`transactions`（日常流水：`NULL`／`cash` 含轉帳）、`investments`（投資交易明細：`buy`／`sell`／`fee`／`realized`）、`dividends`（配息明細：`dividend` 並區分 `現金`／`再投資`） |
| FR-002 | 支援 `month`（指定 `year` + `month`）與 `year`（`1970..2100` 全年度）兩種期間，直接自遠端 D1 讀取完整歷史紀錄 |
| FR-003 | 輸出符合 RFC 4180 之 CSV：開頭含 UTF-8 BOM（`\uFEFF`）、換行採 CRLF（`\r\n`）、空期間仍含完整表頭列、固定排序 `(date DESC, id DESC)` |
| FR-004 | 排除軟刪除交易（`is_deleted = 1`），但保留已軟刪除之群組、科目、資金帳戶、銀行、持倉與標的歷史名稱（缺失時回填「已移除標的」） |
| FR-005 | 折合台幣沿用既有投影規則：優先使用交易鎖定 `exchange_rate`，缺漏或為 `0` 時回退全域匯率 |
| FR-006 | 僅對文字欄位執行公式注入中和（首字元為 `=`、`+`、`-`、`@`、`\t`、`\r` 前綴 `'`）；數值欄位維持未加引號之有限數值以保持負數可加總 |
| FR-007 | 強制認證與嚴格 `user_id` 帳號隔離，回應帶 `Cache-Control: no-store` 與確定性 ASCII 檔名 `fin-tank-<dataset>-<YYYY|YYYY-MM>.csv` |
| FR-008 | 統一於「設定 → 資料」（桌機／手機共用）提供匯出區塊，並於統計報表新增「明細匯出」快捷對話框（自動帶入當前年份與分頁對應資料集），既有年度科目矩陣匯出維持不變 |
| FR-009 | 離線或未登入時停用按鈕並顯示提示；下載完成顯示筆數回饋（0 筆顯示空期間提示），失敗顯示錯誤警示 |
| FR-010 | 窄螢幕（≥ 375px）無水平溢位，全面複用 `AppSelect`、`DialogShell`、`.ft-btn.ft-btn--panel-primary` 與 `--ft-*` tokens（零裸 hex／零 Tailwind） |
| FR-011 | 零 D1 schema 變更；僅涵蓋個人帳務（排除共享帳本與共享投資簿），不新增「投資水箱」概念；匯出不受畫面金額隱藏遮罩影響 |

## 2. Data Model

零資料表新增或異動，唯讀投影自既有 `transactions`、`categories`、`category_groups`、`funding_locations`、`banks`、`positions`、`instruments` 與 `system_configs`。

- **查詢參數驗證（`parseExportCsvParams`）**：
  - `dataset`：`transactions`｜`investments`｜`dividends`
  - `period`：`month`｜`year`
  - `year`：精確 `/^\d{4}$/` 且 `1970 <= year <= 2100`
  - `month`：`period === "month"` 時必填，精確 `/^(0?[1-9]|1[0-2])$/`；`period === "year"` 時忽略
- **欄位結構**：
  - `transactions`（12 欄）：`日期,類型,群組,科目,來源帳戶,轉入帳戶,幣別,原幣金額,鎖定匯率,折合台幣,備註,交易ID`
    - 類型判定：`dest_funding_id != null` → `轉帳`；否則 `amount > 0` → `收入`、`amount < 0` → `支出`、`0` → `其他`。
  - `investments`（13 欄）：`日期,交易類型,標的代號,標的名稱,資產類型,數量,幣別,原幣金額,鎖定匯率,折合台幣,資金帳戶,備註,交易ID`
    - `kind === "buy"` 且 `id.startsWith("drip-")` → `配息再投資買入`；資產類型 `stock`/`etf`/`fund` → `股票`/`ETF`/`基金`。
  - `dividends`（11 欄）：`入帳日期,標的代號,標的名稱,幣別,原幣配息金額,鎖定匯率,折合台幣,領息方式,入帳帳戶,備註,交易ID`
    - 領息方式：`id.startsWith("div-") && dripBuyIds.has("drip-" + id.slice(4))` → `再投資`，否則 `現金`。

## 3. API Contracts

- **`GET /api/export/csv?dataset={transactions|investments|dividends}&period={month|year}&year={YYYY}[&month={1..12}]`**
  - 未登入：`401`（`requireUser`）
  - 參數錯誤：`400` JSON `{ error }`（`"dataset 須為 transactions、investments 或 dividends"` / `"period 須為 month 或 year"` / `"year 須為 1970–2100 整數"` / `"month 須為 1–12 整數"`）
  - 成功：`200`
    - `Content-Type: text/csv; charset=utf-8`
    - `Content-Disposition: attachment; filename="fin-tank-<dataset>-<YYYY|YYYY-MM>.csv"`
    - `Cache-Control: no-store`
    - `X-Export-Row-Count: <non-negative integer>`
    - Body：UTF-8 BOM `\uFEFF` + 表頭列 + CRLF 分隔資料列

## 4. Architecture & ADR Link

決策見 [ADR 144](../docs/adr/144-csv-export.md)。相關檔案：

- **後端**：`apps/web/functions/lib/csvExport.ts`、`apps/web/functions/api/export/csv.ts`
- **前端 FSD slice**：`apps/web/src/features/export-csv/{index.ts,lib/exportCsvClient.ts,ui/CsvExportSection.tsx}`
  - `exportCsvClient.ts` 以 `setTimeout(() => URL.revokeObjectURL(url), 1000)` 延後釋放 Blob URL（相容 Safari／iOS WebKit）。
- **掛載點（widgets）**：
  - `apps/web/src/widgets/settings-drawer/ui/SettingsDrawer.tsx`（`tab === "data"`）
  - `apps/web/src/widgets/month-report/ui/LedgerPanel.tsx`（`DialogShell` `layer="dialog"`、`background: "var(--ft-surface)"`）
- **測試**：`csvExport.test.ts`、`csv.api.test.ts`、`exportCsvClient.test.ts`、`CsvExportSection.test.tsx`、`LedgerPanel.test.tsx`
