# Documentation

`fin-tank` 的文件依讀者角色分層如下。治理憲法與目錄慣例見 [`.specify/memory/constitution.md`](../.specify/memory/constitution.md)。

- **想直接自架到 Cloudflare？** → [cloudflare-setup.md](./cloudflare-setup.md)（可直接交給 AI Agent 執行）
- **新人開發從這裡開始** → [onboarding.md](./onboarding.md)（約 60 分鐘：心智模型、資料流、目錄與本機跑起來）

---

## 文件索引（對齊 2026-12 現況）

### 🚀 上手與自架部署

| 檔案 | 職責 |
|------|------|
| [cloudflare-setup.md](./cloudflare-setup.md) | Cloudflare 自架部署 Runbook（AI Agent 可讀、含多機 Bitwarden 備份還原） |
| [onboarding.md](./onboarding.md) | 新人 day-1 路徑（心智模型＋必讀順序＋本機啟動） |

### 📖 產品與規劃

| 檔案 | 職責 |
|------|------|
| [requirements.md](./requirements.md) | 產品行為真相 |
| [glossary.md](./glossary.md) | 產品用語對照（水箱／帳本／流水 ↔ 型別） |
| [roadmap.md](./roadmap.md) | 產品完成／不做／下一步總覽 |
| [task.md](./task.md) | **僅未完成**待辦與延後候選項 |

### 🏗️ 架構與開發規範

| 檔案 | 職責 |
|------|------|
| [fsd.md](./fsd.md) | 前端 FSD 六層架構與 Fallow 邊界導讀（`apps/web/src/`） |
| [store.md](./store.md) | Zustand finance store（寫緩衝／LWW overlay） |
| [react-query-read-model.md](./react-query-read-model.md) | 讀模型現況：TanStack Query＋專用 GET＋WS sync invalidation |
| [patterns.md](./patterns.md) | 設計模式與工程技巧速查 |
| [ui-kit.md](./ui-kit.md) | 共用元件／Panda recipes／`--ft-*` token 索引 |
| [mobile-ui.md](./mobile-ui.md) | 手機／窄螢幕 PWA UI 規範 |
| [testing.md](./testing.md) | 測試策略（單元／Workers API／Playwright E2E） |
| [codebase-health.md](./codebase-health.md) | 結構健康紀錄與下一步（已全數收斂） |
| [architecture/fin-tank-runtime.html](./architecture/fin-tank-runtime.html) | 執行期系統架構互動圖（瀏覽器開啟檢視） |

### 💬 AI 專題導讀

| 檔案 | 職責 |
|------|------|
| [ai-chat-walkthrough.md](./ai-chat-walkthrough.md) | 站內「聊聊」AI 財務助理實作導讀（逐檔說明） |
| [ai-stream-practice.md](./ai-stream-practice.md) | 早期 Workers AI 串流練習筆記（非產品功能） |

### 📚 歸檔索引（需要時再查，勿全文掃）

| 入口 | 用途 |
|------|------|
| [adr/README.md](./adr/README.md) | Spec Kit converge 後架構決策庫（唯讀） |
| [../specs/README.md](../specs/README.md) | 已落地功能的壓平 living specs |

根目錄入口：[README.md](../README.md)（簡介／本機啟動／部署摘要）、[CHANGELOG.md](../CHANGELOG.md)（變更紀錄）、[CONTRIBUTING.md](../CONTRIBUTING.md)（貢獻指南）、[SECURITY.md](../SECURITY.md)（安全通報）。

日常 Agent 規則：[`.agents/AGENTS.md`](../.agents/AGENTS.md)、[`.agents/rules/herdr-role-collaboration.md`](../.agents/rules/herdr-role-collaboration.md)（Orca／Herdr 多 pane 協作規範）、[`.cursor/rules/`](../.cursor/rules/)。

---

## 產品現況（對照程式）

| 區塊 | 現況 |
|------|------|
| 路由 | 桌機可收合左側欄：`/dashboard` `/personal` `/share`（帳本｜投資）`/schedule` `/retirement`＋獨立 `/settings` 頁；手機底欄四項：總覽｜個人｜共享｜更多（`/more?tab=account\|schedule\|retirement\|settings\|rates`） |
| 個人總帳 | 流水、多幣別水箱、科目、排程自動補登、個人貸款、個人持倉（台／美股／ETF／基金一鍵市價同步、年度配息報表）、淨資產時間軸、退休試算、CSV 匯出、`Cmd/Ctrl + K` 命令面板 |
| 共享 | 共享帳本（實付／分攤／帳本內結算，不進個人總帳）＋共享投資簿（不扣個人水箱）＋R2 非公開收據圖＋`UserPresence` DO WebSocket 即時推送 |
| 銀行／卡 | 銀行＋帳號／信用卡；出帳日；**銀行繳費**（`pay-bank-bill`，單一銀行多張卡統一繳帳單）；單卡 `payCreditCardBill` 僅留 store 相容／測試用 |
| AI 與外部整合 | 站內「聊聊」AI 財務助理（Workers AI、口語查帳、收據圖片分析、草稿確認入帳）；OAuth 2.1 + PKCE + MCP Server（資源限縮與稽核日誌） |
| 認證與安全 | Email＋密碼（scrypt）、Passkey / WebAuthn、Google OIDC（選填）、Step-Up 步進驗證、裝置工作階段與安全稽核日誌 |
| 讀／寫 | 列表／統計走專用 GET＋TanStack Query；Zustand＝寫緩衝／LWW overlay；sync＝push＋heal／invalidate |
| 已移除 | 對帳單 PDF 解析、OCR、Workers AI 抽列、格式學習、水箱「對帳」上傳；Expo 原生客戶端（`apps/mobile` 與 `/api/native`，手機統一走 Web PWA） |

後端入口：`apps/web/functions/api/`（`auth`、`sync`、`rates`、`fund-nav`、`ledgers`、`portfolio-books`、`receipts`、`export`、`ws`、`mcp`、`chat`、`stats`、`internal/cron`）。主站位於 `apps/web/`；輔助 Workers 為 `apps/presence/`、`apps/mail/`、`apps/cron/`。

---

## 新功能流程（Spec Kit）

新功能**只**走 Spec Kit，執行期產出在 `specs/<feature>/` → converge 後壓平為 `specs/<nnn>-<name>.md`，架構決策寫入 `docs/adr/`。

流程：`/speckit-specify` → **clarify** → plan → tasks → **analyze** → implement → `review-code` → **converge**。細節見 [`.agents/AGENTS.md`](../.agents/AGENTS.md) 與 [`.cursor/rules/speckit-pipeline.mdc`](../.cursor/rules/speckit-pipeline.mdc)。**禁止**於 `docs/plans/` 新增計劃檔。

> 註：`specs/039`–`044` 等對帳單解析規格僅為歷史設計紀錄，該功能已移除，請勿依舊 spec 加回。
