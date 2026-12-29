# 手機／窄螢幕 UI 設計規範

**用途：** 之後做 M4–M6 或改設定／表單時，依本檔對齊既有實作，避免各頁高度、捲動、觸控不一致。  
**範圍：** 寬度 &lt; 768px（`MobileLayout`）與設定 drawer 窄螢幕打磨。  
**需求：** [requirements.md](./requirements.md) §2B  
**實作錨點：** `apps/web/theme/ft-token-values.ts`（token SSOT）、`apps/web/src/index.css`（layout／mobile）、`apps/web/src/widgets/mobile-shell/ui/MobileLayout.tsx`、`apps/web/src/features/manage-tank-types/ui/CategoryManager.tsx`、`apps/web/index.html`

---

## 1. 斷點與殼層

| 項目 | 規範 |
|------|------|
| 斷點 | &lt; 768px → `MobileLayout`；≥ 768 → 桌機殼 |
| 目錄 | **不**建 `features/mobile/**`；殼在 `widgets/`，領域 UI 共用 `features/*`／`pages` |
| 頂欄 | 單列：品牌｜同步（無漢堡；帳號／登出在「更多」） |
| 底欄 | 總覽｜個人｜共享｜**更多**；觸控高度 **≥ 44px**。排程／設定／匯率／登出在「更多」 |
| 個人從屬切換 | `/personal` 頂部 **流水｜帳戶**（`.ft-subnav`，弱於底欄）；高度 **≥ 44px**；帳戶頁垂直堆疊水箱→貸款→投資。URL 仍用 `?tab=`（`tx`＝流水；`tanks`／`loans`／`invest`／舊 `portfolio`＝帳戶）；切換至帳戶時重設捲動至頂部 |
| 更多 | `/more` 頂部 **帳號｜排程｜設定｜匯率**（`.ft-subnav`）；高度 **≥ 44px**；URL 用 `?tab=`（預設 `account` 身分卡與登出；`schedule`、`settings`、`rates` 內嵌面板無返回標頭） |
| 共享從屬切換 | `/share` 頂部 **帳本｜投資**（`.ft-subnav`）；高度 **≥ 44px**；URL 用 `?shareTab=`（預設 `ledgers` 帳本；`portfolio` 投資簿）。選取後進入全版明細並隱藏 subnav |
| 共享返回 | `/share` 明細頂部「← 帳本列表」／「← 投資簿列表」**≥ 44px**；清 `?ledger=`／`?book=`／`?new=1`（勿依賴 `navigate(-1)`） |
| 視窗 | 殼層 `100dvh`＋固定 html/body；鍵盤收合沿用 `iosKeyboardViewportFix` |
| 安全區 | 頂欄 `padding-top: max(…, env(safe-area-inset-top))`；底欄 `padding-bottom: env(safe-area-inset-bottom)`；登入頁 padding 含上下 inset |
| 主區捲動 | `.ft-mobile-main`／`.ft-mobile-scroll`：`min-height: 0`＋`-webkit-overflow-scrolling: touch`；頁內 `overflow-y: auto`（勿靠 body 捲） |
| PWA／發佈後空白 | 導覽 **NetworkFirst**（[`apps/web/src/sw.ts`](../apps/web/src/sw.ts)）；HTML `Cache-Control: no-cache`（[`apps/web/public/_headers`](../apps/web/public/_headers)）；腳本 404／root 空 → 清 SW 自動重整（`apps/web/index.html` 內聯＋`staleAssetRecovery`）；回前景／上線會 `registration.update()` |

---

## 2. 尺寸 token（務必共用）

| Token／類別 | 值 | 用途 |
|-------------|-----|------|
| `--ft-control-h` | **40px** | 同一列的 input／`AppSelect`／工具列按鈕 |
| `--ft-touch-min` | **44px** | 窄螢幕導覽／大型 CTA 下限 |
| `.ft-btn`／`.ft-btn--icon` | 高 = `--ft-control-h`；圖示鈕寬同高 | 頂欄工具、選單列 |
| `.ark-input`／`.app-select-trigger` | 高 = `--ft-control-h`；水平 padding，**勿**用上下 padding 撐高 | 表單欄位 |
| `.settings-toolbar-btn` 等 | 同高 `--ft-control-h` | 設定、共享工作區（帳本／投資簿）及流水工具列主要動作（「記帳」、「統計」等） |
| 底欄／大型觸控列 | **≥ `var(--ft-touch-min)`（44px）** | 導覽、窄螢幕主 CTA 可略高於 40 |

