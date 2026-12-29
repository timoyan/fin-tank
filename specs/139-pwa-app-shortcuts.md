# 139 PWA App Shortcuts — 快速記一筆

Living spec. ADR [139](../docs/adr/139-pwa-app-shortcuts.md)。

## 1. Overview & Requirements

為已安裝的 `fin-tank` PWA 在 `manifest.webmanifest` 加入「快速記一筆」App Shortcut（並補齊所有 manifest PNG 圖示），讓使用者長按／右鍵桌面圖示（或透過深連結）即可直開總覽並自動展開個人記帳抽屜，同時保持 URL 乾淨、支援未登入導流與離線啟動。

| ID | Requirement |
|----|-------------|
| FR-001 | `manifest.webmanifest` 宣告 `"快速記一筆"`（`short_name: "記一筆"`、`description: "立即開啟個人記帳抽屜"`、`url: "/dashboard?action=record"`、`icon: "/shortcut-record-192x192.png"`） |
| FR-002 | Manifest 參照的所有靜態圖示（`/pwa-192x192.png`、`/pwa-512x512.png`、`/shortcut-record-192x192.png`）皆存在於 `apps/web/public/` 且回傳 HTTP 200（`image/png`） |
| FR-003 | 已登入使用者進入 `/dashboard?action=record`（或由 `/?action=record` 重導）時自動掛載並開啟個人記帳抽屜（`TransactionComposeHost`） |
| FR-004 | 消費 `?action=record` 後立刻以 `history.replace` 僅移除 `action`（保留兄弟查詢參數與 `hash`），關閉後重整或上一頁不會重複開啟 |
| FR-005 | 未登入使用者開啟 `/dashboard?action=record` 時保留原網址，登入完成後自動進入總覽並開啟記帳抽屜 |
| FR-006 | `urlPageUi` 正規化於 `/` 與 `/dashboard` 保留 `action=record`，剔除無效 `action` 值與非總覽頁的殘留 `action` |
| FR-007 | 離線啟動 `/dashboard?action=record` 時由既有 Service Worker（`NavigationRoute` + `ignoreSearch: true`）回落快取 app shell 並照常開啟記帳抽屜 |

## 2. Data Model

無 D1 Schema 或本地持久化模型變更。

## 3. Manifest & URL Contracts

- **Manifest Shortcut**（`apps/web/vite.config.ts` → `dist/manifest.webmanifest`）：
  `shortcuts: [{ name: "快速記一筆", short_name: "記一筆", description: "立即開啟個人記帳抽屜", url: "/dashboard?action=record", icons: [{ src: "/shortcut-record-192x192.png", sizes: "192x192", type: "image/png" }] }]`
- **URL Query Contract**（`apps/web/src/shared/lib/{uiQuery,urlPageUi}.ts`）：
  - `DASHBOARD_ACTIONS = ["record"] as const`、`DASHBOARD_UI_QUERY_KEYS = ["action"] as const`（納入 `PAGE_BOUND_UI_QUERY_KEYS`）
  - `/dashboard?action=record` / `/?action=record` → 自動開啟抽屜並 replace 成 `/dashboard`（保留兄弟參數與 `#hash`）
  - `/dashboard?action=invalid` / `/personal?action=record` / `/share?action=record` / `/more?action=record` → 清除 `action`，不開啟抽屜

## 4. Architecture & ADR Link

決策見 [ADR 139](../docs/adr/139-pwa-app-shortcuts.md)。相關檔案：

- `apps/web/vite.config.ts` — `VitePWA.manifest.shortcuts` 與 leading `/` 圖示路徑
- `apps/web/public/{pwa-192x192,pwa-512x512,shortcut-record-192x192}.png` — 「The Daily Desk」色票實體 PNG 圖示
- `apps/web/src/shared/lib/uiQuery.ts` & `apps/web/src/shared/lib/urlPageUi.ts` — `DASHBOARD_ACTIONS`、`DASHBOARD_UI_QUERY_KEYS` 與 `/`／`/dashboard` 正規化
- `apps/web/src/pages/dashboard/ui/DashboardPage.tsx` — 單次消費 `?action=record` 遞增 `openNonce` 並以 `replace` 清鍵（維持 1 個 `useState`）
- `apps/web/src/shared/lib/urlPageUi.test.ts`、`apps/web/src/pages/dashboard/ui/DashboardPage.test.tsx`、`apps/web/e2e/pwa-shortcuts.spec.ts` — 單元、RTL 與 Playwright E2E（4/4）
