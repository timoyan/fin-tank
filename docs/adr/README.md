# Architecture Decision Records

Converge 後從 feature plan／research 抽出的**決策庫**（唯讀）。細節行為以程式與壓平 living spec（[`specs/`](../../specs/)）為準；本目錄回答「為什麼這樣切」。

**用法：** 依檔名 `NNN-slug.md` 對號入座。不要全文掃 100+ 檔——先看下方高頻表，再 `docs/adr/<nnn>-*.md`。

地圖見 [../README.md](../README.md)。

## 高頻（讀模型／sync／sharing／退休）

| ADR | 主題 |
|-----|------|
| [067](./067-sharing-kernel.md) | Sharing kernel（paths／roles） |
| [090](./090-tx-list-query.md)–[098](./098-tank-month-api.md) | 專用讀 API 起步（tx／stats／tank-month 等） |
| [099](./099-react-query-read-unify.md) | TanStack Query 統一讀 |
| [100](./100-catalog-read-api.md)–[102](./102-shared-read-api.md) | catalog／personal domain／shared 讀 |
| [103](./103-invalidate-only-sync.md)–[104](./104-slim-store-reads.md) | invalidate-only sync／slim store reads |
| [105](./105-members-read-api.md)–[108](./108-portfolio-dirty.md) | members／invest／templates slim／portfolio_dirty |
| [109](./109-ws-direct-invalidate.md)–[114](./114-sync-watermark.md) | WS dirty→invalidate、heal-only GET、watermark |
| [115](./115-split-shared-read-query.md) | `sharedRead/*` barrel |
| [116](./116-merged-read-query.md) | `useMergedReadQuery`／`mergeLwwRows` |
| [117](./117-slim-tx-workspace.md) | 瘦 tx workspace hooks |
| [118](./118-sync-rhythm-extract.md) | `clientSyncRhythmHelpers` |
| [119](./119-sharing-converge.md) | Sharing 收斂第二刀（invite／Members／factory） |
| [124](./124-retirement-plan.md) | 個人退休規劃（三表 LWW 同步／資產池／三層年金／多桶投影） |
| [125](./125-retirement-target-modes.md) | 退休目標模式切換（生活費／被動收入／最終資產＋SWR） |
| [126](./126-sharing-shell-converge.md) | Sharing 收斂第三刀（Panel／Header 殼＋members／revoke 工廠） |
| [127](./127-dual-savings-rate.md) | 雙儲蓄率追蹤（廣義儲蓄率含房貸本金＋勞退自提／流動性儲蓄率） |
| [135](./135-chat-answer-scope.md) | 問帳三個只讀：餘額、單筆流水、帳本名稱結算 |
| [136](./136-one-ledger-reply.md) | 問帳只回選中的那一本共享帳本 |
| [137](./137-personal-dividend-record.md) | 個人基金／ETF 配息記錄、DRIP 再投資與作廢設計 |
| [138](./138-passkey-webauthn.md) | Passkey / WebAuthn 生物辨識免密碼登入與憑證管理 |
| [139](./139-pwa-app-shortcuts.md) | PWA App Shortcuts（長按桌面圖示「快速記一筆」） |
| [140](./140-tw-stock-price-sync.md) | 台股／ETF 收盤價自動同步（TWSE / TPEx 官方 OpenAPI） |
| [141](./141-annual-dividend-report.md) | 年度配息報表與股息月曆（專用 D1 統計端點與退休覆蓋率共用模型） |
| [142](./142-net-worth-history.md) | 淨資產時間軸走勢圖（D1 快照表、純讀取 GET 與 `apps/cron` 每月 1 號封存） |
| [143](./143-chat-ai-enhancements.md) | 問帳 AI 強化（13 項唯讀工具、`chatReadDomains`、`verifiedTxIds` `?tx=` 白名單與快捷晶片） |
| [144](./144-csv-export.md) | 個人 CSV 明細匯出（D1 唯讀端點、UTF-8 BOM 與文字欄公式中和） |
| [145](./145-command-palette.md) | 全域命令面板（Cmd/Ctrl + K：純前端 FSD Slice、延遲掛載與 IME 防護） |
| [146](./146-mcp-category-create.md) | MCP 新增個人科目與群組（獨立 `finance:categories:create` scope、namespace 冪等鍵與零 D1 異動） |
| [147](./147-us-stock-price-sync.md) | 美股／美股 ETF 收盤價同步（Finnhub、美東 16:00 時段快取與零 D1 異動） |
| [148](./148-official-fund-nav.md) | 基金淨值改用官方開放資料（投信投顧公會 SITCA CSV 與集保結算所 TDCC OpenAPI） |
| [149](./149-colloquial-chat.md) | 聊聊口語分析與草稿確認寫入（模型只提案、確認才入帳） |
| [150](./150-chat-panel-maximize.md) | 聊聊面板放到最大與恢復預設大小（可用範圍最大化，非 Fullscreen API） |
| [151](./151-authn-identity.md) | 認證核心重寫（身分與憑證分表、`scrypt`、cookie-only session 與 `authenticate()`） |
| [152](./152-authn-oidc.md) | OpenID Connect Relying Party、`(issuer, subject)` 帳號連結與 10 分鐘 Step-Up 驗證 |
| [153](./153-authn-session-ops.md) | 工作階段管理、全域 Step-Up、CSRF `Origin` 防護與 `auth_audit_events` 安全稽核日誌 |
| [154](./154-authz-policy-kernel.md) | 授權政策核心（`#fn/authz`、`Principal` 聯集、MCP `tools/list` 過濾、聊聊與共享熱路徑收斂） |
| [155](./155-authz-handler-migration.md) | 授權 Handler 全面遷移（`#fn/authz/http`、`requireSessionCapability`、消除舊 `requireUser` 與零 D1 異動） |
| [156](./156-agent-grant-hardening.md) | Agent 授權強化與授權稽核（`resource_constraints`、Owner `allow_mcp_access`、`authz_audit_events`、OAuth 再次同意合併 scope 與 MCP／DCR 限流） |
| [157](./157-chat-image-analysis.md) | 「聊聊」圖片分析（多模態 `image_url`、前端 EXIF 壓縮、`#fn/chatImage` 驗證、純記憶體縮圖與零 D1／R2 異動） |
| [158](./158-agent-audit-log-ui.md) | 外部 Agent（MCP）授權稽核紀錄 UI（`GET /api/oauth/audit-events`、D1 分批名稱解析、`AgentAuditLog` 與零 D1 異動） |
| [159](./159-settings-account-security-layout.md) | 設定「帳戶」與「密碼與安全」頁面空間重整（桌機雙欄暖紙卡片、憑證按需展開、銀行｜其他並排與零後端異動） |
| [160](./160-oauth-consent-redesign.md) | OAuth 代理授權同意頁重設計與捲動架構修正（獨立視口捲動、`flex-shrink: 0`、Daily Desk 雙欄、`LEFT JOIN banks` 同名水箱辨識與零 D1 異動） |
| [161](./161-react-shell-perf-resilience.md) | 前端殼層效能與執行期容錯（`AppContext` 移除 26 欄位 `state`＋`useMemo`、窄 Zustand 訂閱、根層 `AppErrorBoundary`、殼層 `React.lazy` 與 `matchMedia` 斷點偵測） |
| [162](./162-collapsible-desktop-rail.md) | 桌機左側導覽欄可收合與響應式自動縮放（`220px`／`64px` icon-only、`matchMedia("(max-width: 1023px)")` 跨門檻自動收合／展開、手動切換與 `prefers-reduced-motion`） |
| [163](./163-chat-ui-polish.md) | 聊聊介面打磨與元件模組化（`useFinanceChat`、`memo(ChatMessageItem)`、防競態自動貼底與回到底部、複製／重新生成、思考中與已中斷提示、`.ft-chat-md-table` 暖紙排版） |
| [164](./164-i18n-foundation-auth-shell.md) | 多國語言 Phase 1（`i18next` 雙層動態 chunk 切分、客戶端 `ft-locale` 偵測與降級、登入／側欄／設定／手機帳號語系切換與 `check:i18n` CI 守門） |
| [165](./165-i18n-dashboard-personal-ledger.md) | 多國語言 Phase 2（`dashboard`/`ledger`/`tanks`/`report` 四組按需語言包、預設水箱／資金類型純 UI 顯示層對應零 D1 異動、即時語系 `useMemo` 響應與雙語測試預載） |
| [166](./166-i18n-portfolio-loans-schedules-retirement.md) | 多國語言 Phase 3（`portfolio`/`loans`/`schedules`/`retirement`/`tools` 五組按需語言包、`t` 注入純函式即時響應、命令面板雙向搜尋與個人貸款時間軸／CSV 前端邊界） |
| [167](./167-i18n-shared-ledgers-portfolio-books.md) | 多國語言 Phase 4（`share`/`portfolioBooks` 按需語言包、`common:inviteAccept.*` 冷啟動邀請提示、共享殼層與收據 helper 雙語化及動態 getter API fallback） |
| [168](./168-i18n-ai-oauth-backend.md) | 多國語言 Phase 5（`chat`/`oauth` 按需語言包、`common:chatDock.*`/`apiErrors.*`、後端 `#fn/locale` 與 `#fn/emailTemplates`、雙語 AI System Prompt 與向後相容 `{ error, code? }` 錯誤碼映射） |
| [169](./169-i18n-ja-ko.md) | 多國語言擴充：`ja` 日文與 `ko` 韓文（兩碼語系標籤正規化、CJK 萬／億圖表刻度、模組層 `LOCALIZED_NOTES`、4 語系交易信與 AI 聊聊提示詞對齊） |
| [170](./170-theme-presets.md) | 多主題外觀預設與跨裝置同步（修訂憲章原則 VI、單一來源 `[data-theme]` Panda tokens、`ThemeSwitcher` token 縮圖、零閃爍首繪與 `users.theme` + `GET`/`PATCH /api/auth/me`） |
| [171](./171-dashboard-redesign.md) | 總覽水箱水位重設計（方向 A1：全寬月脈搏＋個人淨資產、水箱水位列桌機 4 格展開／手機橫向滑動、5 欄交易流水與篩選分頁、Top 5 支出分類＋「剩餘」、精簡 `不進水箱` 共享卡與 `/api/stats/recent` 水箱關聯） |
| [172](./172-chat-model-profile-fallback.md) | 聊聊模型 Profile 抽象與 5xx 模態備援（`#fn/chatModel`、選用 `CHAT_MODEL_*` 覆寫、依當次 `messages` 是否含 `image_url` 自動降級文字／圖片備援與 `extraParams`/`supportsTools` 隔離） |
| [173](./173-retirement-simplification.md) | 退休試算介面簡化（方案 A：單頁核心 4 輸入＋一句話結論＋4 個預設收合進階區、`ParamsAndEventsSection`/`TaiwanPensionsSection` 拆分與零 D1 異動） |
| [174](./174-shared-portfolio-holdings.md) | 共享投資簿獨立「持倉」頁籤（方案 1A：`portfolio_instruments`/`portfolio_positions`/`portfolio_trades`、移動平均重播、複用台美股／基金報價同步與嚴格隔離個人淨資產） |
| [175](./175-chat-read-widgets.md) | 聊聊唯讀資料卡片（A2UI 方案 B1：後端 `chatReads` 於 SSE preamble 決定性輸出 4 種封閉白名單卡片、零額外 LLM token、零 D1 異動與零新依賴） |
| [176](./176-mcp-read-expansion.md) | MCP 唯讀能力擴充（個人進階 6 唯讀工具歸屬 `finance:read`＋共享投資簿 3 唯讀工具獨立 `finance:portfolio-books:read`、`portfolioBookIds` 資源限縮優先於 `allow_mcp_access`、4 語系 Consent/Grants UI 與零 D1 異動） |

現況架構總覽：[../react-query-read-model.md](../react-query-read-model.md)、[../store.md](../store.md)。結構下一刀：[../codebase-health.md](../codebase-health.md)。

## 其餘

`001`–`066`、`074`–`089` 等為歷史功能／UI／效能決策；檔名即索引，需要時再開。對帳單 OCR／解析相關 ADR（約 039–045）對應功能**已移除**，勿當產品真相。