**同列對齊：** input 與旁邊按鈕、兩個 select 並排時，高度必須一致。全寬主 CTA 可同高或略高，但不要讓「矮 input + 高 button」並排。

**禁止：** 表單列用 inline `padding: 6px 8px` 自訂矮 input，導致與 40px 按鈕錯位。

---

## 3. iOS／WebKit 縮放

| 做法 | 位置 |
|------|------|
| 窄螢幕表單控制項 `font-size: 16px`（含 `--ft-mobile-input-font-size`） | `src/index.css` `@media (max-width: 767px)` |
| viewport `width=device-width, initial-scale=1.0, viewport-fit=cover` | `index.html`（符合 a11y 不鎖定縮放；依賴 16px 與 touch-action 防止 focus 放大） |
| `touch-action: manipulation` | `html, body`（減少雙擊放大延遲） |

字級 &lt; 16px 在 iOS focus 時會強制放大頁面——新表單欄位務必走 `.ark-input`／既有 media 規則（或 `var(--ft-mobile-input-font-size, …)`），勿另開 &lt;16px 的文字欄。

---

## 4. 更多（取代頂欄漢堡）

- 底欄「更多」→ `/more` 單一頁面：頂部 `.ft-subnav` 標籤列切換 **帳號｜排程｜退休｜設定｜匯率**。
- URL Query 參數為 `?tab=account`（預設）、`schedule`、`retirement`、`settings`、`rates`；視窗尺寸縮放時由 `mapLocationForViewport` 與桌機路由（`/schedule`、`/retirement`、`/settings`）或匯率抽屜（`?drawer=rates`）雙向自動同步（舊版 `?drawer=settings` 亦正規化至 `/settings` 或 `/more?tab=settings`）。
- 帳號分頁展示使用者身分（暱稱、Email）與登出按鈕；排程／退休／設定／匯率面板內嵌顯示（移除多餘返回標頭）。
- 桌機「設定」已改為左側欄上方獨立頁 `/settings`，排程為 `/schedule`、退休為 `/retirement`，匯率表於側欄底部以抽屜開啟。

---

## 5. 設定 drawer：固定表單＋獨立列表捲動

適用「上方操作、下方長列表」的 tab（目前：**分類與科目**、**帳戶**）。帳戶 tab 在窄螢幕（`< 1024px`）與抽屜模式下維持「銀行／其他」分段切換，透過 `.funding-accounts-layout--fill` 與 `.funding-section-list-scroll` 佔滿剩餘高度；桌機寬頁（`≥ 1024px`）改為 `.funding-accounts-columns` 左右並排同時顯示「銀行」與「其他水箱」。「密碼與安全」分頁在桌機（`≥ 960px`）採 `.settings-security-grid` 雙欄暖紙卡片，窄螢幕收斂為單欄且信箱／密碼表單預設收合為摘要列以大幅縮短捲動距離。

```text
┌ settings-tab-body--fill（overflow:hidden；flex column）┐
│  hint／toolbar（flex-shrink: 0）                      │
│  ┌ settings-*-scroll（flex:1; min-height:0; 捲動）   ┐ │
│  │  僅目前範圍的資料列                              │ │
│  └────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────┘
```

| 規則 | 說明 |
|------|------|
| 外層 | `settings-tab-body--fill`：`overflow: hidden`，**整頁不要**再當主捲動 |
| 列表 | `.settings-cat-scroll`／`.funding-section-list-scroll`：`flex: 1 1 0`、`min-height: 0`、`overflow-y: auto` |
| 與 card 併用 | `.settings-group-card` 有 `overflow: hidden`；**必須**用 `.settings-cat-scroll.settings-group-card` 覆寫回 `overflow-y: auto`，否則列表被裁切卻捲不動 |
| 觸控 | `-webkit-overflow-scrolling: touch`；`overscroll-behavior: contain` |

---

## 6. 分類與科目版面（定案）

順序固定：

1. **新增群組**
2. **群組下拉**（檢視範圍）＋右側 ✏️／🗑️（只改**目前選中**群組）
3. **新增科目**（類型＋名稱；加入目前群組；表單內**不再**重複選群組）
4. **科目列表**（僅目前群組；獨立捲動）

