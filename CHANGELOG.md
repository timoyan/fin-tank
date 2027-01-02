# Changelog

本專案所有對 `main` 的變更皆須記錄於此（[Keep a Changelog](https://keepachangelog.com/) 精神；新條目以 PR 編號追溯）。

**維護規則：** 每次合併／推上 `main` 的變更都要記在這裡。新條目用 PR 編號連結，不新增 commit SHA。見 `.cursor/rules/changelog.mdc` 與 [`.agents/AGENTS.md`](.agents/AGENTS.md)。

格式說明：

- `Added`／`Changed`／`Fixed`／`Docs`／`Chore`／`Refactor` 依 commit 類型歸類
- 新條目格式：``摘要（[#48](https://github.com/timoyan/fin-tank/pull/48)）``。PR 建立後再補編號，不要寫新的 commit SHA。

---

## [Unreleased]

## [1.8.0] - 2027-01-03

### Added

- 擴充 MCP Server 唯讀能力（Spec `176-mcp-read-expansion`，工具數 20 → 29，零 D1 異動）：於既有 `finance:read` 新增 6 個個人進階唯讀工具（`get_portfolio_holdings`、`get_dividend_year`、`get_net_worth_history`、`get_loans`、`get_retirement_summary`、`list_schedules` 含 `fundingIds` 過濾）；新增獨立 OAuth scope `finance:portfolio-books:read` 與 3 個共享投資簿唯讀工具（`list_portfolio_books`、`get_portfolio_book_holdings`、`list_portfolio_book_trades`），接通 `allow_mcp_access` 開關、授權稽核與 `resource_constraints.portfolioBookIds`（優先於 MCP 開關防探測），並補齊 OAuth Consent／Grants UI 與 4 語系（`zh-TW`/`en`/`ja`/`ko`）及完整單測（[#38](https://github.com/timoyan/fin-tank/pull/38)）。

### Changed

- 最佳化前端首屏載入與 Mobile LCP：將 `AuthenticatedApp` 從 `App.tsx` 抽出並改為 `React.lazy`、`useInviteAcceptOnLoad` 改於 URL 含 `?invite=`／`?bookInvite=` 時動態載入 `manage-ledgers`／`manage-portfolio-books`、`useSessionBootstrap` 改為快取動態載入 `sessionStore`（含冷快取 `clearSession`／`logout` 失敗防呆與平行測試隔離），使未登入首屏 Entry JS 由 `37.64 KB` 降至 `11.77 KB` gzip（-68.7%）、Total initial JS 由 `285.69 KB`（28 chunks）腰斬至 `143.61 KB`（7 chunks）；並移除 `index.html` 的 Google Fonts `Noto Sans TC` 139 KB 外連與 `preconnect`，改用原生系統繁中字體棧（`PingFang TC`／`Microsoft JhengHei` 優先，保留本機 `Noto Sans TC` fallback）（[#37](https://github.com/timoyan/fin-tank/pull/37)）。

## [1.7.0] - 2027-01-03

### Added

- 聊聊新增 4 種伺服器決定性唯讀資料卡片（Spec `175-chat-read-widgets`，A2UI 方案 B1）：由後端 `chatReads` 工具於 SSE `context` preamble 直接輸出最多 2 張去重卡片（月度收支摘要、水箱與淨資產快照、個人投資持倉含每檔未實現損益、退休試算進度），零額外 LLM token、零 D1 異動、零新外部依賴，支援 `sessionStorage` 持久、三主題、`--ft-*` tokens、4 語系與手機窄螢幕導頁收合，既有 `ChatDraftCard` 寫入流程維持不變（[#36](https://github.com/timoyan/fin-tank/pull/36)）。

## [1.6.0] - 2027-01-03

### Added

- 共享投資簿新增「投資持倉」獨立頁籤（Spec `174-shared-portfolio-holdings`，方案 1A）：新增 book-scoped D1 表 `portfolio_instruments`、`portfolio_positions`、`portfolio_trades` 與 migration `sql/migrate_portfolio_holdings_174.sql`，支援股票／ETF／基金分類篩選、完整買賣與配息交易流水、時間順序移動平均重播（防賣超與已實現損益計算）、手動更新與自動價格同步（複用 `tw_stock`／`us_stock`／`sitca_fund`／`tdcc_fund`）、本位幣換算總覽與未投入現金參考值；透過 `ledgers` sync scope、`GET /api/portfolio-books/:bookId/holdings` 與 `portfolio` WS dirty invalidation 同步，嚴格隔離個人水箱、個人流水、資本帳戶權益、淨資產與退休計算，並補齊 4 語系（`zh-TW`/`en`/`ja`/`ko`）、API 與元件測試（[#34](https://github.com/timoyan/fin-tank/pull/34)）。

### Changed

- 聊聊草稿卡（`ChatDraftCard`）改為對齊記帳抽屜的分組下拉選單：個人科目（`personal_cash` 科目與 `personal_invest_sell` 已實現損益科目）複用 `PersonalCategorySelect` 依科目群組分組顯示並依收支類型過濾，個人水箱（`tank`/`source`/`dest`）複用 `buildFundingSelectGroups` 依銀行／類型分組顯示（保留後端可支付與台幣限制，並在本地快取不完整時回退平鋪選單）；後端草稿候選同步在個人科目加上 `群組 · 科目` 標籤並支援無空白群組名稱拼接比對，解決多群組同名「其他」無法辨識的問題（[#35](https://github.com/timoyan/fin-tank/pull/35)）。

### Chore

- 調整 `agent-roles/project-implementer.md` 與 `scripts/start-orca-roles.mjs` 的 Cursor 預設模型為 `composer-2.5`，並支援在 Windows Grok Build host 下正確辨識 `cursor-agent` pane 就緒狀態。

## [1.5.2] - 2027-01-02

### Refactor

- 拆分剩餘 8 個高複雜度／過長模組（純重構、零行為變更）：將 `apps/web/src/features/retirement-plan/lib/projectionEngine.ts` 步進與指標計算抽至 `projectionSteps.ts`；將 `LoginPage.tsx` 聚合為 `useLoginForm.ts` 與表單／頁尾／樣式子模組；將 `AppHeader.tsx` 拆出 `AppHeaderNav.tsx` 與 `AppHeaderFooter.tsx`；將 `dashboardActivityRows.ts` 與 `scheduleNormalize.ts` 拆分為高內聚內部 helper；將 `apps/web/functions/api/chat.ts` 請求解析、模型呼叫錯誤包裝、工具迴圈與 SSE 組裝抽至 `functions/lib/chatTurn.ts`（`#fn/chatTurn`）；將 `PositionDetailDialog.tsx` 拆出摘要／列／編輯表單子元件，並將 `MobileLedgerCards.tsx` 拆出月摘要與群組卡片子元件，完整保留所有既有公開介面、匯入路徑與行為（[#33](https://github.com/timoyan/fin-tank/pull/33)）。

## [1.5.1] - 2027-01-02

### Fixed

- 修正 `/retirement` 退休資產池「個人水箱」清單同名帳戶難以辨識所屬銀行的問題：`LinkedTankItem` 補上 active bank 解析的 `bankName`，`AssetPoolSection` 改以 `銀行名 · 帳戶名` 顯示（與 `formatFundingLabel` 一致，外幣維持附加幣別並防止長名稱擠壓金額換行），並補齊單元與 UI 測試（[#32](https://github.com/timoyan/fin-tank/pull/32)）。

## [1.5.0] - 2027-01-02

### Changed

- 簡化 `/retirement`（及手機 `/more?tab=retirement`）退休試算介面（Spec `173-retirement-simplification`，零 D1／API／Sync 異動）：移除三組子分頁改為單頁流程，頂部新增一句話結論卡（`RetirementVerdictBanner`＋`verdictSummary.ts`，含零資產 3 步快速開始引導）與核心 4 項輸入（`RetirementCoreInputsCard`），將目標策略與報酬假設、連結資產池與外部資產、現金流事件、台灣退休年金（標示選填）收納至 4 個預設收合且帶現況摘要的進階折疊區（`RetirementCollapsibleSection`）；拆解 `ParamsAndEventsSection.tsx` 並抽出 `PensionPillarCard.tsx`，補齊 4 語系（`zh-TW`/`en`/`ja`/`ko`）術語一行說明與單測／E2E（[#31](https://github.com/timoyan/fin-tank/pull/31)）。

## [1.4.7] - 2027-01-02

### Refactor

- 拆分高複雜度模組（純重構、零行為變更）：將 `apps/web/src/shared/model/finance/scheduleEngine.ts` 的 `enumerateOccurrences` 依頻率拆為獨立內部 helper；將 `apps/web/src/features/portfolio-actions/ui/PersonalPortfolioPanel.tsx` 拆為精簡容器與 `PersonalPortfolio{Header,Row,Dialogs}.tsx`；將 `apps/web/src/shared/model/finance/financeActions/personalPortfolio.ts` 拆為精簡編排器與 `personalPortfolio{Instruments,Trades,Edits,Rows}.ts`，保留原有匯出介面、匯入路徑與所有既有行為（[#30](https://github.com/timoyan/fin-tank/pull/30)）。
- 拆分高複雜度模組（純重構、零行為變更）：將 `apps/web/src/features/portfolio-actions/ui/usePersonalPortfolioWorkspace.ts`（原 827 行）拆為精簡編排器與 `personalPortfolioWorkspace/{usePortfolioWorkspaceData,usePortfolioDialogs,usePortfolioNavSync}.ts`；拆解 `apps/web/functions/lib/chatWrites/{confirm,propose}.ts`（`patchOwnedDraft`、`confirmOwnedDraft`、`inferChatDraftKind`）、`apps/web/functions/lib/chatReads/domains/retirement.ts`（`readRetirementSummary`）與 `apps/web/functions/lib/mcp/createLedgerExpense.ts`（`createLedgerExpense`）為高內聚內部 helper，保留原有匯出介面、錯誤優先順序、授權稽核與冪等語意（[#29](https://github.com/timoyan/fin-tank/pull/29)）。
- 拆分 `apps/web/src/widgets/ai-chat/ui/ChatDraftCard.tsx`（`ChatDraftCardInner` 原 818 行）為精簡門面與 6 個同級子模組（`chatDraftCard/{helpers,draftApi,useChatDraftState,ChatDraftSummary,ChatDraftChoiceFields,ChatDraftInputs}.ts(x)`），移除未使用的 `MISSING_LABEL` 匯出並保留原有匯出介面、匯入路徑與完全相同的草稿編輯／佇列送出／確認取消行為（零行為變更）（[#28](https://github.com/timoyan/fin-tank/pull/28)）。
- 拆分 `apps/web/src/shared/sync/runClientSync.ts`（`runClientSync` 原 CC 116）為精簡編排器與同級子模組（`runClientSync/{types,applyDueSchedules,pullPhase,collectChanges,pushPhase}.ts`），保留原有匯出介面、匯入路徑與完全相同的執行／錯誤／watermark 語意（零行為變更）（[#27](https://github.com/timoyan/fin-tank/pull/27)）。
- 拆分 `apps/web/functions/lib/chatWrites/confirm.ts`（`writeConfirmed` 原 CC 99）與 `propose.ts`（`resolveProposal` 原 CC 97）為依寫入類型區分的子模組（`confirm/{helpers,personalCash,bankBillPay,personalInvest,ledger,portfolio,loanPayoff}.ts`、`propose/` 同構），維持完全相同的分支順序、錯誤訊息、批次寫入與冪等處理，並以共享 kind 排除清單維持 `personal.tx.write` 授權 fail-closed 語意（零行為變更）（[#26](https://github.com/timoyan/fin-tank/pull/26)）。
- 拆分 `apps/web/functions/lib/syncPush/personal.ts`（`applyPersonalExtendedSyncPush` 原 CC 168、`applyPersonalCoreSyncPush` 原 CC 48）與 `apps/web/functions/lib/syncPush/ledgers.ts`（`applyLedgerSyncPush` 原 CC 101）為同級實體子模組（`personal/{core,extended,instruments,retirement}.ts`、`ledgers/{helpers,pushLedgers,pushLedgerCategories,pushLedgerExpenses}.ts`），維持完全相同的 SQL、順序、錯誤處理與回傳結構，並保留原匯出函式作為精簡編排器（零行為變更）（[#25](https://github.com/timoyan/fin-tank/pull/25)）。
- 清理 `apps/web` 架構與依賴健康度：抽出 `functions/lib/authn/normalize.ts`（`normalizeEmail`、`normalizeNickname`）並改由 leaf 模組 `#fn/authn/session` 匯入 `hashToken`／`newId`，消除 `functions/lib/auth.ts` 全部 3 條循環相依；移除 4 個無 production 引用的死檔與對應死檔測試（`TankTypeManager`、`TankTypeForm`、前端 `spendCalendar`、`dashboardMonthCashRows`）及 `ScheduleRulesPanel` 未使用的 `onCreateNew` prop；移除 `queryPersist.ts` 對 `@tanstack/query-persist-client-core` 的隱式型別依賴，並於 `apps/web/package.json` 顯式補齊 4 個 `workbox-*` 相依（[#24](https://github.com/timoyan/fin-tank/pull/24)）。

## [1.4.6] - 2026-12-31

### Fixed

- 修正 `/dashboard` 載入期間版面位移（CLS）與桌面端冷啟動 TTFB：`MonthlyActivityPanel` 新增 5 列載入骨架、`SharedCompactCard` 串接 `sharedLoading` 補齊 2 列骨架並對齊水箱／支出分類骨架高度（`apps/web/src/index.css`），同時在 `apps/web/src/sw.ts` 的 `activate` 事件啟用 `navigationPreload` 讓 Service Worker 冷啟動與 HTML 請求並行，並補齊單元測試（[#23](https://github.com/timoyan/fin-tank/pull/23)）。

## [1.4.5] - 2026-12-31

### Chore

- 升級全 workspace 依賴套件（`@tanstack/react-query` 系列 `^5.109.0`、`lucide-react` `^1.96.0`、`zustand` `^5.1.1`、`vite` `^8.4.6`、`@vitejs/plugin-react` `^6.4.0`、`wrangler` `^4.177.0`、`@cloudflare/workers-types` `^5.20261225.1`、`@pandacss/dev` `^2.8.0`、`@biomejs/biome` `^2.6.12`、`lint-staged` `^17.7.1`、`tsx` `^4.23.18`）並將架構邊界檢查工具 `fallow` 升至 `^4.1.0`（同步更新 `apps/web/package.json` 的 Fallow v4 CLI 參數 `--fail-on-findings` 與 `fallow project boundaries`）（[#22](https://github.com/timoyan/fin-tank/pull/22)）。

### Docs

- 修正 `docs/task.md` 下一份 Spec Kit 編號為 `173`。

## [1.4.4] - 2026-12-31

### Added

- 新增站內「聊聊」模型 Profile 抽象與 5xx 自動備援（Spec `172-chat-model-profile-fallback`）：抽出 `apps/web/functions/lib/chatModel.ts`（`#fn/chatModel`）集中管理模型能力與專屬參數（避免主模型 `chat_template_kwargs` 外洩、保護不支援工具模型不帶 `tools`/`tool_choice`），支援 `CHAT_MODEL_PRIMARY`／`CHAT_MODEL_FALLBACK_TEXT`／`CHAT_MODEL_FALLBACK_VISION` 選用環境變數覆寫；`POST /api/chat` 三個推論點於主力失敗時依當次 `messages` 是否含 `image_url` 自動降級至對應文字或視覺備援模型，並補齊單元與路由測試（不改動前端 UI 與 SSE 契約）（[#21](https://github.com/timoyan/fin-tank/pull/21)）。

## [1.4.3] - 2026-12-30

### Added

- 新增 Web Vitals Phase 1 診斷與防回歸機制：於 `apps/web/src/shared/lib/webVitalsDebug.ts` 加入僅在開發環境或 `?debug=vitals` 參數下延遲動態載入的 `web-vitals/attribution` 指標診斷（正式環境零負擔，並補齊 11 則單元測試）；同時新增 `scripts/check-bundle-budget.mjs`（`yarn check:bundle`）與 `.github/workflows/ci-harness.yml` 的 `check-bundle` job，於 CI 自動驗證正式建置、入口 JS/CSS／初始總量／最大單一 chunk 的 gzip 預算以及 `web-vitals` 獨立延遲拆包（[#20](https://github.com/timoyan/fin-tank/pull/20)）。

## [1.4.2] - 2026-12-30

### Fixed

- 補齊站內「聊聊」4 語系（`zh-TW` / `en` / `ja` / `ko`）後端一致性：`history.ts` 圖片摘要前綴支援 4 語系、`chatImage.ts` 補齊多語預設圖片提示與跟進確認正則、`propose.ts` 補齊多語記帳／查詢啟發式並避免英文 `record` 名詞誤判；同時讓 `chatReads` 的 `getBalances` 納入共享投資簿個人份額（`shared_books_twd`），與 `/dashboard`、`/personal` 及 `/api/stats/net-worth` 口徑完全一致（[#19](https://github.com/timoyan/fin-tank/pull/19)）。

### Changed

- 優化站內「聊聊」附圖多輪推論：僅於本輪已有助手文字回覆或已產生草稿時，在 Round 2 與最終串流剝離重複傳送的 Base64 `image_url`，降低多輪推論 Neurons 消耗且不影響空內容工具呼叫流程（[#19](https://github.com/timoyan/fin-tank/pull/19)）。
- 優化前端首屏載入與 `/dashboard` 冷啟動 CLS：移除 `index.css` 阻塞渲染的 `@import` Google Fonts 改由 `index.html` 以 `preconnect`＋非阻塞樣式載入、`main.tsx` 並行預取 `prefetchMe()` 與 `initI18n()`（登入／註冊／登出自動清除預取快取），並為 `TankWaterLevelStrip` 與 `ExpenseBreakdownCard` 補上載入中骨架佔位（含手機版卡片寬度對齊）（[#19](https://github.com/timoyan/fin-tank/pull/19)）。

## [1.4.1] - 2026-12-30

### Fixed

- 總覽「個人淨資產」納入共享投資簿的個人持有份額（`sharedBooks`），並以 `currency.js` 精確加總、備援計算僅計資產類水箱，與 `/personal` `TankSummary` 及 `GET /api/stats/net-worth` 口徑完全一致；`sharedBooks !== 0` 時副標加列「共享持有」並同步更新 4 語系（含修正英文提示為 `Excludes shared ledgers & loans`）（[#18](https://github.com/timoyan/fin-tank/pull/18)）。
- 補齊 iOS 主畫面 180×180 實心底色（`#0f2438`、無透明角）`apple-touch-icon.png` 與同步重繪一致的水滴版 `pwa-192x192.png`／`pwa-512x512.png`，並於 `apps/web/index.html` 及 `apps/web/vite.config.ts` PWA manifest 圖示加上 `?v=2` 破快取參數（[#18](https://github.com/timoyan/fin-tank/pull/18)）。

## [1.4.0] - 2026-12-30

### Changed

- 總覽「水箱水位」與本月交易流水水箱欄位改以 `銀行名 · 水箱名` 呈現掛接銀行的水箱（並加上截斷 tooltip），避免不同銀行的同名帳戶（例如多個「台幣活存」）無法分辨；「本月支出分類」改為顯示 Top 5（`分類 - 科目` 格式）＋「剩餘」彙總列（同步更新四語系）（[#17](https://github.com/timoyan/fin-tank/pull/17)）。
- 總覽「水箱水位」區塊排除信用卡與負債類水箱（`classification === 'liability'`），僅呈現資產類水箱水位與佔比（總淨資產計算與 `/personal` 水箱列表維持不變）（[#16](https://github.com/timoyan/fin-tank/pull/16)）。
- 總覽水箱水位重設計（Spec `171-dashboard-redesign`）：重新設計 `/dashboard` 為「方向 A1：水箱水位總覽」，頂部全寬脈搏帶並排呈現當月收支結餘與個人總淨資產（水箱＋投資，排除共享與貸款）；新增水箱水位列（桌機預設單列 4 張優先水箱＋原地展開／收合，手機橫向 `scroll-snap` 滑動）；本月交易流水升級為 5 欄（日期／摘要／科目／水箱／金額）並支援全部／支出／收入／投資篩選分頁；右側改為本月 Top 4 支出分類＋「其他」佔比條與精簡共享卡（`不進水箱`）；同步於 `GET /api/stats/recent` 補回 `funding_name` 並完整支援 4 語系與 3 套主題（[#15](https://github.com/timoyan/fin-tank/pull/15)）。

### Docs

- 重新擷取全部 6 張中英文 [`README.md`](README.md) / [`README.zh-TW.md`](README.zh-TW.md) 高解析度示範截圖（`docs/assets/demo-*.png`），呈現總覽水箱水位重設計、銀行名稱前綴、排除信用卡與 `分類 - 科目` 支出分類樣式（[#17](https://github.com/timoyan/fin-tank/pull/17)）。

### Chore

- 將 `impeccable` 設計技能更新至 `v4.13.22`（原 `v4.7.0`），並同步更新 `.agents/skills/impeccable` 與 `.cursor/`、`.github/agents/`、`.claude/agents/`、`.codex/`、`.gemini/settings.json` 相關 agent／hook 設定。

## [1.3.0] - 2026-12-30

### Added

- 多主題外觀預設（Spec `170-theme-presets`）：於 `apps/web/theme/ft-token-values.ts` 與 Panda CSS `[data-theme="..."]` 單一來源提供 `water-drop`（澄澈水滴，預設）、`deep-reservoir`（靜謐蓄水池）與保留既有配色的 `warm-paper`（暖紙本）三組 WCAG AA 主題；支援首繪前零閃爍載入與動態 `theme-color`、`Settings → General` 四語系（`en` / `zh-TW` / `ja` / `ko`）`ThemeSwitcher` 預覽切換器、`GET`/`PATCH /api/auth/me` 與 D1 `users.theme` 跨裝置同步，並更新 Fin Tank 水滴品牌圖示（`favicon.svg` 與 PWA 圖示）（[#14](https://github.com/timoyan/fin-tank/pull/14)）。

### Docs

- 重新擷取全部 6 張中英文 [`README.md`](README.md) / [`README.zh-TW.md`](README.zh-TW.md) 高解析度示範截圖（`docs/assets/demo-*.png`），呈現新版預設 **Water Drop** 主題配色，並於雙語 README 補充多主題外觀與跨裝置同步說明。
- 將 [`README.md`](README.md) 與 [`README.zh-TW.md`](README.zh-TW.md) 中的產品顯示名稱由 `fin-tank` 更新為 **Fin Tank**（保留 package 與 Cloudflare 資源識別名）。
- 新增瀏覽器支援（Browser Support）說明至 [`README.md`](README.md) 與 [`README.zh-TW.md`](README.zh-TW.md)，列出對應 Vite 8 Baseline Widely Available 目標版本（Chrome/Edge 111+、Firefox 114+、Safari/iOS 16.4+）與必要瀏覽器能力。

## [1.2.0] - 2026-12-30

### Added

- 多國語言擴充：新增日文（`ja`）與韓文（`ko`）完整支援（Spec `169`），補齊全站 16 組按需載入語言包（32 份新 JSON 檔、4 語系共 64 個獨立 Vite chunk）、`LanguageSwitcher` 四語原生選項（`English` / `繁體中文` / `日本語` / `한국어`）、4 語系圖表萬／億（`万`/`億`、`만`/`억`）刻度與日期／排序格式化，以及後端 `Accept-Language`、4 封帳號交易信範本與 AI 聊聊日／韓 System Prompt 與工具提示（[#12](https://github.com/timoyan/fin-tank/pull/12)）。

### Changed

- 語系切換器升級為下拉選單並支援系統預設：桌機側欄由單擊輪換改為 `LanguageSwitcher`（`variant="rail"`，展開與收合皆支援 portal 下拉選單），所有語系切換入口新增「系統預設（跟隨瀏覽器語系）」為預設選項並即時監聽 `window` `languagechange` 事件，選擇系統預設時清除 `ft-locale` 偏好設定，並同步重新擷取全部 6 張中英文 README 示範截圖（[#13](https://github.com/timoyan/fin-tank/pull/13)）。

### Docs

- 重新擷取繁體中文 [`README.zh-TW.md`](README.zh-TW.md) 3 張高解析度示範截圖（`docs/assets/demo-*-zh.png`），同步呈現新版可收合側欄語系切換器與一致的示範帳務畫面。

## [1.1.0] - 2026-12-30

### Added

- 多國語言支援 Phase 5（AI Chat, OAuth/MCP & Backend，Spec `168`）：新增 `chat`、`oauth` 兩組按需載入雙語語言包（`en` / `zh-TW`，獨立 Vite chunk）並於預載 `common` 補齊 `chatDock.*` 與 `apiErrors.*`，完成聊聊 AI 介面／草稿卡／圖片壓縮錯誤與雙語 System Prompt（跟隨 `Accept-Language`）、OAuth 授權同意頁與設定「外部代理」／稽核紀錄（含語系化時間與資源標籤）、4 封帳號交易信雙語範本（HTML 跳脫保護，零 `apps/mail` 變動），以及向後相容的後端 API 錯誤碼（`{ error, code? }`）與前端自動映射，正式完成全站 5 階段（16 namespaces × 2 語系）多國語言支援（[#11](https://github.com/timoyan/fin-tank/pull/11)）。
- 多國語言支援 Phase 4（Shared Ledgers & Portfolio Books，Spec `167`）：新增 `share`、`portfolioBooks` 兩組按需載入雙語語言包（`en` / `zh-TW`，4 個獨立 Vite chunk）並於預載 `common` 補齊 `inviteAccept.*` 冷啟動邀請提示，完成 `/share` 共享帳本（列表、建立、分頁、狀態橫幅、科目與範本、費用／多幣別／分攤／唯讀檢視、R2 收據上傳／壓縮／替代文字、統計報表、成員／參與者／邀請／MCP 權限）、共享投資簿（列表、建立、管理、成員與邀請、資本紀錄、月／年統計表）、共享殼層元件與網址邀請接受流程之完整英繁雙語化與即時語系切換測試（[#10](https://github.com/timoyan/fin-tank/pull/10)）。
- 多國語言支援 Phase 3（Portfolio, Loans, Schedules, Retirement & Tools，Spec `166`）：新增 `portfolio`、`loans`、`schedules`、`retirement`、`tools` 五組按需載入雙語語言包（`en` / `zh-TW`，10 個獨立 Vite chunk），完成個人投資持倉與 6 項操作表單、個人貸款與時間軸、排程工作區／月曆／建立精靈、退休試算（含台灣年金英譯、走勢圖與逐年表）、命令面板（保留英繁雙向關鍵字與標題搜尋）以及個人 CSV 匯出 UI／錯誤提示之完整英繁雙語化與即時語系切換測試（[#9](https://github.com/timoyan/fin-tank/pull/9)）。
- 多國語言支援 Phase 2（Dashboard & Personal Ledger，Spec `165`）：新增 `dashboard`、`ledger`、`tanks`、`report` 四組按需載入雙語語言包（`en` / `zh-TW`，8 個獨立 Vite chunk），實作預設水箱類型（`cash` / `credit_card`）與資金類型純 UI 顯示層雙語映射（零 D1／同步異動並保留使用者自訂名稱），並完成 `/dashboard`、`/personal`、交易流水與新增／編輯表單、水箱總覽與帳單彈窗、帳戶／水箱類型／科目管理、以及月報全分頁（含即時語系切換圖表／日曆）之英繁雙語化與雙語測試（[#7](https://github.com/timoyan/fin-tank/pull/7)）。
- 多國語言支援 Phase 1（Foundation + Auth + Shell，Spec `164`）：於 `apps/web/src/shared/i18n/` 建立 `i18next` + `react-i18next` 雙層動態按需載入架構（`locales/{en,zh-TW}/{common,auth,shell}.json` 切分為獨立 Vite chunk）、語系偵測與持久化（`ft-locale` → 瀏覽器語系 → `en`）、日期／數字格式 helper、CI key 對齊檢查（`yarn check:i18n` 接入 `test:harness`）、共用 `LanguageSwitcher`（登入頁、設定「一般」分頁與手機更多帳號頁）及桌機側欄一鍵語系切換鈕，並完成登入／Passkey／OIDC／重設密碼／驗證信箱／錯誤邊界／桌機側欄／手機底欄／文件標題／設定外框之英繁雙語化（[#6](https://github.com/timoyan/fin-tank/pull/6)）。

### Docs

- 更新英文首頁 [`README.md`](README.md) 截圖為全新英文介面（`docs/assets/demo-*.png`）、繁中 [`README.zh-TW.md`](README.zh-TW.md) 保留繁中介面截圖（`docs/assets/demo-*-zh.png`），並於雙語 README 補齊多國語言（`en` / `zh-TW`）功能亮點。

- 將 [`CONTRIBUTING.md`](CONTRIBUTING.md) 與 [`SECURITY.md`](SECURITY.md) 改為英文為主、文末附繁體中文摘要，對齊英文優先的開源文件風格（[#8](https://github.com/timoyan/fin-tank/pull/8)）。
- 新增 AI Agent 可讀的 Cloudflare 自架部署手冊 [`docs/cloudflare-setup.md`](docs/cloudflare-setup.md)，並於 `README.md` 與 `docs/README.md` 加入入口連結與提示詞範例（[#1](https://github.com/timoyan/fin-tank/pull/1)）。
- 於 [`docs/cloudflare-setup.md`](docs/cloudflare-setup.md) 補充多電腦部署的 `wrangler.local.toml` Bitwarden 備份與還原指南（含 PowerShell／macOS／Linux 剪貼簿一鍵腳本與 `bw` CLI 用法）（[#2](https://github.com/timoyan/fin-tank/pull/2)）。
- 梳理文件索引與狀態：[`docs/README.md`](docs/README.md) 依讀者角色重編 4 大分區並更新至 2026-12 現況、[`docs/task.md`](docs/task.md) 瘦身為僅保留未完成待辦、[`docs/roadmap.md`](docs/roadmap.md) 補齊 2026-12 已落地功能，並清理 `docs/architecture/` 內 6 個繪圖驗證暫存檔（[#3](https://github.com/timoyan/fin-tank/pull/3)）。
- 將首頁 `README.md` 調整為英文為主，原繁體中文版移至 [`README.zh-TW.md`](README.zh-TW.md) 並於頂部互連切換（[#4](https://github.com/timoyan/fin-tank/pull/4)）。
- 於 [`docs/roadmap.md`](docs/roadmap.md) 與 [`docs/task.md`](docs/task.md) 歸檔多國語言（i18n：`en` + `zh-TW`）5 階段架構與 Spec Kit 實施路線（[#5](https://github.com/timoyan/fin-tank/pull/5)）。

## 2026-12-29

### Added

- 首次公開開源發布（MIT License）：完整多租戶個人與共享財務管理系統，採用 React 19 + Vite SPA（FSD 六層架構、Panda CSS）搭配 Cloudflare Pages Functions、D1、Durable Objects、R2、Workers AI、Cron 與 Mail Workers。
- 個人財務核心：動態水箱類型與帳戶（現金、信用卡與帳單結清）、多幣別與雙級匯率快取、科目月度統計報表、離線優先同步（Zustand + LocalStorage + D1 LWW）、排程記帳與防重補登、個人投資持倉與自動市價同步（台股／美股／ETF／境內外基金一鍵同步）、年度配息報表、個人貸款試算、淨資產時間軸走勢圖、退休目標試算與雙儲蓄率追蹤。
- 共享協作：多人共享帳本（實付／分攤／帳本內結算、R2 多圖收據）、共享投資簿、邀請與角色權限核心，以及 Durable Objects WebSocket 即時失效通知。
- 帳號安全與外部整合：Email + 密碼（scrypt）、Passkey / WebAuthn 生物辨識、Google OIDC 第三方登入、10 分鐘 Step-Up 驗證、裝置工作階段與安全稽核日誌；內建 MCP Server（OAuth 2.1 + PKCE + 資源限縮 + 稽核日誌）與站內「聊聊」AI 財務助理（支援口語查帳、多模態圖片分析與草稿確認入帳）。
- 體驗與開源配套：桌機可收合側欄、手機 PWA 殼層（App Shortcuts）、`Cmd/Ctrl + K` 全域命令面板、UTF-8 BOM CSV 匯出、完整 `README.md`（含示範截圖）、`CONTRIBUTING.md`、`SECURITY.md`、GitHub Issue/PR 範本與 `scripts/wrangler-deploy.mjs` 本機覆寫部署流程。
