# 網頁裡練一次 AI 串流

對著每一段程式讀：[`ai-chat-walkthrough.md`](./ai-chat-walkthrough.md)。

一次練習，用來搞懂瀏覽器怎麼接 Workers AI 的串流。練完能逐字出現、能按停止，就改用現成的聊天 hook。不要自己養一套解析器。

這不是把已移除的對帳單「Workers AI 抽列」加回來。模型沒有 D1。它指名四個既有查詢之一，伺服器用登入者的 id 執行。

## 為什麼只做這麼小

AI 會寫 `getReader()` 和 SSE 解析，也會在這三種情況寫出看起來對的程式：串流被中間層緩衝、停止鈕沒有真的斷掉、一個 `data:` 被切成兩半。自己讀過一條串流，才知道該修哪一段。

先不要加 Agents SDK、AI Gateway、Durable Object、MCP 工具。那些會把這段交互藏起來。

## 已經有的東西

`apps/web/wrangler.toml` 裡已經有 Workers AI binding，名稱是 `AI`，目前沒有功能使用。帳號是 Workers Paid：每天前 10,000 Neurons 免費，超過以每 1,000 Neurons $0.011 計費。`@cf/meta/llama-3.2-1b-instruct` 已在 2026-11-20 下架。改用 `@cf/google/gemma-4-26b-a4b-it`（輸入 $0.10、輸出 $0.30／每百萬 token）。不傳長度時平台預設仍是 256。回答上限改為 `max_completion_tokens` 8192，並關掉 `enable_thinking`，否則思考過程會把額度用完、畫面上沒有字。

本地要用 repo 的 `yarn dev`（Vite 與 wrangler 一起）。只開 Vite 時沒有 `env.AI`。`yarn dev` 之前先讓 `yarn dev:presence` 起來，否則 presence binding 會讓 dev 中斷。

## 1. 後端

`apps/web/functions/api/chat.ts` 用 `requireUser`。未登入就回它的回應，避免這個網址變成公開燒額度的代理。

工具在 `apps/web/functions/lib/chatReads.ts`：`get_month_stats`、`get_year_cashflow`、`get_invest_year`、`list_spend_calendar`。每次請求把台北今天寫進系統提示和工具參數，否則模型會把「今年」填成它記得的年份。月份或年份省略時用台北當月或當年；格式不對就把錯誤文字送回模型，不查資料庫。

第一次呼叫不串流。沒有工具呼叫時，把那段文字包成一包 SSE，再加上 `[DONE]`。有工具呼叫時，用登入者的 id 跑查詢（一個月一次；多個月的細項就是多份摘要），把 JSON 送回模型，第二次才 `stream: true`，並設 `tool_choice: none`。只走一輪。瀏覽器仍只看到一條 `text/event-stream`。

## 2. 前端

登入後每個工作區右下角有「聊聊」。左上角可拖拉改變大小；標題列有一顆圖示可把面板放到畫面可用範圍最大，再按一次恢復預設大小。放到最大時寬高用 CSS 跟隨視窗。回覆在面板裡捲動；人往上捲時，新字不會把畫面拉回底。送出後輸入框清空。只對 `POST /api/chat` 做四件事：

1. `fetch` 帶 `AbortController`。停止鈕呼叫 `abort()`，而不是只不再更新畫面。
2. 用 `response.body.getReader()` 讀位元組，自己把 SSE 拼回一行行的 `data:`。
3. 非 200、空串流、讀到一半斷線，各自停在看得到的狀態。
4. 收到 `data: [DONE]` 才把這則標成完成。

先把第一個 `data:` 的 JSON 印出來。文字在 `response`，或在 `choices[0].delta.content`。確認它是新的一小段還是累積全文，再接到氣泡。不要假設每一包都是一個 token。

## 做完的判斷

- 登入後送出一句話，氣泡裡的字會跟著串流增加。
- 按停止後，網路請求結束，後面的字不再出現。
- 未登入呼叫 `POST /api/chat` 不會跑到模型。

這三項都成立就停。問別的月份或年份時，氣泡裡的數字來自那一輪工具結果。產品裡的助理現在叫「聊聊」：口語分析仍走這條串流；新增財務事件先出草稿，確認後才寫入。