| 規則 | 說明 |
|------|------|
| 資料多時 | 用下拉切群組，**不要**一次攤開全部群組卡片；暫不做分頁／虛擬列表（百筆級足夠） |
| 窄螢幕列表高度 | 單欄時表單維持內容高度；`.categories-settings-list-scroll` 以 `flex: 1 1 0` 吃掉表單下方剩餘高度並在列表內捲動（不要再用 `40vh`／`320px` 上限把列表截短，也不要讓外層整頁當主捲動） |
| 無「全部」 | v1 不提供跨群一次列出；之後若加搜尋可再補 |
| 新增群組後 | 自動切到新群 |
| 操作欄寬度 | 列表列可用固定寬對齊；**switcher 旁**的 `.settings-row-actions` 必須 `width: auto`（兩顆 40px 鈕塞進 `3.25rem` 會溢進下拉） |
| switcher 下拉 | 包在 `min-width: 0`／`overflow: hidden` 的 flex 子項，讓 `AppSelect` 文字 ellipsis |

---

## 7. 列表列與觸控

| 項目 | 規範 |
|------|------|
| 列高 | 約 44–48px（窄螢幕可再放寬 padding） |
| 編輯／刪除 | 右緣對齊；窄螢幕 **常駐顯示**（勿只靠 hover） |
| 圖示鈕（窄） | 約 **40×40** 觸控目標 |
| 桌機 | 科目列操作可 hover 才顯示；群組 switcher 操作常駐 |

---

## 8. 新增 UI 檢查清單

實作新表單／設定區塊時快速對過：

- [ ] 同列控制項高度 = `--ft-control-h`（40）或明確 ≥44 的導覽 CTA
- [ ] 文字 input 走 `.ark-input`（窄螢幕 ≥16px）
- [ ] 下拉走 `AppSelect`（`.app-select-trigger`）
- [ ] 長列表：toolbar 固定＋列表容器可捲；勿讓 `overflow: hidden` 蓋掉 `overflow-y: auto`
- [ ] 並排「選擇器 + 圖示鈕」：選擇器 `min-width: 0`，操作區 `width: auto`／`flex-shrink: 0`
- [ ] 不新增 `features/mobile/**`；不複製第二套 store

---

## 9. 總覽淨資產（窄螢幕）

寬度 &lt; 768px 時，總覽摘要仍是同一塊：上半淨資產（水箱、個人持倉、共享持有各一列），下半本月收支分成左右欄。左欄是標題、月份與「記帳」；右欄由上到下是收入、支出、結餘，每一列標題在左、數字在右，三列拉開佔滿左欄的高度。寬度 ≥ 768px 整塊仍是左邊淨資產、右邊本月收支；本月收支內部同樣是左欄標題與「記帳」、右欄由上到下收入、支出、結餘。淨資產三項在桌機維持橫向小卡。

## 10. 相關程式對照

| 主題 | 檔案／類別 |
|------|------------|
| Token／表單高 | `--ft-control-h`／`--ft-touch-min`（由 `theme/ft-token-values.ts` 產出）、`.ark-input`、`.app-select-trigger`／`.appSelect__trigger`、`.ft-btn`；完整色票見 [`ui-kit.md`](./ui-kit.md) |
| iOS 字級 | `src/index.css` ≤767px；`index.html` viewport |
| 更多／分頁 | `/more`、`pages/more`（`MorePage`、`MoreAccountPanel`）、`widgets/more-workspace`（`MoreLayout`，`.ft-subnav`）；`useMoreTab`；`SettingsPanel`／`ExchangeRatePanel`（`variant="page"` `hideHeader`） |
| 主區捲動／CTA | `.ft-mobile-main`、`.ft-mobile-scroll`、`.action-btn`（≤767） |
| 設定填滿捲動 | `.settings-tab-body--fill`、`.settings-categories-panel`、`.settings-cat-scroll` |
| 群組切換 | `.settings-group-switcher*`、`CategoryManager` `section="categories"` |
| 個人 segment | `PersonalLayout.tsx`（`usePersonalTab`） |
| 共享 list→detail | `ShareLayout.tsx`（`useShareSelection`） |
| 共享投資資本流水（手機） | `PortfolioCapitalPanel.tsx`：記帳表單預設收合；流水區 `flex:1 1 0`＋`height:0`＋`overflow-y:auto`（對齊 §5） |
| Drawer 掛載 | `SettingsDrawer.tsx`（categories tab 加 `--fill`） |
