# ADR 139: PWA App Shortcuts（長按桌面圖示「快速記一筆」）

**Date**: 2026-12-17  
**Status**: Accepted  

## Context

記帳是個人財務最頻繁的日常動作。使用者將 `fin-tank` 安裝為手機或桌機 PWA 後，希望長按（或右鍵）桌面圖示即可直接點擊「快速記一筆」，開站當下自動打開個人記帳抽屜，省去進入總覽後再點「記帳」的步驟；同時須兼顧離線啟動、未登入導流、既有 URL 正規化與所有 manifest 圖示可達（不回 404）。

## Decision

1. **沿用 `/dashboard?action=record` 而不新增獨立路由** — `dist/dashboard.html` 已由 `spa-shell-pages.mjs` 產出供 Cloudflare Pages clean URL 提供服務，直接於總覽頁消費 `?action=record` 即可無縫複用既有的 `TransactionComposeHost`，並避免新增額外路由與關閉後的去向歧義。
2. **將 `action` 納入 `urlPageUi` 頁面鍵契約並兼容 `/` 重導** — 於 `uiQuery.ts` 匯出 `DASHBOARD_ACTIONS = ["record"]` 與 `DASHBOARD_UI_QUERY_KEYS = ["action"]` 納入 `PAGE_BOUND_UI_QUERY_KEYS`，於 `urlPageUi.ts` 讓 `/` 與 `/dashboard` 共同白名單允許 `action=record`（並剔除無效值與非總覽頁的殘留 `action`）。之所以必須同時放行 `/`，是因為 `AuthenticatedApp` 內的 `useUrlPageUiSync` 會在子層 `<Navigate to="/dashboard" replace />` 後同一 commit 執行，若 `/` 不在允許集合中會把 `/?action=record` 洗成 `/` 覆蓋掉重導。
3. **單次觸發並以 `history.replace` 清理（保留兄弟查詢與 hash）** — `DashboardPage.tsx` 維持單一 `useState`（`openNonce`），在 `useEffect` 偵測 `action === "record"` 時遞增 `openNonce` 並僅刪除 `action` 鍵、保留其餘查詢與 `location.hash` 後以 `replace: true` 寫回網址，確保關閉抽屜後重新整理或按上一頁不會誤觸重開，也支援留在 `/dashboard` 時再次觸發捷徑。
4. **補齊「The Daily Desk」色票實體 PNG 圖示** — 於 `apps/web/public/` 產製真實 `pwa-192x192.png`、`pwa-512x512.png` 與磚紅 `+` 捷徑圖示 `shortcut-record-192x192.png`，並於 `vite.config.ts` 的 `VitePWA.manifest.shortcuts` 指向 `/shortcut-record-192x192.png`（符合 Android Chrome／桌面 PWA 對捷徑點陣 PNG 的要求，且由既有 Workbox `globPatterns` 自動 precache，離線同樣可用）。

## Consequences

- **Positive**: Android（Chrome／Edge）與桌機 PWA 原生支援長按／右鍵圖示「快速記一筆」；iOS 使用者亦可用同一條 `/dashboard?action=record` 深連搭配 Apple「捷徑（Shortcuts）」達成單鍵直開記帳；既有 `manifest.icons` 的 PNG 404 亦一併補齊；無後端或 D1 變更。
- **Negative**: iOS Safari 桌面 PWA 目前系統本身未將 `manifest.shortcuts` 顯示於長按選單中（需仰賴 Apple「捷徑」App 開啟同一 URL）；v1 僅收錄最高頻的「快速記一筆」，其餘捷徑留待日後需求再擴充。
