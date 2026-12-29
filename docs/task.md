# 任務清單（僅未完成）

產品完成／不做 → [roadmap.md](./roadmap.md)。結構健康 → [codebase-health.md](./codebase-health.md)。變更紀錄 → [CHANGELOG.md](../CHANGELOG.md)。已落地規格 → [../specs/README.md](../specs/README.md)。

> 本清單**只保留尚未實作的項目**；已完成的功能與工程項目皆已歸檔於 `specs/` 與 `docs/adr/`。

---

## 產品候選功能（未排程）

實作任何一項前，皆須走 Spec Kit 流程（下一個編號：`168`）：

- [ ] **科目月預算與超支預警（Category Budgets）**：在科目或群組設定每月預算上限，於月報與總覽顯示消耗進度條與超支提醒。
- [ ] **多國語言支援（i18n：首波 `en`＋`zh-TW`，預留擴充其他語系）**：採 `i18next` + `react-i18next` 落於 `apps/web/src/shared/i18n/`，語言包採**雙層分離按需加載**（語系 `locales/<lang>/<ns>.json` 分離＋路由／功能 namespace 搭配 Vite 動態 `import()` 切成獨立 hashed chunk，首屏只載 `common` 與當前路由 namespace，不膨脹主 bundle）；偵測順序 `localStorage("ft-locale")` → `navigator.language` → `en`、登入頁與 `/settings` 語系切換、CI 檢查語系 key 100% 對齊、預設水箱類型僅於顯示層對應不改 D1 既有資料；拆 5 刀獨立 Spec Kit 推進：
  - [x] **Phase 1（Foundation + Auth + Shell）**：i18n 基礎建設、日期／數字格式 helper、CI key 對齊檢查、語系切換器、`LoginPage`、桌機側欄／手機底欄與 `/settings` 外框（Spec `164`）。
  - [x] **Phase 2（Dashboard & Personal Ledger）**：`/dashboard`、`/personal`、交易流水、新增／修正表單、水箱、科目與月報（Spec `165`）。
  - [x] **Phase 3（Portfolio, Loans, Schedules, Retirement）**：個人持倉、貸款、排程、退休試算、命令面板與 CSV 匯出（Spec `166`）。
  - [x] **Phase 4（Shared Ledgers & Portfolio Books）**：`/share` 共享帳本、收據、邀請與共享投資簿（Spec `167`）。
  - [ ] **Phase 5（AI Chat, OAuth/MCP & Backend）**：聊聊 AI UI + System Prompt 跟隨 `Accept-Language`、OAuth 授權同意頁、交易信雙語範本與 API 錯誤碼映射。

## 低優先／延後

- [ ] 收據 OCR／自動填草稿（目前以站內「聊聊」多模態圖片分析＋草稿確認入帳涵蓋主要場景，獨立 OCR 延後）
- [ ] 日常總帳 `Transaction` 附收據（目前僅共享帳本支援 R2 收據圖）

## 已定案不做／已移除（勿重開）

- Expo / React Native 原生客戶端（`apps/mobile` 與 `/api/native/*`，已於 2026-12-16 移除；手機端統一走 Web PWA）
- 雲端 Whisper／音檔上傳／貼上記帳草稿／頁內 Web Speech
- 銀行對帳單 PDF 解析／OCR／格式學習／對帳上傳（銀行繳費與出帳日仍在）
- 共享帳本 L3 分帳結算自動進個人總帳（改以關閉／重開帳本取代）
