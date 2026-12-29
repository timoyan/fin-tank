# Living Spec 163: 聊聊介面打磨與元件模組化（Chat UI Polish）

- **ADR**: [docs/adr/163-chat-ui-polish.md](../docs/adr/163-chat-ui-polish.md)
- **Status**: Converged (2026-12-28)

## 1. Overview & Requirements

強化現有「聊聊」財務助理的使用手感、可讀性與前端模組化結構，零後端 `/api/chat`、D1 schema 或 `sessionStorage` 格式異動，亦不引入外部重型 Chat UI 框架：

- **FR-001（捲動黏底與回到底部）**：偵測對話區是否貼近底部（48px）；使用者主動往上捲動時暫停自動貼底並在輸入列上方浮現「回到底部」按鈕，點擊後回到最新底部並恢復自動貼底（串流中或減少動態模式採即時捲動；閒置平滑捲動具備中途防閃爍保護與使用者介入取消；送出或重新生成時自動重新貼底）。
- **FR-002（思考中指示與狀態去重）**：等待第一個串流字元期間，於助理訊息位置顯示「思考中」與三點脈動指示（不重複加 `…`，支援 `prefers-reduced-motion: reduce`），收到首個字元或串流結束後移除；底部狀態列常態狀態（`待命`／`串流中`／`完成`）改以 `ft-sr-only` 維持 `aria-live="polite"` 播報，僅異常／錯誤狀態（`已停止`、`串流中斷`、`空串流`、API 錯誤）視覺顯示。
- **FR-003（訊息複製）**：每則非空且非串流中的助理回覆提供「複製」按鈕，寫入純文字至剪貼簿並顯示 2 秒「已複製」回饋（卸載時清理計時器；剪貼簿失敗時靜默降級）。
- **FR-004（重新生成）**：非串流中時，最後一則助理回覆若前一則使用者提問具備文字或仍在記憶體內的圖片預覽，提供「重新生成」按鈕，以相同提問與其先前的對話脈絡重新請求並取代舊回覆；重新整理後遺失預覽圖的純圖訊息隱藏該按鈕。
- **FR-005（中斷標記）**：中途停止或斷線但已有部分文字的助理回覆顯示「已中斷」標記，並維持既有不送入後續 `prior` 上下文的規則。
- **FR-006（財務 Markdown 排版）**：表格包覆於 `.ft-chat-md-table` 橫向捲動容器，具備表頭底色、欄位內距與 `tabular-nums` 等寬數字；行內程式碼、程式碼區塊與引言皆有暖紙邊框與間距。
- **FR-007（完全向後相容）**：保留快捷提問晶片、新對話重置、圖片壓縮上傳、`ChatDraftCard` 編輯／確認／取消、白名單 `/personal?tx=` 連結、帳號切換隔離、面板縮放／最大化、`aria-live` 狀態播報與所有既有匯出符號。
- **FR-008（設計系統與行動端觸控）**：嚴格使用 `--ft-*` 語意變數（零裸色值、零 Tailwind），手機端（`dock="phone"`）標題列與訊息操作按鈕皆維持 `>= 44px`（`var(--ft-touch-min)`）觸控高度。
- **FR-009（模組化）**：將狀態機抽至 `model/useFinanceChat.ts`、單則訊息抽至 `memo(ChatMessageItem)`，維持低 `useState` 數量與串流穩定參考。

## 2. Data Model

無 D1 與 `sessionStorage`（`ft-chat-thread:${userId}`）格式異動。新增記憶體內衍生型別：

- **`RegenerateTarget`**（`apps/web/src/widgets/settings-drawer/ui/chatHelpers.ts`）：
  - `baseTurns: Turn[]`（`turns.slice(0, -2)`）
  - `userTurn: Turn`（`turns[turns.length - 2]`）
  - 條件：`turns.length >= 2`、最後一則為 `assistant`、前一則為 `user` 且 `userTurn.text.trim().length > 0 || Boolean(userTurn.imagePreviewUrl)`。

## 3. API & UI Contracts

- 後端 `POST /api/chat` 與 SSE 協定維持不變。
- 前端元件公開契約：
  - `apps/web/src/widgets/settings-drawer/ui/AiStreamPractice.tsx` 維持原有 Props（`dock?: "desk" | "phone"`, `openRequestNonce?: number`）並完整 re-export `chatHelpers.ts`（含 `findRegeneratableTarget`、`RegenerateTarget`）。
  - `apps/web/src/widgets/settings-drawer/model/useFinanceChat.ts` 提供 `useFinanceChat({ userId, triggerSync })`。
  - `apps/web/src/widgets/settings-drawer/ui/ChatMessageItem.tsx` 提供 `memo` 化訊息項目與 `.ft-chat-md-table` 表格包裝。

## 4. Architecture & Verification

- **設計決策**：見 [ADR 163](../docs/adr/163-chat-ui-polish.md)。
- **自動化測試**：`AiStreamPractice.test.ts`（36）、`AiStreamPractice.ui.test.tsx`（24）、`ChatComposer.test.tsx`（8）、`ChatDraftCard.test.tsx`（13）共 81 項測試全數通過；`biome check --error-on-warnings .`、`check:colors --strict`、`fallow:boundaries`、`typecheck` 與 `apps/web` build 全數通過。
