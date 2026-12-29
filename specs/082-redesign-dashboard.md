# Feature Specification: 重新設計總覽

**Feature ID**: 082
**Created**: 2026-09-21
**Status**: Implemented

## 1. Overview & Requirements

### Context

登入後的第一眼是總覽。使用者要不捲動就讀到淨資產（水箱、個人持倉、共享持有分開）、本月收入、支出、結餘，並在這一頁按「記帳」。下方仍保留近期交易、近期投資、進行中共享帳本、進行中共享投資。不改計算、不加訂閱、不改原生 App。

### Functional Requirements

- **FR-001**: 總覽仍是登入預設頁，路徑與導覽名稱維持「總覽」。
- **FR-002**: 淨資產是頁面上視覺權重最高的數字，標明台幣合計。計算與改版前相同（含水箱、個人持倉市值、共享持有；不含負債）。
- **FR-003**: 水箱、個人持倉、共享持有三塊都顯示，包含 0。
- **FR-004**: 本月同時顯示月份、收入、支出、結餘。支出以正數顯示。結餘＝收入 − 支出絕對值，可正、可負、可零。
- **FR-005**: 「記帳」留在總覽，打開與個人頁相同的記帳流程，寫入同一套日常流水。人不離開總覽。
- **FR-006**: 四塊列表的筆數範圍、空狀態文案與目的地與改版前相同。
- **FR-007**: 桌機左欄兩種近期流水、右欄兩種進行中共享。窄螢幕單欄順序：淨資產、本月、記帳、近期交易、近期投資、共享帳本、共享投資。
- **FR-008**: 約 1280×800 與約 390×844 的第一屏同時看得到淨資產、本月三個數字與「記帳」，且不需橫向捲動。
- **FR-009**: 個人、共享、排程、設定、月度統計的用途不變。月度統計的圖不搬到總覽。
- **FR-010**: 不新增資料種類。原生 App 總覽不在範圍。

### Success Criteria

- **SC-001**: 上述兩種視窗，0 次捲動能讀到淨資產、本月三數字並點到「記帳」。
- **SC-002**: 從按下「記帳」到表單出現，頁面切換次數為 0。
- **SC-003**: 同一帳號的淨資產、本月收入、本月支出、四份列表筆數與目的地與改版前一致。
- **SC-004**: 390 寬不需橫向捲動就能讀完淨資產與本月三數字。

### Edge cases

無資料時金額為 0、三塊仍在、列表用原本空狀態，仍可記帳。淨資產為負用既有負向色。支出以負數儲存時畫面取絕對值。

## 2. Data Model

沒有新表或新欄位。

| 畫面 | 來源 | 規則 |
|------|------|------|
| 淨資產合計與三塊 | `getPersonalNetWorthTwd` 的 `total`、`tanks`、`portfolio`、`sharedBooks` | 與改版前相同；不含負債；0 也顯示 |
| 本月收入／支出 | `getMonthProjection`，系統科目排除不變 | 支出顯示絕對值 |
| 結餘 | 僅畫面 | 收入 − 支出絕對值；不寫回交易 |
| 近期交易／投資 | 既有列表函式 | 空狀態「尚無交易」「尚無投資流水」 |
| 進行中共享 | 未關閉帳本與進行中投資簿 | 目的地 `/share?ledger=`、`/share?book=` |

## 3. Layout Contract

已登入網頁 `/dashboard`。

第一屏：淨資產 (TWD) 與合計、三塊、本月收支與月份、收入、支出、結餘、「記帳」。

窄螢幕由上到下：淨資產與三塊、本月與記帳、近期交易、近期投資、共享帳本、共享投資。桌機淨資產與本月並排；流水在左、共享在右。

記帳按鈕不改路由。表單與個人頁相同。hero 不再放「查看匯率表」與「前往個人工作區」。

## 4. Architecture & ADR Link

版面在 `dashboard-workspace`。記帳抽屜的 host 在 `transaction-list`，由 `pages/dashboard` 在第一次按下時掛上，避免 widget 同層互引。視覺用 `index.css` 的 `.ft-dashboard-hero*` 與既有 `--ft-*`。

- **Code**: `apps/web/src/widgets/dashboard-workspace/ui/DashboardWorkspace.tsx`、`apps/web/src/pages/dashboard/ui/DashboardPage.tsx`、`apps/web/src/widgets/transaction-list/ui/TransactionComposeHost.tsx`、`apps/web/src/index.css`
- **ADR**: See [ADR 082: 重新設計總覽](../docs/adr/082-redesign-dashboard.md)
