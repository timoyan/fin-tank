# ADR 171 — Dashboard Water-Level Overview Redesign (Direction A1)

- **日期**：2026-12-30
- **狀態**：Accepted
- **Living Spec**：[specs/171-dashboard-redesign.md](../../specs/171-dashboard-redesign.md)

## 背景

舊版總覽（`/dashboard`）僅顯示當月收入／支出／結餘、3 欄簡易流水表（日期／摘要／金額）與佔去約 35% 寬度卻常為空白的「共享」欄，既未回答核心問題「錢現在在哪裡（水箱水位與個人淨資產）」，也浪費了已在 `useDashboardWorkspace` 取得的淨資產與投資流水資料。

## 決策

1. **採「方向 A1：水箱水位總覽」四區架構（零新增 API、零 DB 異動）**
   - **頂部全寬脈搏帶（`.ft-overview-pulse`）**：背景與底線採 full-bleed 橫跨主畫面，內層對齊 `max-width: 1440px`；並排呈現當月收入／支出／結餘、個人總淨資產（`tanks + portfolio + sharedBooks`，與 `/personal` `TankSummary` 及 `GET /api/stats/net-worth` 一致，包含共享投資簿個人持有份額、排除共享帳本與個人貸款）與 44px 主記帳鈕。
   - **水箱水位列（`TankWaterLevelStrip`）**：僅顯示活躍資產類水箱（排除信用卡等 `classification === 'liability'` 負債類水箱，不影響總淨資產與 `/personal`），掛接活躍銀行時以 `銀行名 · 水箱名` 顯示以區分跨銀行同名帳戶；桌機預設單列最多 4 張（非零資產依絕對 TWD 餘額降冪，零餘額殿後），超過 4 個提供原地展開／收合切換鈕（僅顯示總數如「顯示全部 (N)」）；手機（`< 768px`）改為單列橫向 `scroll-snap` 滑動列。
   - **強化本月交易流水（`MonthlyActivityPanel`）**：擴充為 5 欄（日期／摘要／科目／水箱／金額），並將日期／科目／水箱／金額鎖定緊湊不換行寬度讓摘要吃掉剩餘空間；內建「全部／支出／收入／投資」分頁篩選（含 `role="tablist"` / `role="tabpanel"` 與方向鍵切換）。
   - **右側精簡次欄**：上方為本月 Top 5 支出分類（以 `分類 - 科目` 呈現）＋「剩餘」水平佔比條（重用 `affectsMonthProjection`、`monthStatsExcludedCategoryIds`、`toTWD`），下方為精簡共享卡並強制標註 `不進水箱` 徽章。
2. **補齊冷啟動／無本地快取時的水箱與支出資料來源**
   - `GET /api/stats/recent`（`apps/web/functions/lib/mcp/dashboardRecent.ts`）於現金與投資查詢補上租戶隔離的 `LEFT JOIN funding_locations`（回傳可選 `source_funding_id` 與 `funding_name`），向後相容既有消費者。
   - `buildDashboardExpenseBreakdown` 合併本機 `transactions` 與 `recentCashTx`（以 `id` 去重），且 `useDashboardWorkspace` 接上既有 `useMergedFundingLocations`、`useMergedTankTypes` 與 `useMergedBanks`，確保剛登入總覽即刻顯示完整水箱（含銀行前綴）與支出分布。
3. **Anti-God Component 與 Design System 紀律**
   - `DashboardWorkspace.tsx` 僅保留 2 個本地 `useState`（`tanksExpanded`、`activityFilter`），拆分 5 個純展示子元件與 3 個純計算模組，全數沿用 `--ft-*` 語意 token 相容 3 套主題（`water-drop` / `deep-reservoir` / `warm-paper`）與 4 語系（`en` / `zh-TW` / `ja` / `ko`）。

## 後果

- **正面**：首屏一次回答「錢在哪裡」與「本月發生什麼」；零新增網路請求與零 D1 migration；桌機超寬螢幕與手機小螢幕皆無破版或空白浪費。
- **維運注意**：後續若實作科目月預算（Spec `172`），可直接掛載於 `ExpenseBreakdownCard` 對應科目列顯示預算消耗進度。
