# Documentation

fin-tank 的文件分層如下。憲法與目錄慣例見 [`.specify/memory/constitution.md`](../.specify/memory/constitution.md)。

**新人從這裡開始 → [onboarding.md](./onboarding.md)**（約 60 分鐘路徑）。

## 作用中（請讀這裡）

對齊 **2026-11 現況**（對帳單 OCR／解析已移除；繳信用卡費與銀行出帳日仍在；讀模型 RQ P0–P4／109–114、Sharing 119/126、退休規劃 124/125 與桌機左側欄／獨立設定頁已落地）。

| 檔案 | 職責 |
|------|------|
| [onboarding.md](./onboarding.md) | 新人 day-1 路徑（心智模型＋必讀順序） |
| [cloudflare-setup.md](./cloudflare-setup.md) | Cloudflare 自架部署 Runbook（AI Agent 可直接讀並執行建置） |
| [roadmap.md](./roadmap.md) | 產品完成／不做／下一步（短表） |
| [codebase-health.md](./codebase-health.md) | 結構債下一刀（不是 Spec Kit、不是 checklist） |
| [requirements.md](./requirements.md) | 產品行為真相 |
| [glossary.md](./glossary.md) | 產品用語對照（水箱／帳本／流水 ↔ 型別） |
| [store.md](./store.md) | Zustand finance store（寫緩衝／LWW overlay） |
| [react-query-read-model.md](./react-query-read-model.md) | 讀模型現況：RQ＋專用 API＋sync invalidation |
| [fsd.md](./fsd.md) | 前端 FSD／Fallow 導讀（`apps/web/src/`） |
| [patterns.md](./patterns.md) | 設計模式與技巧 |
| [testing.md](./testing.md) | 測試策略 |
| [mobile-ui.md](./mobile-ui.md) | 手機／窄螢幕 UI |
| [ui-kit.md](./ui-kit.md) | 元件／class／token 索引 |
| [task.md](./task.md) | **僅未完成**待辦（可選工程加深／延後項） |
| [ai-stream-practice.md](./ai-stream-practice.md) | 一次的 Workers AI 串流練習（不是產品功能） |
| [ai-chat-walkthrough.md](./ai-chat-walkthrough.md) | 聊聊每個檔、每段程式在做什麼 |

索引（勿全文掃）：

| 入口 | 用途 |
|------|------|
| [adr/README.md](./adr/README.md) | converge 後決策庫（唯讀） |
| [../specs/README.md](../specs/README.md) | 壓平 living specs |

根目錄 [README.md](../README.md)＝安裝／dev／deploy。變更紀錄 [CHANGELOG.md](../CHANGELOG.md)。

日常 Agent 規則：[`.agents/AGENTS.md`](../.agents/AGENTS.md)、[`.agents/rules/herdr-role-collaboration.md`](../.agents/rules/herdr-role-collaboration.md)（Herdr 委派，Cursor／Agy／Claude 必讀）、[`.cursor/rules/`](../.cursor/rules/)。

## 產品現況（對照程式）

| 區塊 | 現況 |
|------|------|
| 路由 | 桌機左側欄：`/dashboard` `/personal` `/share`（帳本｜投資）`/schedule` `/retirement`＋獨立 `/settings` 頁；手機底欄四項：總覽｜個人｜共享｜更多（`/more?tab=account|schedule|retirement|settings|rates`） |
| 個人總帳 | 流水、水箱、科目、排程、貸款、個人持倉、退休規劃 |
| 共享 | 帳本（分攤不進總帳）＋共享投資簿（不扣水箱）＋收據 R2 |
| 銀行／卡 | 銀行＋帳號／信用卡；出帳日；**銀行繳費**（`pay-bank-bill`，因單一銀行可有多張信用卡，統一在銀行下繳帳單）；單卡 `payCreditCardBill` 僅留 store 相容／測試用，不另掛 SPA UI |
| 讀／寫 | 列表／統計走專用 GET＋TanStack Query；Zustand＝寫緩衝／LWW overlay；sync＝push＋heal／invalidate |
| 已移除 | 對帳單 PDF 解析、OCR、Workers AI 抽列、格式學習、水箱「對帳」上傳。抽列不要加回；另一次串流練習見 [ai-stream-practice.md](./ai-stream-practice.md) |

後端入口：`apps/web/functions/api/`（auth、sync、rates、fund-nav、ledgers、portfolio-books、receipts、ws、mcp、chat、internal/cron）。無 `parse-bank-statement` 與 `/api/native`（Expo 原生客戶端 `apps/mobile/` 已於 2026-12-16 移除，手機端統一走 Web PWA / `MobileLayout`）。Pages 應用在 `apps/web/`；presence worker 在 `apps/presence/`；mail worker 在 `apps/mail/`；cron worker 在 `apps/cron/`。

## 新功能（Spec Kit）

結構債路線見 [codebase-health.md](./codebase-health.md)（一次只開一刀 Spec Kit；不要為整份審查開 mega-spec）。

新功能**只**走 Spec Kit，產出在 `specs/<feature>/`（執行期）→ converge 後壓平為 `specs/<nnn>-<name>.md`，決策進 `docs/adr/`。

Cursor skills：`/speckit-specify` → **clarify** → plan → tasks → **analyze** → implement，然後 `review-code`，通過才 **converge**。Clarify 若仍有待確認項、analyze 若有 CRITICAL／HIGH／MEDIUM 發現，停下來等使用者確認；否則立刻跑下一步。implement 之後若 Herdr 裡有對得上 Scope 的 role agent，就派給它們（先 checker 再 reviewer；有 Blocking 才 implementer）；沒有就自己套用 role 檔，不要自動開 pane。細節：[`.cursor/rules/speckit-pipeline.mdc`](../.cursor/rules/speckit-pipeline.mdc)。

**禁止**再於 `docs/plans/` 新增計劃檔。

`specs/039`–`044` 等對帳單／解析規格是**當時的設計紀錄**。功能已從產品移除，實作以程式與本目錄作用中文件為準，不要依那些 spec 加回解析。

## 變更紀錄

版本進度見 [CHANGELOG.md](../CHANGELOG.md)；架構決策見 [adr/](./adr/)。
