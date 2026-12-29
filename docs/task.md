# 任務清單（未完成）

產品完成／不做 → [roadmap.md](./roadmap.md)。結構債下一刀 → [codebase-health.md](./codebase-health.md)。變更紀錄 → [CHANGELOG.md](../CHANGELOG.md)。壓平 specs → [../specs/README.md](../specs/README.md)。

---

## 可選工程加深

見 [testing.md](./testing.md)。A0–A4／B0–B4／B-portfolio／B-retirement 已完成。

- [x] **A4** members／revoke Workers 測試（已納入 `126-sharing-shell-converge`）
- [x] **B3／B4**（可選）轉帳／排程防重／離線同步／雙 context 邀請與 `/retirement` 煙測（`apps/web/e2e/b3-b4-retirement.spec.ts`）

## 低優先／延後

- [ ] 收據 OCR／自動填草稿（v1 不做）
- [ ] 日常總帳 `Transaction` 附收據（v1 不做）
- [x] URL `?tx=` 打開某筆修正（url-query Q5）

## 候選點子（未排程，2026-12-15）

要實作任何一項前，仍須走 Spec Kit 流程；以下僅作靈感封存。

### 財務洞察與投資
- [x] **淨資產時間軸走勢圖（Net Worth History）**：D1 `net_worth_snapshots` 留存水箱＋個人持倉＋共享投資權益＋貸款快照，繪製跨月淨資產成長曲線與資產配置變化；`GET` 採純讀取並由 `apps/cron` 每月 1 號台北時間自動封存上個月，支援手動拍攝本月與彈窗補登歷史（見 [specs/142-net-worth-history.md](../specs/142-net-worth-history.md)、[ADR 142](./adr/142-net-worth-history.md)）。
- [x] **年度配息報表與股息月曆**：延續個人基金／ETF 配息記錄（PR #114），提供全年每月配息分布圖、標的拆解與配息對月支出覆蓋率並銜接 `/retirement`（見 [specs/141-annual-dividend-report.md](../specs/141-annual-dividend-report.md)、[ADR 141](./adr/141-annual-dividend-report.md)）。
- [ ] **科目月預算與超支預警（Category Budgets）**：在科目或群組設定每月預算上限，於月報與總覽顯示消耗進度條與提醒。
- [x] **美股／美股 ETF 收盤價同步**：延續台股 `tw_stock` 架構，透過 Finnhub（`FINNHUB_API_KEY`）與既有 `market_price_cache(provider='us_stock', code)`（美東 16:00 `#pre`/`#post` DST 快取、零 D1 schema 異動）補齊個人 `USD` 股票／ETF 同步、自動背景更新與排程預同步（見 [specs/147-us-stock-price-sync.md](../specs/147-us-stock-price-sync.md)、[ADR 147](./adr/147-us-stock-price-sync.md)）。

### 問帳 AI 強化
- [x] **補齊問帳讀取工具（持倉／配息／貸款／退休）**：擴充 `functions/lib/chatReads.ts` 與 `functions/lib/chatReadDomains.ts`，支援查詢個人投資持倉明細（含獨立共享投資簿權益）、年度配息紀錄、進行中貸款餘額／利率、退休試算進度與跨月淨資產歷史快照（見 [specs/143-chat-ai-enhancements.md](../specs/143-chat-ai-enhancements.md)、[ADR 143](./adr/143-chat-ai-enhancements.md)）。
- [x] **問帳快捷提問與流水 Deep Link**：空白狀態提供 6 枚常用提問晶片與「新對話」重置；回覆提及單筆可編輯日常流水時附帶經 `verifiedTxIds` 白名單驗證之 `?tx=<id>` 連結直接開啟修正抽屜（見 [specs/143-chat-ai-enhancements.md](../specs/143-chat-ai-enhancements.md)、[ADR 143](./adr/143-chat-ai-enhancements.md)）。

### 日常手感與體驗打磨
- [x] **全域命令面板（`Cmd/Ctrl + K`）**：純前端 FSD slice `features/command-palette` 延遲掛載於桌機 `AuthenticatedShell`（側欄附「快速搜尋」與平台快捷鍵提示），提供 10 項工作區導覽、4 項快捷動作（記一筆／問帳 AI／匯率表／立即同步）與本機未刪除個人流水即時搜尋（最多 8 筆直達 `/personal?tx=`），完整支援 `combobox`/`listbox`/`option` ARIA 與 IME 防護（見 [specs/145-command-palette.md](../specs/145-command-palette.md)、[ADR 145](./adr/145-command-palette.md)）。
- [x] **CSV 匯出（含 UTF-8 BOM）**：新增 `GET /api/export/csv` 與 `features/export-csv`，支援指定月份／年度之個人日常流水、投資交易與配息明細匯出（RFC 4180、CRLF、文字欄公式注入中和、負數維持純數值），掛載於「設定 → 資料」與統計報表「明細匯出」快捷彈窗（見 [specs/144-csv-export.md](../specs/144-csv-export.md)、[ADR 144](./adr/144-csv-export.md)）。
- [x] **PWA App Shortcuts**：於 `manifest.webmanifest` 加入長按桌面圖示「快速記一筆」捷徑（見 [specs/139-pwa-app-shortcuts.md](../specs/139-pwa-app-shortcuts.md)、[ADR 139](./adr/139-pwa-app-shortcuts.md)）。

