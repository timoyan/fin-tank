# 任務清單（僅未完成）

產品完成／不做 → [roadmap.md](./roadmap.md)。結構健康 → [codebase-health.md](./codebase-health.md)。變更紀錄 → [CHANGELOG.md](../CHANGELOG.md)。已落地規格 → [../specs/README.md](../specs/README.md)。

> 本清單**只保留尚未實作的項目**；已完成的功能與工程項目皆已歸檔於 `specs/` 與 `docs/adr/`。

---

## 產品候選功能（未排程）

實作任何一項前，皆須走 Spec Kit 流程（下一個編號：`169`）：

- [ ] **科目月預算與超支預警（Category Budgets）**：在科目或群組設定每月預算上限，於月報與總覽顯示消耗進度條與超支提醒。

## 低優先／延後

- [ ] 收據 OCR／自動填草稿（目前以站內「聊聊」多模態圖片分析＋草稿確認入帳涵蓋主要場景，獨立 OCR 延後）
- [ ] 日常總帳 `Transaction` 附收據（目前僅共享帳本支援 R2 收據圖）

## 已定案不做／已移除（勿重開）

- Expo / React Native 原生客戶端（`apps/mobile` 與 `/api/native/*`，已於 2026-12-16 移除；手機端統一走 Web PWA）
- 雲端 Whisper／音檔上傳／貼上記帳草稿／頁內 Web Speech
- 銀行對帳單 PDF 解析／OCR／格式學習／對帳上傳（銀行繳費與出帳日仍在）
- 共享帳本 L3 分帳結算自動進個人總帳（改以關閉／重開帳本取代）
