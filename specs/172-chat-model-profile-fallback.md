# 172 — 聊聊模型 Profile 抽象與 5xx 自動備援（Chat Model Profile & 5xx Fallback）

**狀態**：已收斂（Converged on `172-chat-model-profile-fallback`，2026-12-31）
**ADR**：[`docs/adr/172-chat-model-profile-fallback.md`](../docs/adr/172-chat-model-profile-fallback.md)

## 摘要

將站內「聊聊」（`POST /api/chat`）的 Workers AI 模型宣告、能力標記、專屬推論參數組裝與自動備援路由集中至 `apps/web/functions/lib/chatModel.ts`（`#fn/chatModel`），取代原本寫死於 `apps/web/functions/api/chat.ts` 的常數與 inline `chat_template_kwargs`。當主力模型因上游 5xx 或 timeout 拋錯時，依該次 `messages` 是否仍含 `image_url` 自動降級至對應模態備援模型，且完全不改動前端 UI 與 SSE 契約。

> 備註：附圖多輪推論剝離重複 Base64 `image_url`（P0 #2）已於 PR #19（`7ad51901`）落地並由 `chatImage.ts`／`chat.ts` 測試覆蓋，本規格僅處理 P0 #3 模型 Profile 抽象與 5xx 備援。

## 行為與實作重點

1. **模型 Profile 與預設表（`apps/web/functions/lib/chatModel.ts`）**
   - `ChatModelProfile`：`id`、`supportsVision`、`supportsTools`、`extraParams?`。
   - 內建三組預設：
     - 主力：`@cf/google/gemma-4-26b-a4b-it`（`supportsVision: true`、`supportsTools: true`、`extraParams: { chat_template_kwargs: { enable_thinking: false } }`）。
     - 純文字備援：`@cf/zai-org/glm-4.7-flash`（`supportsVision: false`、`supportsTools: true`）。
     - 含圖備援：`@cf/meta/llama-4-scout-17b-16e-instruct`（`supportsVision: true`、`supportsTools: true`）。
   - 未知自訂模型 ID 透過 `Object.hasOwn` 查詢失敗後回傳安全預設（`supportsTools: true`、不繼承任何 `extraParams`）。
2. **選用環境變數覆寫**
   - 支援 `CHAT_MODEL_PRIMARY`、`CHAT_MODEL_FALLBACK_TEXT`、`CHAT_MODEL_FALLBACK_VISION`（自動 `trim()`，未設定或全空白回退內建預設）。
   - 已於 `apps/web/wrangler.toml` `[ai]` 註解與 `docs/ai-chat-walkthrough.md` 記錄。
3. **Payload 隔離組裝（`buildChatModelPayload`）**
   - 先展開 `profile.extraParams` 再寫入 `messages` 與 `max_completion_tokens`（預設 `8192`），防止任何 profile 參數覆寫核心欄位。
   - 僅在 `profile.supportsTools` 為 `true` 時附加 `tools` 與 `tool_choice`；主模型的 `chat_template_kwargs` 絕不外洩給未宣告該參數的備援模型。
4. **模態感知自動備援（`runChatModelWithFallback` + `chat.ts`）**
   - `POST /api/chat` 的三個 Workers AI 呼叫點（Round 1、Round 2、最終串流）全數改走 `runChatModelWithFallback`。
   - 主力拋錯時以 `messagesContainImage(input.messages)` 判斷該次呼叫是否仍含 `image_url`（若前輪已由 `stripImageDataUrlsForFollowup` 剝離成文字佔位，則自動改走文字備援）。
   - 若解析後的備援模型 ID 與主力相同，直接拋出原錯誤不重複呼叫。
   - 主力與備援皆失敗時，維持既有 HTTP 500 `chat_model_error` JSON 錯誤契約。

## 驗證與測試

- 純函式單元測試：`apps/web/functions/lib/chatModel.test.ts`（17 則：預設／覆寫／空白／未知 ID／`messagesContainImage`／`extraParams` 隔離與防覆寫／`supportsTools: false` 省略 `tools` 與 `tool_choice`／模態備援／同 ID 短路／雙重失敗）。
- 路由整合測試：`apps/web/functions/api/chat.test.ts`（39 則，新增純文字備援、含圖備援、剝圖後最終串流文字備援、雙重失敗 500、環境變數覆寫）。
