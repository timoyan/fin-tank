# ADR 141: 年度配息報表與股息月曆（專用 D1 統計端點與退休覆蓋率共用模型）

**Date**: 2026-12-17  
**Status**: Accepted  

## Context

完成 `137-personal-dividend-record` 後，使用者雖可於單一基金／ETF 持倉詳情查看累計配息，但缺乏跨標的、跨月份的年度股息月曆、現金與配息再投資（DRIP）拆解，以及「月均配息對日常支出與退休月生活費覆蓋率」的全局指標。因 `106-invest-slim-pull` 刻意不在本地同步全量歷史流水，報表聚合須直接由 Cloudflare D1 提供，同時須遵守 FSD 同層零相依（`features/month-report` 與 `features/retirement-plan` 不可互引）與零 SQL schema 變更原則。

## Decision

1. **新增獨立統計端點 `GET /api/stats/dividend-year?year=YYYY`（不動 `/api/stats/invest-year`）** —
   - 後端 `apps/web/functions/lib/mcp/dividendYearStats.ts` 與 `apps/web/functions/api/stats/dividend-year.ts` 僅讀取既有的 `transactions`、`positions`、`instruments` 與 `exchange_rates`（零新表、零遷移）。
   - 掛載於 `queryKeys.personal.stats.dividendYear(year)`（`["personal", "stats", "dividend-year", year]`），自動受既有 `queryKeys.personal.stats.all` 失效機制管理；同時避免 `/retirement` 為了取得當年度配息而被迫下載買賣交易，並維持 MCP `get_invest_year` 回傳契約 100% 相容。
2. **精準辨識 DRIP 與完整保留已清倉／已移除標的歷史配息** —
   - 僅聚合 `is_deleted = 0 AND kind = 'dividend'` 且 `date` 屬指定年份之個人交易；以同年活躍 `drip-*` 買入交易 ID 集合比對 `div-${rest}` ↔ `drip-${rest}` 標記 `is_drip`，絕不將 `drip-*` 重複計入配息總額。
   - 不因持倉賣光（`quantity = 0`）或事後軟刪標的而丟失歷史配息；若標的已無法對應，依幣別分桶（`__removed__:${currency}`，顯示「已移除標的」）避免多幣原幣金額混加。
3. **共用覆蓋率純邏輯與隱私遮罩 Hook 下沉至 `shared/`（嚴守 FSD 邊界）** —
   - 將 `computeDividendCoverage`、`buildMonthlyDividendSeries` 與 `EMPTY_DIVIDEND_YEAR_STATS` 置於 `apps/web/src/shared/model/finance/dividendReport.ts`，讓 `features/month-report` 與 `features/retirement-plan` 採用 100% 一致的覆蓋率公式（全年攤提 `total_twd / 12` 為主、當年度附 YTD 月均；進度條視覺封頂 100%、文字如實顯示 >100%、分母 ≤ 0 優雅回傳 `null` 顯示 `—`）。
   - 將 `AMOUNTS_VISIBLE_KEY`／`readAmountsVisible()` 上提至 `shared/lib/displayMoney.ts` 並抽出 `shared/lib/useAmountsVisible.ts`（監聽 `storage` 事件含 `e.key === null` 之跨分頁清除），供月報「配息」分頁、退休配息摘要與 `TankSummary` 共用。
4. **複用單一 `/api/stats/year` 查詢與既有 Daily Desk 表格／SVG 元件** —
   - `useMonthReportWorkspace` 從既有單次 `/api/stats/year` 查詢同步產出 `projections` 與 `yearExpenseMonths`（保留既有 `projectionsFromYearStats` 匯出不變），不增加額外 HTTP 請求。
   - 擴充 `MonthReportTableLayout` 支援選配 `trailingColumns` 與 `autoHeight`（使桌面標的 × 12 月矩陣在「配息」分頁垂直捲動容器內自然展開，且不影響既有收支／投資／銀行分頁）；圖表採純 SVG＋語意化 `<button aria-pressed>`，零新增第三方圖表套件。

## Consequences

- **Positive**: 零 SQL 遷移與零額外相依套件即提供桌機／手機（≥ 375px）完整年度配息報表、12 個月互動股息月曆、標的貢獻拆解與 `/retirement` 唯讀配息覆蓋進度，且不更動既有退休試算引擎與共享投資簿。
- **Negative**: 預估未來尚未發放之除息日曆與配息明細 CSV 匯出留待後續獨立功能實作；報表資料依賴 D1 查詢（與既有 `/api/stats/year`、`/api/stats/invest-year` 一致）。
