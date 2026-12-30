# ADR 172 — 聊聊模型 Profile 抽象與 5xx 模態備援

- **狀態**：Accepted（2026-12-31）
- **對應 Living Spec**：[`specs/172-chat-model-profile-fallback.md`](../../specs/172-chat-model-profile-fallback.md)

## 背景

`apps/web/functions/api/chat.ts` 原本直接寫死單一模型常數 `@cf/google/gemma-4-26b-a4b-it` 與該模型專屬的 `chat_template_kwargs: { enable_thinking: false }`。任何 Workers AI 上游 5xx 或 timeout 都會直接回傳 HTTP 500 給使用者，且未來切換或備援至其他模型時容易把 Gemma 專屬參數誤傳給不支援的供應商模型。

## 決策

1. **獨立 `#fn/chatModel` 純函式與路由模組**
   - 將模型常數、能力宣告（`supportsVision`、`supportsTools`、`extraParams`）、環境變數解析、payload 組裝與備援執行集中於 `apps/web/functions/lib/chatModel.ts`，使 `chat.ts` 不再持有模型特定細節。
2. **以該次呼叫的 `messages` 判斷備援模態，而非以整回合是否上傳圖片判斷**
   - `messagesContainImage` 檢查當次呼叫實際送出的 `messages` 是否仍含 `image_url`。因此當附圖請求在 Round 1 已完成讀圖並在後續輪次透過 `stripImageDataUrlsForFollowup` 剝離 Base64 時，後續輪次若發生主力失敗，可直接降級至較輕快的純文字備援模型（`@cf/zai-org/glm-4.7-flash`），僅在仍需看圖的輪次才使用視覺備援模型（`@cf/meta/llama-4-scout-17b-16e-instruct`）。
3. **無狀態單次備援（Per-Call Stateless Fallback）與同 ID 短路**
   - 每個推論呼叫最多降級 1 次、不跨請求記憶狀態，保持 Cloudflare Pages Functions 無狀態特性並在主模型恢復後立即自動回切。
   - 若環境變數將備援設成與主力相同 ID，直接短路拋錯避免重複失敗加倍延遲。
4. **Payload 防護邊界**
   - `buildChatModelPayload` 先展開 `profile.extraParams` 再設定 `messages`／`max_completion_tokens`，並以 `profile.supportsTools` 同時保護 `tools` 與 `tool_choice`，避免無工具能力模型收到 `tool_choice: "none"` 而報錯。

## 後果

- **正面**：單一模型上游故障時自動降級恢復；模型切換與緊急止血可透過 Pages 環境變數（`CHAT_MODEL_PRIMARY`、`CHAT_MODEL_FALLBACK_TEXT`、`CHAT_MODEL_FALLBACK_VISION`）完成而無需改碼；前端零異動、零 bundle 增加。
- **權衡**：若主模型與備援模型同時發生區域性中斷，單次請求延遲為兩次失敗加總，但仍維持既有 HTTP 500 `chat_model_error` 行為。