### 技術練功與多端擴充
- [x] **Passkey / WebAuthn 生物辨識登入**：於 Cloudflare Workers + D1 支援 Face ID／Touch ID 免密登入（見 [specs/138-passkey-webauthn.md](../specs/138-passkey-webauthn.md)、[ADR 138](./adr/138-passkey-webauthn.md)）。
  <details>
  <summary>實作備忘（v1 Web + PWA 範圍與坑點）</summary>

  - **產品邊界（v1）**：保留 Email＋密碼當主帳號與復原管道（不移除 `users.password_hash`）；採用 Discoverable Credential（`residentKey: "required"`）免填 Email 一鍵登入；支援 Web + PWA（手機 Safari / Chrome 可直接用 Face ID / 指紋）。
  - **D1 Schema（2 張表 + 遠端 migration SQL）**：
    - `user_passkeys`：`id`（credentialID, base64url PK）、`user_id`（FK + index）、`public_key`（COSE base64url）、`counter`、`transports`（JSON）、`device_type`、`backed_up`、`name`、`created_at`、`last_used_at`。
    - `webauthn_challenges`：`id`（PK）、`challenge`、`user_id`（登入時為 `NULL`）、`kind`（`'register'`｜`'login'`）、`expires_at`（TTL 5 分鐘，單次消耗防重放）。
  - **後端（Pages Functions）**：
    - 套件：`@simplewebauthn/server`（v11+ 純 Web Crypto，原生相容 Workers）＋前端 `@simplewebauthn/browser`。
    - 邏輯放 `apps/web/functions/lib/passkeys.ts`；API 放 `apps/web/functions/api/auth/passkey/`：
      - 綁定（`requireUser`）：`POST register/options`（帶 `excludeCredentials`）、`POST register/verify`。
      - 登入（套用 `authAttemptAllowed`）：`POST login/options`、`POST login/verify`（驗證簽章與 `counter`、檢查 `email_verified !== 0`、複用 `createSession()` 發 `fin_tank_session` Cookie）。
      - 管理（`requireUser`）：`GET /api/auth/passkeys`、`DELETE /api/auth/passkeys/[id]`（強制 `WHERE id = ? AND user_id = ?`；選配 `PATCH` 改名）。
  - **前端（Web SPA / FSD）**：
    - `apps/web/src/shared/auth/` 封裝 `startRegistration` / `startAuthentication` 與取消錯誤轉譯。
    - 新 feature `src/features/manage-passkeys` 掛於 `SettingsDrawer.tsx` 密碼分頁（`ChangePasswordForm` 下方），提供新增裝置與清單刪除。
    - `LoginPage.tsx` 登入模式加「使用 Passkey 登入」按鈕（`browserSupportsWebAuthn()` 偵測），成功呼叫既有 `onAuthenticated(user)`；Conditional UI（`autocomplete="username webauthn"`）留到 v2，避免與 `EmailInput` 自製網域下拉衝突。
  - **關鍵坑點**：
    - `rpID`／Origin 嚴格綁定：`fin-tank.pages.dev` 位於 PSL，正式網域與每次 deploy 的 `<hash>.fin-tank.pages.dev` 預覽網址無法共用 Passkey；用環境變數 `WEBAUTHN_RP_ID`、`WEBAUTHN_EXPECTED_ORIGINS` 控管白名單，勿無條件信任 `Host`/`Origin`。
    - 開工前確認 `apps/web/wrangler.toml`（目前 `compatibility_date = "2024-01-01"`）打包 `@simplewebauthn/server` 無需額外相容旗標。
  - **測試**：Workers API 單元測試（challenge 過期/重放、origin 拒絕、`email_verified=0`、跨帳號刪除、counter）；Playwright 透過 Chromium CDP `WebAuthn.addVirtualAuthenticator` 自動測完綁定 → 登出 → 免密登入 → 刪除。
  </details>

## 已定案不做／已移除（勿重開）

- Expo / React Native 原生客戶端（`apps/mobile` 與 `/api/native/*`，已於 2026-12-16 移除；手機端統一走 Web PWA）

- 雲端 Whisper／音檔上傳／貼上記帳草稿
- 頁內 Web Speech
- 銀行對帳單 PDF 解析／OCR／格式學習／對帳上傳（繳費與出帳日仍在）
- L3 分帳結算進總帳
