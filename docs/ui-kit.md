# UI kit（元件／class／token 索引）

**用途：** 做 UI 前先對照本表，複用既有元件與 theme，避免新皮／新色碼。  
**強制流程：** [`.cursor/rules/ui-reuse.mdc`](../.cursor/rules/ui-reuse.mdc)。  
**治理：** [`.specify/memory/constitution.md`](../.specify/memory/constitution.md) 原則 **VI**。  
**窄螢幕細節：** [`mobile-ui.md`](./mobile-ui.md)。**模式補充：** [`patterns.md`](./patterns.md) §5。

視覺真相來源以 **`apps/web/theme/ft-token-values.ts`**（raw）→ Panda codegen（`--ft-*` + recipes／legacy BEM）為準；layout／feature 細節仍可在 `apps/web/src/index.css`。日常優先 `@/shared/ui/panda` 的 `css`／recipes，或既有 class／`ft` 常數。前端在 `apps/web/`；`@/` 相對該 package 的 `src/`。

---

## 1. 共用 React 元件

| 需求 | 使用 | 路徑 |
|------|------|------|
| 下拉選單 | `AppSelect` | `@/shared/ui/AppSelect` |
| 語系切換器（系統預設＋`en` / `zh-TW` / `ja` / `ko`） | `LanguageSwitcher` | `@/shared/ui/LanguageSwitcher`（`compact` / `default` / `rail` 三版，預設跟隨瀏覽器語系；供登入頁、桌機側欄、設定一般分頁與手機更多帳號面板共用） |
| 外觀主題切換器（`water-drop` / `deep-reservoir` / `warm-paper`） | `ThemeSwitcher` | `@/shared/ui/ThemeSwitcher`（搭配 `@/shared/theme` runtime；預覽色票以 `data-theme={preset}` + `--ft-*` 驅動，無硬編碼色碼，並同步至 `users.theme`） |
| 日期欄（桌機自訂彈窗／手機原生） | `DateField` | `@/shared/ui/DateField`（`.ft-dp-*`／`.date-field`；`pointer: fine` 展開自訂日曆） |
| 月份欄（桌機自訂彈窗／手機原生） | `MonthField` | `@/shared/ui/MonthField`（`.ft-dp-*`／`.date-field`；`pointer: fine` 展開自訂月曆） |
| Email 與網域後綴下拉提示 | `EmailInput` | `@/shared/ui/EmailInput`（`.ft-email-dropdown`／`.ft-email-option`，支援鍵盤導覽；helpers：`@/shared/lib/emailSuggestions`） |
| 置中 dialog／portal 遮罩 | `DialogShell` | `@/shared/ui/DialogShell`（`layer`→`--ft-z-*`；預設 `center`） |
| 敏感操作步進驗證彈窗 | `StepUpModal` | `@/shared/auth/StepUpModal`（密碼／Passkey／已連結 OIDC 10 分鐘步進驗證，供 `export-csv`／`manage-oidc`／`manage-passkeys`／`manage-sessions`／`manage-oauth-grants` 共用） |
| 共享列表－明細（桌機並排／窄螢幕鑽入） | `ShareListDetailShell` | `@/shared/ui/ShareListDetailShell`（**只**由 `ShareLayout` 掛載） |
| 共享容器左側列表外殼（狀態切換＋捲動） | `ShareBooksPanelShell` | `@/shared/ui/ShareBooksPanelShell`（`LedgerBooksPanel`／`PortfolioBooksPanel` 共用） |
| 共享容器明細 Header 殼（返列表＋擁有者關閉／重開） | `ShareDetailHeaderShell` | `@/shared/ui/ShareDetailHeaderShell`（`LedgerBooksDrawerHeader`／`PortfolioBookSelectedHeader` 共用） |
| 成員／邀請面板骨架 | `ShareMembersInvitesSkeleton` | `@/shared/ui/ShareMembersInvitesSkeleton`（copy 以 `containerNoun` 注入） |
| 週一月格殼（導覽＋格） | `MonthCalendarGrid` | `@/shared/ui/MonthCalendarGrid`（helpers：`@/shared/lib/monthCalendar`） |
| 列表列「⋯」溢出選單 | `RowOverflowMenu` | `@/shared/ui/RowOverflowMenu` |
| 設定區塊標題列「新增」選單 | `SectionAddMenu` | `@/features/manage-funding/ui/SectionAddMenu` |
| 個人科目選擇 | `PersonalCategorySelect` | `@/entities/category/ui/PersonalCategorySelect` |
| 金額顯示／隱私遮罩 | `displayMoney` | `@/shared/lib/displayMoney`（隱藏＝幣別符號＋`•••••`；可見可轉傳 `formatMoney` opts） |
| 錯誤字串輔助 | `errorMessage`／`apiErr` | `@/shared/lib/errorMessage`；`@/shared/api/apiErr` |
| 客戶端暫存 id | `newId` | `@/shared/lib/newId` |
| 設定 CRUD 表單面板樣式 | `.ft-inline-form-panel`／`ftInlineFormPanel()` | `@/shared/ui/panda`（搭配 `.ark-input--*`） |
| Drawer／panel 控制皮（input／ghost／primary） | `panelInputStyle`／`panelBtnGhost`／`panelBtnPrimary` | `@/shared/ui/panelControlStyles`（勿再複製 feature `*Styles.ts`） |
| Inline 必須寫色時 | `ft.*` | `@/shared/ui/tokens`（只 export `var(--ft-…)`，禁止 hex） |

