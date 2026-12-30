# Spec 171 — Dashboard Water-Level Redesign (Direction A1)

- **狀態**：Implemented & Converged（2026-12-30）
- **ADR**：[docs/adr/171-dashboard-redesign.md](../docs/adr/171-dashboard-redesign.md)
- **分支**：`171-dashboard-redesign`

## 1. Overview & Requirements

將總覽（`/dashboard` → `apps/web/src/widgets/dashboard-workspace/`）重設計為 **方向 A1：水箱水位總覽（Water-Level Overview）**，在不新增 API 端點與不異動 D1 schema 的前提下，於首屏同時呈現「本月現金流脈搏」與「個人水箱與淨資產水位」：

- **FR-001 / FR-002（頂部脈搏與個人總淨資產）**：`DashboardPulseHeader` 顯示當月（`YYYY.MM`）、收入、支出、結餘、個人總淨資產（`tanks + portfolio + sharedBooks`，與 `/personal` `TankSummary` 及 `GET /api/stats/net-worth` 完全一致，含共享投資簿個人持有份額、排除共享帳本與個人貸款；拆解副標在 `sharedBooks !== 0` 時加列「共享持有」）、錯誤提示與 44px 記帳按鈕。頂部底色與底線採 full-bleed 寬度，內層與下方區塊統一對齊 `max-width: 1440px`。
- **FR-003–FR-006（水箱水位列與響應式溢位）**：`TankWaterLevelStrip` 僅顯示活躍個人**資產類**水箱（排除 `classification === 'liability'` 負債類水箱如信用卡；總淨資產與 `/personal` 列表不受影響），呈現名稱（掛接活躍銀行時以 `銀行名 · 水箱名` 顯示以區分跨銀行同名帳戶，並附 `title` 提示）、多語系水箱類型標籤、原生幣別餘額（外幣附 TWD 等值）與正向佔比水位條。桌機預設單列最多 4 張優先水箱（非零資產依絕對 TWD 降冪 → 零餘額依顯示名稱升冪），超過 4 個顯示原地展開／收合切換鈕（顯示總數如「顯示全部 (N)」；1280px+ 展開時具 `max-height: 45vh; overflow-y: auto` 保護）；手機（`< 768px`）改為單列橫向 `scroll-snap` 捲動列，互動連結皆達 44px 最小觸控高度。
- **FR-007（強化本月交易流水與篩選分頁）**：`MonthlyActivityPanel` 呈現 5 欄（日期／摘要連結至 `/personal?tx=`／科目／水箱／金額），鎖定緊湊欄位寬度讓摘要吸收剩餘空間，並提供「全部／支出／收入／投資」分頁篩選（含 `role="tablist"` / `role="tabpanel"`、roving `tabIndex` 與方向鍵導覽）與「查看全部 →」連結。
- **FR-008 / FR-009（本月支出分類與精簡共享）**：右側次欄依序顯示 `ExpenseBreakdownCard`（Top 5 支出科目以 `分類 - 科目` 呈現＋第 6 列「剩餘」合計 100%，並附 `title` 提示，重用 `affectsMonthProjection`、`monthStatsExcludedCategoryIds`、`toTWD`，並合併 `recentCashTx` 去重）與 `SharedCompactCard`（精簡高度、明確標示 `不進水箱` / Excluded from tanks 徽章）。
- **FR-010 / FR-011（四語系與三主題相容）**：完整覆蓋 `en` / `zh-TW` / `ja` / `ko`（`yarn check:i18n` 零缺鍵、即時切換語言同步更新水箱類型標籤）與 `water-drop` / `deep-reservoir` / `warm-paper`（全數使用 `--ft-*` 語意 token，零硬編碼色碼、零 Tailwind utility class）。

## 2. Data Model（Client View-Models）

- **`DashboardTankSnapshot` / `DashboardTankStripModel`**（`dashboardTankSnapshots.ts`）：僅含資產類水箱，`id`、`name`、`bankName`、`displayName`、`typeId`、`typeLabel`、`currency`、`balance`、`twdBalance`、`barPercent`（`[0, 100]`，0 分母安全）、`sharePercent`；以及 `all`、`visibleDefault`（上限 4）、`hiddenCount`、`hiddenSubtotalTwd`（並匯出 `buildActiveBankNameMap`、`formatTankDisplayName` 供 `tankNameMap` 共用）。
- **`DashboardActivityRow` & `ActivityFilter`**（`dashboardActivityRows.ts`）：`ActivityFilter = "all" | "expense" | "income" | "invest"`；合併本機 `transactions` 與 `recentCashTx` / `recentInvestTx`（依 `id` 去重、依日期與 `id` 降冪排序），含 `categoryLabel`、`tankLabel`、`filterKind`。
- **`ExpenseBreakdownItem` & `ExpenseBreakdownResult`**（`dashboardExpenseBreakdown.ts`）：`id`（category id / `__uncategorized__` / `__other__`）、`label`、`amountTwd`、`percent`（最大餘數法確保加總 100%）、`isOther`。

## 3. API Contract Delta（Backwards-Compatible）

- **`GET /api/stats/recent`**（`apps/web/functions/lib/mcp/dashboardRecent.ts`）：現金與投資查詢新增 `LEFT JOIN funding_locations f ON f.user_id = t.user_id AND f.id = t.source_funding_id AND f.is_deleted = 0`，於 `RecentCashRow` 與 `RecentInvestRow` 新增可選欄位 `source_funding_id?: string | null`、`funding_name?: string | null`，不破壞任何既有消費者。

## 4. Architecture & Verification

- **模組拆分**：`DashboardWorkspace.tsx`（2 個本地 `useState`）組合 `DashboardPulseHeader`、`TankWaterLevelStrip`、`MonthlyActivityPanel`、`ExpenseBreakdownCard`、`SharedCompactCard`；`useDashboardWorkspace.ts` 串接 `useMergedFundingLocations`、`useMergedTankTypes` 與 `useMergedBanks`。
- **測試與閘門**：10 個測試檔（44 tests）涵蓋 3 個純邏輯模組、`dashboardRecent`、`DashboardWorkspace`、`DashboardI18n` 與 `DashboardPage`；`biome`、`check:colors --strict`、`fallow:boundaries`、`check:i18n`、`typecheck` 全數通過。
- **ADR**：[docs/adr/171-dashboard-redesign.md](../docs/adr/171-dashboard-redesign.md)
