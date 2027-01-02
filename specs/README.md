# Living specs（壓平）

Spec Kit 執行期產出在 `specs/<feature>/`（`spec.md`／`plan.md`／`tasks.md` 等）。**converge 成功後**壓平成本目錄的 `NNN-slug.md`，決策進 [`docs/adr/`](../docs/adr/)，並刪掉 transient 資料夾。

**用法：**

- 查「這 feature 做成什麼」→ 本目錄對應 `NNN-*.md`
- 查「為什麼這樣切」→ [`docs/adr/README.md`](../docs/adr/README.md)
- 查「下一刀結構債」→ [`docs/codebase-health.md`](../docs/codebase-health.md)
- 查產品完成／不做 → [`docs/roadmap.md`](../docs/roadmap.md)

勿全文掃 100+ 檔；先看下表。

## 高頻（近期）

| Spec | 主題 |
|------|------|
| [067-sharing-kernel.md](./067-sharing-kernel.md) | Sharing kernel |
| [099-react-query-read-unify.md](./099-react-query-read-unify.md)–[114-sync-watermark.md](./114-sync-watermark.md) | 讀模型 ladder／WS／watermark |
| [115-split-shared-read-query.md](./115-split-shared-read-query.md) | 拆 shared 讀 hook |
| [116-merged-read-query.md](./116-merged-read-query.md) | merge 工廠 |
| [117-slim-tx-workspace.md](./117-slim-tx-workspace.md) | 瘦 tx workspace |
| [118-sync-rhythm-extract.md](./118-sync-rhythm-extract.md) | sync rhythm helpers |
| [119-sharing-converge.md](./119-sharing-converge.md) | Sharing 收斂第二刀 |
| [124-retirement-plan.md](./124-retirement-plan.md) | 個人退休試算與養老規劃（`/retirement`） |
| [125-retirement-target-modes.md](./125-retirement-target-modes.md) | 可切換退休目標模式與 SWR／年金扣除 |
| [126-sharing-shell-converge.md](./126-sharing-shell-converge.md) | Sharing 收斂第三刀 |
| [127-dual-savings-rate.md](./127-dual-savings-rate.md) | 雙儲蓄率追蹤（廣義／流動性儲蓄率與四項拆解） |
| [135-chat-answer-scope.md](./135-chat-answer-scope.md) | 問帳補上淨資產、單筆流水與帳本結算 |
| [136-one-ledger-reply.md](./136-one-ledger-reply.md) | 問帳只回選中的那一本共享帳本 |
| [137-personal-dividend-record.md](./137-personal-dividend-record.md) | 個人投資基金／ETF 配息記錄 |
| [138-passkey-webauthn.md](./138-passkey-webauthn.md) | Passkey / WebAuthn 生物辨識免密碼登入與憑證管理 |
| [139-pwa-app-shortcuts.md](./139-pwa-app-shortcuts.md) | PWA App Shortcuts — 快速記一筆 |
| [140-tw-stock-price-sync.md](./140-tw-stock-price-sync.md) | 台股／ETF 收盤價自動同步（TWSE / TPEx） |
| [141-annual-dividend-report.md](./141-annual-dividend-report.md) | 年度配息報表與股息月曆 |
| [142-net-worth-history.md](./142-net-worth-history.md) | 淨資產時間軸走勢圖（D1 快照、純讀取 GET、每月 1 號 Cron Worker） |
| [143-chat-ai-enhancements.md](./143-chat-ai-enhancements.md) | 問帳 AI 強化（持倉／配息／貸款／退休／淨資產快照讀取＋快捷提問與 `?tx=` Deep Link） |
| [144-csv-export.md](./144-csv-export.md) | 個人 CSV 明細匯出（UTF-8 BOM、三類 MECE 資料集與公式注入防護） |
| [145-command-palette.md](./145-command-palette.md) | 全域命令面板（Cmd/Ctrl + K：桌機導覽、常用動作與個人流水即時搜尋） |
| [146-mcp-category-create.md](./146-mcp-category-create.md) | MCP 新增個人科目與群組（`list_category_groups`、`create_category_group`、`create_category` 與 `finance:categories:create`） |
| [147-us-stock-price-sync.md](./147-us-stock-price-sync.md) | 美股／美股 ETF 收盤價同步（個人 USD 股票／ETF、Finnhub 與美東時段快取） |
| [148-official-fund-nav.md](./148-official-fund-nav.md) | 基金淨值改用官方開放資料（投信投顧公會 SITCA CSV 與集保結算所 TDCC OpenAPI） |
| [149-colloquial-chat.md](./149-colloquial-chat.md) | 聊聊：口語化分析與草稿確認後新增財務事件 |
| [150-chat-panel-maximize.md](./150-chat-panel-maximize.md) | 聊聊面板放到最大與恢復預設大小 |
| [151-authn-identity.md](./151-authn-identity.md) | 認證核心重寫（身分與憑證分表、`scrypt`、cookie-only `authenticate()`） |
| [152-authn-oidc.md](./152-authn-oidc.md) | OpenID Connect Relying Party（Google 登入、帳號連結與 Step-Up） |
| [153-authn-session-ops.md](./153-authn-session-ops.md) | 工作階段管理、全域 Step-Up、CSRF `Origin` 防護與安全稽核日誌 |
| [154-authz-policy-kernel.md](./154-authz-policy-kernel.md) | 授權政策核心（`#fn/authz`、MCP `tools/list` 過濾、聊聊與共享熱路徑收斂） |
| [155-authz-handler-migration.md](./155-authz-handler-migration.md) | 授權 Handler 全面遷移（`requireSessionCapability`、`authorizeSession`、消除舊 `requireUser`） |
| [156-agent-grant-hardening.md](./156-agent-grant-hardening.md) | Agent 授權強化與授權稽核（`resource_constraints`、Owner `allow_mcp_access`、`authz_audit_events`、OAuth 再次同意合併 scope 與 MCP／DCR 限流） |
| [157-chat-image-analysis.md](./157-chat-image-analysis.md) | 「聊聊」圖片分析（單圖多模態問答與草稿預填、前端壓縮、純記憶體縮圖與零儲存異動） |
| [158-agent-audit-log-ui.md](./158-agent-audit-log-ui.md) | 外部 Agent（MCP）授權稽核紀錄 UI（`GET /api/oauth/audit-events`、結果／代理篩選與繁中標籤檢視） |
| [159-settings-account-security-layout.md](./159-settings-account-security-layout.md) | 設定「帳戶」與「密碼與安全」頁面空間重整（桌機雙欄暖紙卡片、憑證表單按需展開與帳戶銀行｜其他並排） |
| [160-oauth-consent-redesign.md](./160-oauth-consent-redesign.md) | OAuth 代理授權同意頁重設計與捲動修正（獨立捲動視口、Daily Desk 雙欄、同名水箱銀行／幣別辨識與限高快選篩選） |
| [161-react-shell-perf-resilience.md](./161-react-shell-perf-resilience.md) | 前端殼層效能與執行期容錯（`AppContext` 解耦、`AppErrorBoundary`、桌機／手機殼層延遲載入與 `matchMedia` 斷點切換） |
| [162-collapsible-desktop-rail.md](./162-collapsible-desktop-rail.md) | 桌機左側導覽欄可收合與響應式自動縮放（`220px`／`64px` icon-only、`1024px` 跨門檻自動收合／展開與無障礙對齊） |
| [163-chat-ui-polish.md](./163-chat-ui-polish.md) | 聊聊介面打磨與元件模組化（`useFinanceChat`、`ChatMessageItem`、回到底部浮動鈕、複製／重新生成、思考中／已中斷與財務 Markdown 表格排版） |
| [164-i18n-foundation-auth-shell.md](./164-i18n-foundation-auth-shell.md) | 多國語言支援 Phase 1（Foundation + Auth + Shell：`i18next` 雙層按需載入、日期／數字格式 helper、CI `check:i18n`、語系切換器與認證／殼層／設定外框雙語化） |
| [165-i18n-dashboard-personal-ledger.md](./165-i18n-dashboard-personal-ledger.md) | 多國語言支援 Phase 2（Dashboard & Personal Ledger：`dashboard`/`ledger`/`tanks`/`report` 按需語言包、預設水箱類型純 UI 雙語顯示映射、個人總覽／流水／記帳表單／帳戶科目管理與月報雙語化） |
| [166-i18n-portfolio-loans-schedules-retirement.md](./166-i18n-portfolio-loans-schedules-retirement.md) | 多國語言支援 Phase 3（Portfolio, Loans, Schedules, Retirement & Tools：`portfolio`/`loans`/`schedules`/`retirement`/`tools` 五組按需語言包、個人持倉／貸款／排程／退休試算／命令面板雙向搜尋與 CSV 匯出雙語化） |
| [167-i18n-shared-ledgers-portfolio-books.md](./167-i18n-shared-ledgers-portfolio-books.md) | 多國語言支援 Phase 4（Shared Ledgers & Portfolio Books：`share`/`portfolioBooks` 按需語言包、`common:inviteAccept.*` 冷啟動邀請提示、`/share` 共享帳本／收據／邀請／共享投資簿與共享殼層雙語化） |
| [168-i18n-ai-oauth-backend.md](./168-i18n-ai-oauth-backend.md) | 多國語言支援 Phase 5（AI Chat, OAuth/MCP & Backend：`chat`/`oauth` 按需語言包、`common:chatDock.*` 與 `common:apiErrors.*`、`Accept-Language` 傳遞與解析、聊聊 UI＋雙語 System Prompt、OAuth 授權同意頁／Agent 稽核紀錄、4 封雙語交易信與向後相容 API 錯誤碼映射） |
| [169-i18n-ja-ko.md](./169-i18n-ja-ko.md) | 多國語言擴充：日文（`ja`）與韓文（`ko`）（4 語系 × 16 namespaces 共 64 份按需語言包、4 語系圖表萬／億刻度與日期／排序格式化、`Accept-Language`、4 封多語交易信與 AI 聊聊日／韓 System Prompt 與工具提示） |
| [170-theme-presets.md](./170-theme-presets.md) | 多主題外觀預設（`water-drop` 預設、`deep-reservoir`、`warm-paper` 單一來源 `[data-theme]` token、零閃爍首繪、`Settings → General` 4 語系色票切換器、`GET`/`PATCH /api/auth/me` 與 D1 `users.theme` 跨裝置同步、水滴 favicon 與 PWA 圖示） |
| [171-dashboard-redesign.md](./171-dashboard-redesign.md) | 總覽水箱水位重設計（方向 A1：全寬月脈搏＋個人總淨資產、水箱水位列與桌機 4 格預設展開／手機橫向滑動、5 欄本月交易流水與全部／支出／收入／投資篩選、Top 5 支出分類＋「剩餘」、精簡 `不進水箱` 共享卡與 `/api/stats/recent` 水箱關聯） |
| [172-chat-model-profile-fallback.md](./172-chat-model-profile-fallback.md) | 聊聊模型 Profile 抽象與 5xx 自動備援（`#fn/chatModel`、選用 `CHAT_MODEL_*` 環境變數覆寫、模態感知文字／圖片自動備援與 `extraParams`／`supportsTools` 隔離） |
| [173-retirement-simplification.md](./173-retirement-simplification.md) | 退休試算介面簡化（方案 A：單頁核心 4 輸入＋一句話結論卡＋4 個預設收合進階區、`ParamsAndEventsSection`/`TaiwanPensionsSection` 拆分、4 語系術語說明與零 D1 異動） |
| [174-shared-portfolio-holdings.md](./174-shared-portfolio-holdings.md) | 共享投資簿獨立「持倉」頁籤（方案 1A：`portfolio_instruments`/`portfolio_positions`/`portfolio_trades`、股票／ETF／基金分類、移動平均交易流水重播、複用台美股與基金報價同步、`GET /api/portfolio-books/:bookId/holdings` 與 `ledgers` sync，嚴格隔離個人水箱／淨資產／退休／資本帳並補齊 4 語系） |
| [175-chat-read-widgets.md](./175-chat-read-widgets.md) | 聊聊唯讀資料卡片（A2UI 方案 B1：後端 `chatReads` 於 SSE preamble 決定性輸出最多 2 張去重唯讀卡——月度收支、水箱與淨資產、個人投資持倉、退休試算進度；零 D1 異動、零新依賴、完整支援三主題／4 語系／375px 窄螢幕與 `sessionStorage` 持久） |
| [176-mcp-read-expansion.md](./176-mcp-read-expansion.md) | MCP 唯讀能力擴充（個人進階 6 唯讀工具歸屬 `finance:read`＋共享投資簿 3 唯讀工具與獨立 scope `finance:portfolio-books:read`、`portfolioBookIds` 資源限縮、`allow_mcp_access` 與稽核守門、4 語系 OAuth Consent/Grants UI 與零 D1 異動） |
| [080-native-login.md](./080-native-login.md)–[084-native-transfer-payoff.md](./084-native-transfer-payoff.md) | Expo 登入／記帳／調撥繳卡 |

## 審查稿／總覽稿（尚未進 Spec Kit 或總覽索引）

這些檔給人審閱或作跨刀總覽，不取代 living spec。

| 檔案 | 主題 |
|------|------|
| [authn-rewrite.md](./authn-rewrite.md) | Authentication 完整重寫總覽（✅ 已由 `151`–`153` 完成上線） |
| [authn-authz-rewrite.md](./authn-authz-rewrite.md) | Authorization 政策層重寫與 Agent 授權強化總覽（✅ 已由 `154`–`156` 全部完成） |
| [authz-policy-redesign.md](./authz-policy-redesign.md) | 權限政策層重新設計（刀 1 保守收斂對照稿） |
| [authz-ai-oss-gaps.md](./authz-ai-oss-gaps.md) | AI／MCP 場景對照開源方案的缺口 |

## 注意

- `039`–`044` 等對帳單／解析 specs 是**當時設計紀錄**；功能已移除，不要依它們加回解析。
- 連結請用壓平檔 `specs/NNN-slug.md`，不要連已刪的 `specs/NNN-slug/` 目錄。