**放置規則（FSD）：** 跨 feature 共用 → `shared/ui`；單一領域 → 該 feature／entity 的 `ui/`。勿在同層 slice 互引。

---

## 2. CSS class／視覺語言

| 需求 | Class／結構 | 備註 |
|------|-------------|------|
| 面板底色 | `.glass-panel`、`var(--ft-page-bg)` | 與頁面同底，避免縫隙色差 |
| 輕量卡片／面板塊 | `.glass-panel-light` | 沿用舊 class 名；實際底色走 `--ft-glass-bg` 暖紙色 |
| 通用按鈕 | `.ft-btn`、`.ft-btn--icon`、`.ft-btn--ghost`、`.ft-btn--menu` | 高 `--ft-control-h` |
| 表單列小鈕 | `.ft-btn--panel`、`.ft-btn--panel-primary` | 取代散落 `btnGhost`／`btnPrimary` hex |
| 設定與工具列鈕 | `.settings-toolbar-btn`、`.primary`、`.cancel` | 主動作（新增、記帳、統計）＝`.primary`；取消＝`.cancel`；見 mobile-ui §2 |
| 文字輸入 | `.ark-input`、`.ark-input--compact`、`.ark-input--plain` | 高度 `--ft-control-h`；窄螢幕 ≥16px |
| 選擇器外觀 | `.app-select*`（由 `AppSelect` 產出） | 勿手寫第二套 select 皮 |
| 區塊標題／提示 | `.ft-section-title`、`.ft-hint` | |
| 語意文字色 | `.ft-text-muted`／`.ft-text-faint`／`.ft-text-accent`／`.ft-text-danger`／`.ft-text-success` | |
| 設定面板殼 | `.settings-drawer-*`、`.settings-page-panel`、`.settings-tab*` | 桌機 `/settings` 與手機 `/more?tab=settings` 共用；見 mobile-ui §5 |
| 獨立大型主 CTA | `.action-btn` | 窄螢幕觸控 ≥ `--ft-touch-min` |
| 桌機／窄螢幕顯示切換 | `.hidden`、`.md:flex`、`.md:block`、`.md:hidden` | **不是 Tailwind。** 這四個是 `index.css` 手寫的封閉集合（768px）。沒有 `flex`／`grid`／`md:grid`／`order-*`。新 layout 用具名 class、inline grid，或 Panda `css()` |

---

## 3. Design token（`apps/web/theme/ft-token-values.ts` → `--ft-*`）

值只改 `apps/web/theme/ft-token-values.ts`；Panda 在 `apps/web/styled-system/styles.css` 的 `:root`（預設 `water-drop`）與 `[data-theme="water-drop"]`、`[data-theme="deep-reservoir"]`、`[data-theme="warm-paper"]` 發出 `--ft-*`（並將 `colors.ft.*` 映射至 `var(--ft-*)`）。`localStorage["ft-theme"]` 由 `apps/web/index.html` 內聯腳本於首繪前套用，避免閃爍；已登入帳號透過 `GET` / `PATCH /api/auth/me` 跨裝置同步。**已關閉** `@pandacss` 預設 preset（無 pink／Tailwind 色板）。`yarn panda`（codegen + cssgen）於 `prepare`／`build` 會重產。

### Color

