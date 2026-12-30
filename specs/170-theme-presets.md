# 170 — Multi-Theme Appearance Presets (`water-drop` / `deep-reservoir` / `warm-paper`)

- **狀態**：已落地（Converged）
- **日期**：2026-12-30
- **ADR**：[docs/adr/170-theme-presets.md](../docs/adr/170-theme-presets.md)
- **憲章修訂**：[`.specify/memory/constitution.md`](../.specify/memory/constitution.md) 原則 VI（v2.0.0 → v2.1.0）

## 摘要

為 Fin Tank Web SPA 建立單一來源（`apps/web/theme/ft-token-values.ts` → Panda CSS `[data-theme="..."]`）的三套精選淺色外觀主題：

1. **`water-drop`（澄澈水滴，預設）**：霧藍白畫布、純白卡片、深海藍側欄（`#0f2438`）與澄澈水滴藍主色（`#0369a1`）。
2. **`deep-reservoir`（靜謐蓄水池）**：低眩光冷石板畫布、淺霧白卡片、深青灰側欄（`#122933`）與沉穩深水青主色（`#0e6b7f` / `#115e59` / `#0d6860`）。
3. **`warm-paper`（暖紙本）**：100% 保留原有米褐／奶油紙／深咖啡「The Daily Desk」配色。

三套主題皆滿足 WCAG AA 對比度（≥ 4.5:1 一般文字、≥ 3:1 大字與控制項），並維持零裸色碼規範（`yarn check:colors --strict`）。

## 核心行為與邊界

- **零閃爍首繪還原與動態狀態列**：`apps/web/index.html` 於首屏同步讀取 `localStorage["ft-theme"]`，驗證白名單後寫入 `<html data-theme="...">` 與 `<meta name="theme-color">`，`apps/web/src/app/main.tsx` 與 `apps/web/src/shared/theme/index.ts` 保持執行期同步。
- **跨裝置帳號同步**：
  - D1 `users` 表新增 `theme TEXT NOT NULL DEFAULT 'water-drop' CHECK (theme IN ('water-drop', 'deep-reservoir', 'warm-paper'))`（增量遷移：[sql/migrate_user_theme_170.sql](../sql/migrate_user_theme_170.sql)）。
  - `GET /api/auth/me` 回傳正規化後的 `user.theme`；`PATCH /api/auth/me` 驗證 `{ theme }`（非法值回 `400 INVALID_THEME`）並寫入 D1。
  - `useSessionBootstrap.ts` 於啟動載入、首次登入（`onAuthenticated`）、`refreshUser()` 與分頁前景回切（`visibilitychange`）同步套用遠端主題，搭配 `getLocalThemeSelectionVersion()` 競態防護與登出／卸載守衛。
- **設定頁外觀切換器與 4 語系**：`apps/web/src/shared/ui/ThemeSwitcher.tsx` 掛載於 `GeneralSettingsTab.tsx`，以 `<fieldset>` + `aria-pressed` 呈現三組 `data-theme={preset}` 色票預覽卡（零硬編碼 hex），具樂觀切換、快速連點序號防護與非阻斷同步失敗提示；完整補齊 `en` / `zh-TW` / `ja` / `ko` `shell.json`。
- **水滴品牌圖示與 PWA Manifest**：替換舊紫色閃電 `favicon.svg` 與 `pwa-192x192.png`、`pwa-512x512.png`、`shortcut-record-192x192.png` 為 Fin Tank 水滴徽章；`apps/web/vite.config.ts` manifest 名稱更新為 `Fin Tank` 並跟隨預設 `water-drop` 色票。

## 驗證

- `npx biome check --error-on-warnings .`（0 errors / 0 warnings）
- `npx yarn check:colors --strict`、`npx yarn fallow:boundaries`、`npx yarn check:i18n`、`npx yarn typecheck`、`npx yarn build`
- 單元／RTL 測試（`theme.test.ts`、`ThemeSwitcher.test.tsx`、`GeneralSettingsTab.test.tsx`、`useSessionBootstrap.test.tsx` — 22/22）
- Workers D1 API 測試（`functions/api/auth/theme.api.test.ts` — 3/3）
