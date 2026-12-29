# ADR 157: 「聊聊」圖片分析（Chat Image Analysis）

- **Status**: Accepted
- **Date**: 2026-12-26
- **Spec**: [specs/157-chat-image-analysis.md](../../specs/157-chat-image-analysis.md)

## Context

「聊聊」（`AiStreamPractice` + `POST /api/chat`）已使用 Cloudflare Workers AI 的 `@cf/google/gemma-4-26b-a4b-it` 模型提供口語查帳與草稿確認記帳。使用者日常記帳高度依賴紙本收據、發票與帳單截圖，需要能在「聊聊」直接附圖解讀或預填記帳草稿，同時不破壞既有「AI 不得直接寫入財務帳本」的安全邊界，且不增加永久儲存與資料庫複雜度。

## Decisions

1. **直接沿用 `POST /api/chat` 與 OpenAI 相容多模態 `content` 陣列**
   - 有附圖時將使用者訊息組裝為 `[{ type: "text", text }, { type: "image_url", image_url: { url: dataUrl } }]`；無附圖時維持純字串 `content`，確保既有純文字路徑與測試完全相容。
   - 不另建獨立端點，避免重複認證、SSE 串流、工具呼叫與草稿編排邏輯。

2. **前後端雙重驗證與前端壓縮（無 R2／無 D1 異動）**
   - 前端於 `apps/web/src/shared/lib/compressChatImage.ts` 進行 EXIF 方向校正與縮放壓縮（最長邊 ≤ 1280px、目標 ≤ 512 KB、硬上限 1.5 MB），優先編碼 `image/webp` 再退回 `image/jpeg`。
   - 後端於 `#fn/chatImage`（`apps/web/functions/lib/chatImage.ts`）於 `authenticate()` 之後、AI 呼叫之前，先切出 data URI header 與驗證 base64 長度上限（避免超大 payload 消耗正則與記憶體），再驗證 MIME 白名單（`image/jpeg`、`image/png`、`image/webp`）與精確 decoded byte 上限（1.5 MB）。

3. **圖片僅供當次揮發分析，不寫入 `sessionStorage` 或伺服器儲存**
   - 對話 `Turn` 拆分 `imagePreviewUrl`（僅記憶體內顯示縮圖）與 `hasImage?: boolean`（寫入 `sessionStorage`）。`serializeTurns`、`parseTurns` 與 `priorPayload` 一律剝離 `imagePreviewUrl`，重整後顯示輕量「已附圖片」標記；純附圖回合在後續追問的 `priorPayload` 中以 `"[使用者附上一張圖片]"` 維持合法交替歷史。

4. **意圖分流防誤記帳與單次推理 Fast Path**
   - `queryOnly = text ? chatLooksLikeQuery(text) : parsedImage.image !== null`、`writeLike = text ? chatLooksLikeWrite(text) : false`。純附圖或查詢型提問強制阻擋模型自發呼叫 `propose_finance_event`，且在無工具呼叫時直接以單次 SSE 回傳第一輪回覆（省去第二次多模態模型呼叫）；僅在明確記帳意圖時走既有 `propose_finance_event` → `ChatDraftCard` 人工確認流程。

5. **抽出受控 `ChatComposer` 維持元件單一職責**
   - 將檔案選取、剪貼簿貼上、拖曳附圖（串流中仍 `preventDefault` 防分頁導離）、單一聚合 `attachment` 狀態機、縮圖預覽與移除抽至 `apps/web/src/widgets/settings-drawer/ui/ChatComposer.tsx`，確保 `AiStreamPractice`（8 個 `useState`）與 `ChatComposer`（1 個 `useState`）皆遠低於單一元件 10 個 `useState` 上限。

## Consequences

- **優點**：零 D1 migration、零 R2 儲存成本、手機原圖自動壓縮且不爆 `sessionStorage`、純看圖問答僅耗 1 次模型推理、完整沿用人工確認草稿安全邊界。
- **取捨**：v1 單回合限 1 張圖片且不支援 PDF；重新整理分頁後無法再檢視原圖縮圖（僅保留文字與「已附圖片」標記）；後續追問依賴上一回合的文字分析摘要。