| Token | 用途 |
|-------|------|
| `--ft-page-bg` | 暖石頁面底（`#d7c3ab`）。比暖紙深一階，紙面靠這段色差與細線收成一塊 |
| `--ft-surface`／`--ft-surface-raised` | 暖紙實心卡片底（`#f1e6d8`）／凹陷選取洗色（`#e4d3bf`） |
| `--ft-rail`／`--ft-on-rail` | 桌機暖褐側欄（`#2c241e`）與側欄／深底按鈕暖紙字（`#f6f0e8`） |
| `--ft-glass-bg`／`--ft-glass-border`／`--ft-border*`／`--ft-border-faint`／`--ft-wash-subtle` | 暖紙面板底（沿用舊 `--ft-glass-bg` 鍵名，非半透明毛玻璃）／細線邊框／淡洗 |
| `--ft-text`／`--ft-text-secondary`／`--ft-text-dim`／`--ft-text-muted`／`--ft-text-faint` | 文字階層 |
| `--ft-accent`／`--ft-accent-strong`／`--ft-accent-text`／`--ft-accent-pale`／`--ft-accent-sky`／`--ft-accent-soft`／`--ft-accent-border` | **唯一** primary accent 家族（以 rail ink 暖墨褐為主；`soft`／`border` 為暖紙洗色與細線；非亮青／粉紫） |
| `--ft-success*`／`--ft-danger*`／`--ft-warning*`／`--ft-scrollbar-thumb*` | 語意色（settled 綠／brick 磚紅用於支出、記帳主鈕與取消／錯誤狀態／clay 黏土警告）／捲軸 |
| `--ft-focus-ring` | focus ring |

### Space／radius／type／control／z

| Token | 用途 |
|-------|------|
| `--ft-space-1`…`--ft-space-7` | 間距 scale |
| `--ft-radius-sm`…`--ft-radius-xl` | 圓角 |
| `--ft-font-xs`…`--ft-font-xl` | 字級 |
| `--ft-control-h`（40px） | input／select／並排按鈕高度 |
| `--ft-touch-min`（44px） | 窄螢幕觸控下限 |
| `--ft-z-overlay`／`--ft-z-drawer`／`--ft-z-portal` | 層級 |

字體：`"PingFang TC", "Microsoft JhengHei", "Noto Sans TC", …` 原生系統繁中字體棧 on `html, body`（不外連 Google Fonts；見 `apps/web/src/index.css` 與 `apps/web/DESIGN.md`）。

**禁止：** 裸 hex／rgba（feature 內）；粉紅／紫系 primary；表單列任意矮 padding 自訂 input；把 `md:flex` 當成 Tailwind 已安裝、再寫 `md:grid`／`flex-col` 等死 class；平行第二套皮。Token 字面值只允許出現在 `apps/web/theme/ft-token-values.ts`。

可選檢查：`node scripts/check-no-hardcoded-colors.mjs`（`--strict` 在 CI 可改為失敗）。

### Recipes（`@/shared/ui/panda`）

| 需求 | Recipe |
|------|--------|
| 面板 | `glassPanel({ tone: 'default' \| 'light' })` |
| 按鈕 | `ftBtn({ visual, icon })` |
| Input | `arkInput({ tone: 'default' \| 'compact' \| 'plain' })` |
| 設定工具列鈕 | `settingsToolbarBtn({ tone })` |
| 語意文字 | `ftText({ tone })` |
| Inline 表單殼 | `ftInlineFormPanel()` |
| AppSelect | `appSelect()` slot recipe（`AppSelect` 已接線） |

---

## 4. 常見情境對照

| 你想做… | 正確做法 | 不要 |
|---------|----------|------|
| 設定列表列操作 | 「編輯」+ `RowOverflowMenu` | 每列「刪除／遷移」等多顆文字鈕 |
| 區塊級新增多種實體 | 區內 `SectionAddMenu` | 永久雙欄空左欄 |
| 下拉 | `AppSelect` | 原生 `<select>` 新皮 |
| Drawer／Dialog | 既有 portal／drawer（patterns §5.2） | 另造 modal 色皮 |
| 同列 input + 按鈕 | 皆對齊 `--ft-control-h` | 矮 input + 高 button |
| 必須 inline 色 | `ft.textMuted` 或 `var(--ft-text-muted)` | `"#94a3b8"` |

---

## 5. Agent 檢查清單（實作前後）

1. 已讀本檔與（若涉窄螢幕）`mobile-ui.md`
2. 已 grep 既有元件／class／`--ft-*`，確認無可複用才新增
3. 新增跨 feature 元件已放 `shared/ui` 並更新本表
4. 無新增裸 hex／rgba；無複製 `btnGhost`／`inputStyle` 家族
5. Accent 僅 rail ink（無粉紅／紫／亮青 primary；磚紅僅用於支出、記帳主鈕與取消／錯誤狀態）
