# Living Spec: 「聊聊」圖片分析 (`157-chat-image-analysis`)

- **Status**: Converged & Implemented
- **Date**: 2026-12-26
- **ADR**: [docs/adr/157-chat-image-analysis.md](../docs/adr/157-chat-image-analysis.md)

## 1. Overview & Requirements

登入使用者可在桌機與手機「聊聊」面板附加 1 張財務圖片（收據、發票、帳單或截圖），由 `@cf/google/gemma-4-26b-a4b-it` 進行多模態分析：

- **US1（看圖提問與解讀）**：支援檔案選取／手機相機、剪貼簿貼上（Paste）與拖曳（Drag & Drop）；支援「僅附圖」或「附圖加文字」；附圖後提供縮圖預覽、移除與替換；後續追問沿用文字脈絡不重傳圖片。
- **US2（看圖產生記帳草稿）**：附圖搭配記帳意圖時沿用 `propose_finance_event` 產生待確認 `ChatDraftCard`（未點確認絕不寫入帳本）；純附圖或查詢型提問阻擋自發提案入帳。
- **US3（手機友善與前處理）**：前端自動校正 EXIF 方向並壓縮大圖（最長邊 ≤ 1280px、目標 ≤ 512 KB、硬上限 1.5 MB）；非圖片／損壞／超限檔案於前後端皆以繁體中文明確拒絕；手機版觸控按鈕符合 `--ft-touch-min`（44px）且無水平溢位。
- **隱私與暫存（FR-010／FR-011）**：圖片不寫入 D1、R2 或 `sessionStorage`；重整後僅保留文字與「已附圖片」輕量標記；切換帳號與「新對話」立即清除預覽與對話。

## 2. Data Model

無 D1 schema 異動。

- **`PendingChatImage`**（`ChatComposer`）：`{ dataUrl, mimeType, bytes, width, height, name }`，以單一狀態機 `idle | compressing | ready | error` 管理（含 unmount 與 `resetNonce` 競態防護）。
- **`Turn` 擴充**（`apps/web/src/widgets/settings-drawer/ui/chatHelpers.ts`）：
  - `hasImage?: boolean`：寫入 `sessionStorage`，重整後顯示「已附圖片」。
  - `imagePreviewUrl?: string`：僅存活於記憶體，由 `serializeTurns`、`parseTurns` 與 `priorPayload` 剝離。
  - `priorPayload` 保留使用者圖片回合的 `hasImage: true`（不帶圖片本體），並對純附圖回合（`hasImage: true` 且空文字）合成 `"[使用者附上一張圖片]"`。
- **`ValidatedChatImage`**（`apps/web/functions/lib/chatImage.ts`）：`{ dataUrl, mimeType, bytes }`，白名單 `image/jpeg | image/png | image/webp`，`1 <= bytes <= 1_572_864`（1.5 MB）。

## 3. API Contract (`POST /api/chat`)

- **Auth**：既有 `authenticate(request, env)`（未登入或過期回 `401`，先於 JSON／圖片驗證）。
- **Request JSON**：`{ text?: string, image?: { dataUrl: string } | null, prior?: Turn[] }`。
  - `text` 與 `image` 皆空 → `400 { "error": "請輸入內容或附上圖片" }`。
  - 圖片格式／MIME／base64／大小（> 1.5 MB）不合規 → `400` 繁體中文錯誤，不呼叫 AI。
- **Model Payload**：有圖時以 `[{ type: "text", text: text || defaultImagePromptForLocale(locale) }, { type: "image_url", image_url: { url } }]` 傳給 `@cf/google/gemma-4-26b-a4b-it`；無圖時維持字串 `content`。多輪推論時，僅於本輪已有助手非空文字回覆（Round 2）或已產生草稿／非空助手文字（最終串流）時剝離重複傳送的 Base64 `image_url`，避免空內容工具呼叫遺失圖片資訊同時降低 Neurons 消耗。
- **Intent, Follow-up & Fast Path**：`queryOnly = text ? chatLooksLikeQuery(text) : parsedImage.image !== null`、`writeLike = text ? chatLooksLikeWrite(text) || followupImageWrite : false`。無工具呼叫且非寫入意圖時直接以單次 SSE 回傳第一輪回覆；當上一回合為無工具 `context`（含空 `[]`）的圖片分析時，`chatPrior` 依語系保留助理回覆為 `圖片摘要：` / `Image summary:` / `画像要約：` / `이미지 요약:`（最多 1200 字元），使用者於下一回合以 4 語系確認詞回覆即觸發 `propose_finance_event` 產出 `ChatDraftCard`。

## 4. Architecture & Key Files

- **Backend**：`apps/web/functions/lib/chatImage.ts`（`#fn/chatImage`）、`apps/web/functions/api/chat.ts`、`apps/web/functions/lib/chatReads/tools.ts`。
- **Frontend**：`apps/web/src/shared/lib/compressChatImage.ts`、`apps/web/src/widgets/settings-drawer/ui/ChatComposer.tsx`、`apps/web/src/widgets/settings-drawer/ui/chatHelpers.ts`、`apps/web/src/widgets/settings-drawer/ui/AiStreamPractice.tsx`。
- **Tests**：`chatImage.test.ts`、`chat.test.ts`、`chatReads.test.ts`、`compressChatImage.test.ts`、`ChatComposer.test.tsx`、`AiStreamPractice.test.ts`、`AiStreamPractice.ui.test.tsx`（7 檔、161 項測試全過）。
