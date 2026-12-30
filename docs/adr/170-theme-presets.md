# ADR 170 — Single-Source Multi-Theme Token Presets & Cross-Device Account Sync

- **日期**：2026-12-30
- **狀態**：Accepted
- **Living Spec**：[specs/170-theme-presets.md](../../specs/170-theme-presets.md)

## 背景

Fin Tank 原先於憲章原則 VI 鎖定單一暖紙本配色（「The Daily Desk」），但與 **Fin Tank（水箱／水滴）** 品牌意象脫節，且 `favicon.svg` 仍遺留紫色閃電圖示。使用者希望導入符合水滴意象的配色（`water-drop` 預設與低眩光 `deep-reservoir`），同時保留既有 `warm-paper` 於設定頁自由切換並支援跨裝置同步。

## 決策

1. **修訂憲章原則 VI（v2.0.0 → v2.1.0）為封閉式三組 Token 預設**
   - 保留單一真相來源 `apps/web/theme/ft-token-values.ts`，擴充 `ftThemePalettes`（`water-drop` / `deep-reservoir` / `warm-paper`）。
   - `apps/web/panda.config.ts` 將 `tokens.colors.ft.*` 改指向 `var(--ft-*)`，並在 `globalCss` 輸出 `:root`（預設 `water-drop`）與 `[data-theme="..."]` 區塊，使 Panda recipes 與 inline `var(--ft-*)` 一次切換，零 React ThemeProvider Context 重繪成本。
   - 採用屬性選擇器 `[data-theme="..."]`（而非僅 `:root[data-theme="..."]`），讓 `ThemeSwitcher` 預覽色票卡可直接以 `data-theme={preset}` + `var(--ft-*)` 渲染三套縮圖，維持 `apps/web/src/` 零硬編碼色碼（`yarn check:colors --strict`）。
2. **以 `users.theme` + `GET`/`PATCH /api/auth/me` 實作跨裝置同步**
   - 主題偏好屬帳號層級輕量設定（同 `nickname`），直接加欄位 `users.theme`（`DEFAULT 'water-drop'` + `CHECK` 約束）並沿用既有 `/api/auth/me`，不膨脹財務 LWW `/api/sync` 通道。
   - 前端搭配 `localStorage["ft-theme"]` 與 `apps/web/index.html` 同步 inline pre-paint script，確保重整零 FOUC 且同步更新 `<meta name="theme-color">`。
   - `useSessionBootstrap.ts` 於啟動、`onAuthenticated`、`refreshUser` 與 `visibilitychange` 皆以 `getLocalThemeSelectionVersion()` 防護遠端舊回應覆蓋本地較新點擊。

## 後果

- **正面**：全站一處改色即同步所有路由與 Panda recipes；重整零閃爍；新舊裝置登入自動同步；移除紫色閃電並統一水滴品牌識別。
- **維運注意**：既有正式庫升級須套用 `sql/migrate_user_theme_170.sql` 為 `users` 補上 `theme` 欄位。
