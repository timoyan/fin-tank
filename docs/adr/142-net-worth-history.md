# ADR 142: 淨資產時間軸走勢圖（D1 月度快照、純讀取 GET 與 Cron 排程每月 1 號封存）

**Date**: 2026-12-19  
**Status**: Accepted  

## Context

總覽 `GET /api/stats/net-worth` 僅回傳當下單一時點的資產水箱、個人投資持倉與共享投資權益，無法回溯過去 12 個月的淨資產成長曲線與資產配置變化；同時因個人投資估值與現行匯率未保留每日歷史價格切片，無法從過去交易流水可靠反推歷史月底淨值，必須留存月度快照。此外，若每次開啟「資產」分頁皆執行即時計算並寫入 D1，既增加讀取延遲與寫入次數，亦會在整月未開啟應用時漏掉該月快照。

## Decision

1. **新增獨立 D1 快照表 `net_worth_snapshots`（`PRIMARY KEY (user_id, year_month)`）** —
   - 以台北時區（`Asia/Taipei`）曆月 `YYYY-MM` 為鍵，分別儲存四項折合新台幣（`TWD`）組成：`tanks_twd`（僅 `classification === 'asset'` 資產水箱，嚴格排除負債／信用卡水箱）、`portfolio_twd`、`shared_books_twd` 與獨立彙總的 `loans_twd`（進行中 `open` 貸款以現行匯率換算），搭配 `source`（`'auto'`｜`'manual'`）與 `captured_at`；增量遷移腳本為 `sql/migrate_net_worth_snapshots_142.sql`。
   - 衍生總額 `total_twd = tanks + portfolio + shared_books` 與 `net_after_loans_twd = total_twd - loans_twd` 由 `currency.js` 計算，不重複入庫。主線預設維持總覽口徑（不扣貸款），於區間內存在貸款時提供「扣除貸款餘額（資產 − 貸款）」切換開關。
2. **純讀取 `GET` ＋ 輕量 Cron Worker 每月 1 號封存上個月（方案 B）** —
   - `GET /api/stats/net-worth-history` 採嚴格**純讀取**（僅 `SELECT` 既有一覽，不做任何即時資產計算或 D1 寫入）。
   - 新增獨立輕量排程 Worker `apps/cron`（`@fin-tank/cron`／`fin-tank-cron`，`[triggers] crons = ["5 16 * * *"]` 即台北 `00:05`），僅於台北日期 1 號呼叫 Pages 內部端點 `POST /api/internal/cron/net-worth-snapshot`（以 SHA-256 固定時間比對 `Bearer CRON_SECRET`，未設定時 fail-closed 回 `503`；`now_ms` 僅在測試環境 `IS_TEST === "1"` 採信）。
   - 單一資產與貸款計算邏輯完全保留於 `apps/web/functions/lib/mcp/netWorthHistory.ts`（整批僅查一次匯率、逐帳號錯誤隔離與 `console.error` 記錄），透過 `ON CONFLICT ... WHERE net_worth_snapshots.source = 'auto'` 原子寫入上個台北曆月（`previousTaipeiMonth`），嚴格保護使用者手動（`'manual'`）歷史紀錄。
3. **手動即時拍攝與 `DialogShell` 置中彈窗維護** —
   - 保留「立即拍攝本月快照」／「立即更新本月快照」（`POST /api/stats/net-worth-history`）與補登／編修／刪除任意過去及當月快照（`PUT`／`DELETE /api/stats/net-worth-history/[month]`，拒絕未來月份與 `user_id` 越權）。
   - `useNetWorthHistoryQuery` 僅在掛載「資產」分頁時懶查詢；變更成功直接透過 `queryClient.setQueryData` 更新快取（避免刪除當月觸發額外讀取）。新增／編修表單（獨立受控 `NetWorthSnapshotForm`）與刪除確認皆以系統共用 `<DialogShell layer="dialog" />` 置中彈窗呈現，錯誤橫幅置入開啟中之彈窗內。
4. **FSD 分層、純 SVG 視覺與隱私遮罩** —
   - 共用純模型（區間篩選 `6m`/`12m`/`all`、成長與配置計算、月曆比例 X 軸座標與負值 `0` 基準線）置於 `apps/web/src/shared/model/finance/netWorthHistory.ts`；UI 置於 `apps/web/src/features/month-report/ui/NetWorth*` 並掛載於 `LedgerPanel`「資產」分頁，零新增第三方圖表套件、遵守 Daily Desk 設計 token 與 `useAmountsVisible()` 全域隱藏金額遮罩，手機 ≥ 375px 無水平溢位。

## Consequences

- **Positive**: 開啟「資產」分頁達成零即時計算純讀取，且即使整月未開啟應用仍能在次月 1 號自動留存完整月度快照；同時兼顧歷史基準補登、貸款口徑切換與置中彈窗操作體驗。
- **Negative**: 正式環境上線需額外部署 `fin-tank-cron` Worker、對 Pages 與 Cron Worker 設定相同 `CRON_SECRET`，並對遠端 D1 執行增量遷移 `sql/migrate_net_worth_snapshots_142.sql`；因未保存每日歷史股價／匯率，變更過往流水僅影響手動「拍攝／更新本月快照」與手動編修之歷史快照，不會回溯重算既有過去月份。
