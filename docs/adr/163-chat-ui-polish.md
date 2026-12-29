# ADR 163: 聊聊介面打磨與元件模組化（Chat UI Polish）

- **Status**: Accepted
- **Date**: 2026-12-28
- **Living Spec**: [specs/163-chat-ui-polish.md](../../specs/163-chat-ui-polish.md)

## Context

「聊聊」財務助理原由單一 760 行的 `AiStreamPractice.tsx` 承載對話狀態機、SSE 串流、`sessionStorage` 同步、帳號切換隔離、記帳草稿結算與全部訊息渲染。在評估是否導入第三方開源 Chat UI（如 `@assistant-ui/react`、`@chatscope/chat-ui-kit-react`、`@ant-design/x`）後，考量本專案不採用 Tailwind CSS（Constitution VI）、自訂 `/api/chat` SSE 與 `ChatDraftCard`／`verifiedTxIds` 業務邏輯比重高，且「聊聊」定位為輕量財務小幫手而非多執行緒／分叉工作台，決定保留並演進自研輕量骨架。

## Decisions

1. **維持零新增重型 Chat UI 依賴，改以模組化重構既有元件**
   - 將對話狀態機、SSE 串流、帳號切換隔離、`sessionStorage` 同步、草稿結算與 `regenerateLast` 抽出至 `apps/web/src/widgets/settings-drawer/model/useFinanceChat.ts`。
   - 將單則訊息渲染（使用者／助理氣泡、Markdown 表格捲動容器、白名單 `?tx=` 連結、`思考中…` 指示、`已中斷` 標記、複製／重新生成操作列與草稿卡插槽）抽出至 `memo` 化的 `apps/web/src/widgets/settings-drawer/ui/ChatMessageItem.tsx`。
   - `useFinanceChat` 透過 `turnsRef`／`draftRef`／`busyRef` 維持 `send` 與 `regenerateLast` 的參考穩定，避免串流期間每收到一個 chunk 就破壞已完成訊息列的 `memo`。

2. **零依賴防競態捲動黏底與浮動「回到底部」控制**
   - 沿用純函式 `stickToBottom()`（48px 門檻）搭配 `ResizeObserver` 與 `showScrollToBottom` 狀態，向上捲動時暫停自動貼底並顯示浮動「回到底部」按鈕。
   - 串流中（`busy`）或啟用 `prefers-reduced-motion: reduce` 時採即時捲動（`scrollTop = scrollHeight`）；閒置時採平滑捲動並以 `programmaticScrollRef` 保護中途 `onScroll` 事件不閃爍回推按鈕，遇使用者 `wheel`／`touchstart`／`pointerdown` 即時取消保護。
   - 使用者送出新提問或點擊「重新生成」時強制重新啟用自動貼底，確保捲動回最新提問與 `思考中…` 指示。

3. **安全的「重新生成」邊界（`findRegeneratableTarget`）**
   - 於 `chatHelpers.ts` 新增純函式 `findRegeneratableTarget(turns)`，僅當最後一則為 `assistant`、緊鄰前一則為 `user` 且具備非空文字或仍在記憶體內的 `imagePreviewUrl` 時才允許重新生成；重新整理後已清除預覽圖的純圖訊息自動隱藏「重新生成」，避免送出空內容。
   - 重新生成時以 `baseTurns = turns.slice(0, -2)` 作為 `priorPayload`，取代舊助理回覆而不重複使用者氣泡。

4. **暖紙 Markdown 表格與無障礙視覺打磨**
   - 於 `ReactMarkdown` 的 `components.table` 外包 `.ft-chat-md-table`（`overflow-x: auto`）避免寬財務表格撐爆面板，於 `apps/web/src/index.css` 補齊表頭底色、內距、`tabular-nums` 等寬數字、行內 `code`／`pre`／`blockquote` 與 `.ft-chat-thinking` 動畫（含 `prefers-reduced-motion: reduce` 降級），全程僅使用 `--ft-*` token。

## Consequences

- **優點**：零新增第三方框架與升級風險、100% 貼合 Daily Desk 暖紙設計系統與既有 81 項自動化測試、元件職責清楚且串流效能無多餘重繪。
- **取捨**：不提供多對話清單（Thread List）或歷史任意節點分叉（Branching）；若未來產品轉向重度多工 AI 工作台，再評估導入 headless runtime（如 `@assistant-ui/react`）。
