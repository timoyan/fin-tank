# 聊聊：這次改了什麼

登入後右下角的「聊聊」（原「問帳」）。瀏覽器把一句話送到 `POST /api/chat`，Pages Function 用登入者的 id 查 D1，再請 Workers AI 的 `@cf/google/gemma-4-26b-a4b-it` 依查詢結果回答。模型自己沒有資料庫，也不能自己決定要查誰。使用者可用日常口語提問。若這句是要新增財務事件，模型只能提出草稿；使用者在草稿卡改正並確認後，伺服器才寫入 D1。`POST /api/chat` 本身不寫財務表。

短版練習筆記在 [ai-stream-practice.md](./ai-stream-practice.md)。這份是對著程式讀的說明。查帳路徑仍以原本的串流實作為底；149 之後查詢工具含 `list_chat_catalog`，寫入走 `functions/lib/chatWrites/` 與 `/api/chat/drafts/:id` 的改正、確認、取消。

## 一次請求怎麼走

```
氣泡送出 { text, prior }
  → requireUser（沒登入就 401，模型不會被叫到）
  → 第一次 AI.run，不串流，附上 14 項唯讀工具（月份／年度收支、投資進出、支出日曆摘要、淨資產與水箱、單筆流水、共享帳本結算／明細、個人持倉與共享投資權益、年度配息、貸款、退休進度、跨月淨資產歷史快照，以及 `list_chat_catalog`）加上提案工具 `propose_finance_event`
       沒有工具呼叫且這句是查詢 → 把那段文字包成一包 SSE，加上 [DONE]
       有工具呼叫 → 把 arguments 收成合法 JSON
                 → 查詢走 runChatRead；記帳可呼叫 propose_finance_event，只建立 pending 草稿
                 → 若這句像記帳、第一輪還沒有草稿、也不是終局拒絕，最多再開一輪工具
                 → 串流前先送 context（有草稿時含 `draft`、有唯讀資料卡片時含 `widgets`，最多 2 張去重；不畫進文字氣泡）
                 → 最後一次 AI.run，stream: true，而且 tool_choice: "none"
  → 瀏覽器用 getReader() 把 SSE 拼成氣泡裡的字；context 記在該則助手回合
```

查詢仍以一輪工具為主。記帳句若第一輪沒有草稿，最多再開一輪工具；說明串流不能再叫工具。使用者 id 只來自 session，不來自模型填的參數。確認入帳不經過模型，要按草稿卡的「確認入帳」。`prior` 是這個分頁裡已寫完的問與答，最多 6 則、每則 800 字，放在系統提示和這一句之間；助手項可帶上一則工具結果原文 `context`，伺服器以 `priorFromRead` 收斂（沒有數字就留下按順序的 `name（start_date）`；有數字且有名稱與起始日就寫成「已選定：…。金額不可沿用。」，人名與金額去掉；其餘換成「已回答。金額不可沿用。」），畫面句子裡的金額不會進模型。缺了或壞了就當沒有。連續同一角色只留後面那則，開頭的助理與結尾的使用者會拿掉。按停止或沒有 `[DONE]` 的半截回答仍留在畫面上，不送進下一題。金額仍須這一回合呼叫工具。

## 三個後來才補上的坑

讀程式時會看到幾段「看起來多出來」的處理。它們對應這三個實際失敗：

| 你看到的 | 原因 | 程式在哪裡擋 |
|---|---|---|
| 問一個月有回答，問兩個月 HTTP 200 但空白，問三個月 502 | 模型對每個月各叫一次 `list_spend_calendar`。當初每次都把該月每一筆流水 JSON 塞回去。兩個月把上下文填滿（還預留了 8192 個回答 token），模型沒有字可吐。三個月超過上限，呼叫丟例外。我們若回 HTTP 502，Cloudflare 邊緣會換成它自己的 HTML 錯誤頁，氣泡讀不到 `{ error }` | `spendDigest` 只回科目合計加金額最大的 12 筆。模型失敗改回 **500**，body 仍是 JSON |
| `8007`：`function.arguments must be valid JSON` | 第一次呼叫成功。Gemma 回的 `arguments` 常常是物件，或不是 JSON 的字串。第二輪原樣送回去，API 要求它必須是 JSON **字串** | `chatToolArgs` 先轉成字串，再送第二輪 |
| 問「今年」卻回答 2024 | 模型沒有時鐘，會填它記得的年份 | `chatSystemPrompt` 和工具參數描述寫入台北今天 |

`max_completion_tokens: 8192` 不是「不限制」。平台不傳長度時預設 256。這個欄位是回答上限，而且會計入上下文（這個模型實際約 131072 token，文件寫 256000）。輸入太大時，預留的 8192 會把剩餘空間吃掉。

`chat_template_kwargs.enable_thinking: false`：這個模型會先想再答。思考 token 也算在 8192 裡。不關的話，畫面上會是空的，因為氣泡只讀 `content`，不讀思考過程。

## 檔案一覽

| 檔案 | 做什麼 |
|---|---|
| `apps/web/functions/api/chat.ts` | 唯一的 HTTP 入口。登入、模型路由與自動備援呼叫、SSE |
| `apps/web/functions/lib/chatModel.ts` | 模型 Profile 註冊表、環境變數覆寫（`CHAT_MODEL_PRIMARY`／`CHAT_MODEL_FALLBACK_TEXT`／`CHAT_MODEL_FALLBACK_VISION`）、payload 組裝與依模態自動 5xx 備援 |
| `apps/web/functions/lib/chatModel.test.ts` | 模型 Profile、環境變數覆寫、模態偵測、payload 隔離與備援純函式測試 |
| `apps/web/functions/lib/chatReads.ts` | 薄公開 barrel 與 `runChatRead`／`runChatReadWithWidget` 路由分派（實作拆至 `functions/lib/chatReads/{tools,history,personal,ledgers,widgets}.ts`） |
| `apps/web/functions/lib/chatReadDomains.ts` | 薄公開 barrel（5 項唯讀領域聚合實作拆至 `functions/lib/chatReads/domains/{shared,portfolio,loansAndNetWorth,retirement}.ts`） |
| `apps/web/functions/lib/chatReads.test.ts` | 上面那些純函式、參數驗證、現金 `id` 暴露與工具路由分支 |
| `apps/web/functions/lib/chatReadDomains.test.ts` | 5 項領域聚合器計算口徑、邊界截斷與台幣換算測試 |
| `apps/web/src/widgets/ai-chat/ui/AiChatDock.tsx` | 輕量浮動入口：未點擊前僅渲染「聊聊」按鈕，點擊或 `Ctrl+K` 首次展開時才 `React.lazy` 載入 `AiStreamPractice`（含局部 `ChatDockErrorBoundary` 失敗重試） |
| `apps/web/src/widgets/ai-chat/ui/AiStreamPractice.tsx` | 聊聊面板：送出、停止、SSE、Markdown／`?tx=` 驗證連結、快捷晶片、「新對話」、放到最大／恢復預設大小與草稿卡 |
| `apps/web/src/widgets/ai-chat/ui/ChatDraftCard.tsx` | 待確認草稿：改正欄位、確認入帳、取消 |
| `apps/web/src/widgets/ai-chat/ui/readWidgets/` | 聊聊唯讀資料卡片（月度收支、水箱與淨資產、個人投資持倉、退休試算進度 4 種封閉白名單卡與執行期 sanitizer） |
| `apps/web/functions/lib/chatWrites/` | 提案、草稿、確認寫入；確認前不改財務表 |
| `apps/web/functions/api/chat/drafts/` | `PATCH` 改正、`POST .../confirm`、`POST .../cancel` |
| `sql/migrate_chat_event_drafts_149.sql` | 既有 D1 新增 `chat_event_drafts` |
| `apps/web/src/widgets/ai-chat/ui/chatHelpers.ts` | 純函式：SSE 拼接、`Turn` 暫存、`verifiedTxIds` 白名單擷取與 `?tx=` 解析、快捷提問清單 |
| `apps/web/src/widgets/ai-chat/ui/ChatQuickPrompts.tsx` | 空白狀態 6 枚快捷提問晶片（沿用 `.ft-btn ft-btn--ghost` 與 `--ft-*` token） |
| `apps/web/src/widgets/ai-chat/ui/AiStreamPractice.test.ts` | SSE 拼接、貼底、拖拉尺寸、`verifiedTxIds` 與 URL 驗證純函式測試 |
| `apps/web/src/widgets/ai-chat/ui/AiStreamPractice.ui.test.tsx` | RTL 元件整合測試：快捷晶片、新對話重置、已驗證／未驗證 `?tx=` 連結、手機收合與帳號切換隔離 |
| `apps/web/src/widgets/ai-chat/index.ts` | 把輕量 `AiChatDock` 入口從獨立 widget 出口送出去（不連帶載入 `settings-drawer`） |
| `AuthenticatedShell.tsx` / `MobileLayout.tsx` | 桌機與手機各掛一次 |
| `scripts/pages-dev-proxy.mjs` | 本地 dev 暫時拿掉 `pages_build_output_dir` |
| `apps/web/package.json` | 三個 dev script 改走上面那個腳本 |
| `apps/web/wrangler.toml` | 註解改成說明為什麼要拿掉那一行。`[ai] binding = "AI"` 是原有的 |
| `README.md`、`docs/README.md`、`docs/ai-stream-practice.md`、`CHANGELOG.md` | 怎麼開本地、索引、變更紀錄 |

查詢仍重用既有的 `functions/lib/mcp/*`、`personalDomain.ts`、`sharedEquity.ts` 與 `chatReadDomains.ts`。149 另有 `sql/migrate_chat_event_drafts_149.sql`。MCP 那條路仍回完整流水；摘要與有界截斷只發生在聊聊。

---

## `apps/web/functions/api/chat.ts`

Pages 看到 `functions/api/chat.ts` 的 `onRequestPost`，就把它掛在 `POST /api/chat`。模型叫了幾次月份工具就查幾次。流水摘要已經很小，所以近三個月的細項也走同一條第二輪串流，`tool_choice` 是 `none`。失敗回 500。

```ts
import { isAuthUser, jsonError, requireUser } from "#fn/auth";
import {
  type ChatModelEnv,
  resolveChatModelRouting,
  runChatModelWithFallback,
} from "#fn/chatModel";
import {
  chatReadTools,
  chatSystemPrompt,
  chatToolArgs,
  chatUserText,
  runChatRead,
} from "#fn/chatReads";
```

`#fn` 是 `apps/web` 的 import map，指向 `functions/lib`。`requireUser` 讀 session cookie。`jsonError` 回 `{ error: 訊息 }` 和指定的 HTTP 狀態。後面五個函式都在 `chatReads.ts`。

```ts
interface Env extends ChatModelEnv {
  DB: D1Database;
  AI: Ai;
}

type ToolCall = {
  id?: string;
  type?: string;
  function?: { name?: string; arguments?: unknown };
};

const SSE = { "content-type": "text/event-stream" };
```

- `Env` 宣告這支函式用到的 binding（`DB` 是 D1、`AI` 是 Workers AI，Wrangler 的 `[ai] binding = "AI"` 就是這個名字），並繼承 `ChatModelEnv` 支援選填環境變數覆寫（`CHAT_MODEL_PRIMARY`、`CHAT_MODEL_FALLBACK_TEXT`、`CHAT_MODEL_FALLBACK_VISION`）。
- 預設模型與能力宣告集中於 `apps/web/functions/lib/chatModel.ts`：主模型 `@cf/google/gemma-4-26b-a4b-it`（支援圖片與工具，含 `chat_template_kwargs.enable_thinking: false`）、文字備援 `@cf/zai-org/glm-4.7-flash`、圖片備援 `@cf/meta/llama-4-scout-17b-16e-instruct`。主模型呼叫失敗時，會依該次 `messages` 是否仍含 `image_url` 自動切換對應備援，且不把主模型的專屬參數漏給備援。`llama-3.2-1b-instruct` 已在 2026-11-20 下架，不要換回去。
- `ToolCall.arguments` 的型別是 `unknown`，因為 Gemma 有時給字串、有時給物件。後面一定先經過 `chatToolArgs`。
- `SSE` 讓瀏覽器把 body 當事件流，而不是等整個 JSON。

```ts
export const onRequestPost: PagesFunction<Env> = async (context) => {
  const { env, request } = context;
  const userOrRes = await requireUser(request, env);
  if (!isAuthUser(userOrRes)) return userOrRes;

  let text = "";
  try {
    text = chatUserText(await request.json());
  } catch {
    return jsonError("請傳送 JSON", 400);
  }
  if (!text) return jsonError("請輸入內容", 400);
```

- `PagesFunction<Env>` 是 Pages Functions 的 POST 處理器簽名。
- `requireUser` 失敗時回傳的是 `Response`（401）。`isAuthUser` 用來區分「使用者物件」和「已經是回應」。沒過就原樣退回，後面的 `env.AI.run` 不會執行。這條網址因此不是公開的模型代理。
- `request.json()` 在 body 不是 JSON 時丟例外，變成 400「請傳送 JSON」。空白、全空白、`text` 不是字串，`chatUserText` 回 `""`，變成 400「請輸入內容」。這兩種以前會掉成未處理的 500。

```ts
  const messages: Record<string, unknown>[] = [
    { role: "system", content: chatSystemPrompt() },
    { role: "user", content: text },
  ];
  const modelRouting = resolveChatModelRouting(env);
  const tools = [...chatReadTools(), ...chatWriteTools()];
```

- `messages` 用寬鬆的物件陣列，是因為第二次呼叫要再塞 `assistant` 和 `tool`，角色欄位不完全一樣。
- `modelRouting` 透過 `resolveChatModelRouting(env)` 解析主模型與文字／圖片備援。預設 `max_completion_tokens: 8192` 與主模型專屬 `chat_template_kwargs: { enable_thinking: false }` 集中定義在 `apps/web/functions/lib/chatModel.ts`，不會洩漏到未宣告的備援模型。

```ts
  let first: { choices?: { message?: { content?: string | null; tool_calls?: ToolCall[] } }[] };
  try {
    first = await runChatModelWithFallback<typeof first>(env.AI, modelRouting, {
      messages,
      tools,
    });
  } catch (error) {
    const detail = error instanceof Error ? error.message : "模型呼叫失敗";
    return jsonError(detail, 500, "chat_model_error");
  }
  const message = first.choices?.[0]?.message;
  const calls = (message?.tool_calls ?? [])
    .filter((c) => c.type === "function" || c.function?.name)
    .map((c, i) => ({
      id: c.id || `call_${i}`,
      type: "function",
      function: {
        name: c.function?.name ?? "",
        arguments: chatToolArgs(
          c.function?.arguments,
          c.function?.name ?? "",
        ),
      },
    }));
```

- 第一次 **不** 傳 `stream: true`。要先看它有沒有要叫工具，才能決定要不要查資料庫。串流裡中途插查詢會把這條連線的形狀搞複雜。
- `as never` 是因為 Workers 的 `Ai.run` 型別沒把這個模型的 tools 參數寫完整。執行時就是把物件送進去。
- `catch` 回 **500** 不是 502。502 會被邊緣換成 HTML「Bad gateway」，氣泡的 `res.json()` 失敗，你只看得到 HTTP 502。500 的 body 仍是 `{ error: "..." }`，氣泡把那段文字顯示在狀態列。
- `choices?.[0]`：只取第一個候選。沒有就當成沒有工具呼叫。
- `filter`：留下 `type === "function"`，或至少有函式名的項目。其他類型丟掉。
- `map` 把每一筆收成 API 第二輪接受的形狀。`id` 空的就用 `call_0`、`call_1`，因為後面的 `tool` 訊息要用同一個 id 對回去。`arguments` 一定變成 JSON 字串。這就是 `8007` 的修正。三個月通常是三筆，每筆一個月份。

```ts
  if (calls.length === 0) {
    const chunk = { choices: [{ delta: { content: message?.content ?? "" } }] };
    return new Response(`data: ${JSON.stringify(chunk)}\n\ndata: [DONE]\n\n`, {
      headers: SSE,
    });
  }
```

沒有工具時，模型的整段回答已經在 `message.content`。瀏覽器只會解析 SSE，所以這裡假裝成串流：一包 `data:`，再一包 `data: [DONE]`。`delta.content` 跟真的串流用同一個欄位，氣泡不用分兩種成功格式。`content` 是 `null` 時送空字串，避免 JSON 裡出現 `null` 被前端當成「沒有這個欄位以外的另一種空」。

```ts
  const toolMessages = await Promise.all(
    calls.map(async (c) => ({
      role: "tool",
      tool_call_id: c.id,
      content: await runChatRead(env.DB, userOrRes.id, c.function.name, c.function.arguments),
    })),
  );
  // ...
  stream = await runChatModelWithFallback<ReadableStream>(
    env.AI,
    modelRouting,
    {
      messages: [
        ...messages,
        { role: "assistant", content: message?.content ?? "", tool_calls: calls },
        ...toolMessages,
      ],
      tools,
      toolChoice: "none",
      stream: true,
    },
  );
  return new Response(stream, { headers: SSE });
```

- `Promise.all`：三個月就是三次查詢一起跑。每一筆的 `content` 是字串（JSON 或錯誤說明），不是物件。
- `userOrRes.id` 是 session 裡的使用者。模型就算在參數裡寫別人的 id，`runChatRead` 也不看那個欄位。
- 第二輪的 `messages` 必須包含：系統、使用者、剛剛那個帶 `tool_calls` 的助理訊息、然後每個工具結果。少了助理那則，API 對不到 `tool_call_id`。
- `tool_choice: "none"`：不准再叫工具。否則它可能再要一次流水，而這支函式不會再查。
- `stream: true`：回傳值被當成 `ReadableStream`，原樣放進 `Response`。瀏覽器看到的仍是 `text/event-stream`，跟「沒有工具」那條是同一種 body。
- 第二次失敗同樣回 500 JSON，不回 502。

---

## `apps/web/functions/lib/chatReads.ts`

聊聊專用。不要從這裡 import `functions/lib/mcp/tools.ts`。MCP 工具表是給外部用戶端的；這裡只重用那些查詢函式。

### 工具清單（第 12–60 行）

`monthParam` / `yearParam` 是 JSON Schema 片段。模型靠 `description` 決定要填什麼。

不猜使用者的句子。模型叫 `list_spend_calendar` 幾次，就回幾份單月摘要（科目合計加金額最大的 12 筆）。叫一次 `get_year_cashflow` 就回各月收支淨額，含 `investment_pnl_twd`，不含科目 id。先前若把多次月份工具改成「沒有工具、只附全年合計」，系統提示仍叫它先呼叫工具，第二輪就沒有文字。

`CHAT_READ_TOOLS` 共 14 個，都是 `type: "function"`：

| name | 問什麼 | 參數 |
|---|---|---|
| `get_month_stats` | 該月日常收入、支出、淨額、投資損益 | `month` |
| `get_year_cashflow` | 該年每個月的那些合計，或 `from`／`to` 一段月份 | `year`／`from`／`to` |
| `get_invest_year` | 該年個人標的的買入、賣出、淨投入 | `year` |
| `list_spend_calendar` | 該月流水**摘要**（科目合計＋金額最大 12 筆；可編輯個人現金列帶 `id`） | `month` |
| `get_balances` | 台幣淨資產（`net_worth_twd`，含資產水箱＋個人投資持倉＋共享投資簿個人份額 `shared_books_twd`）與各資產水箱（不含信用卡）原幣餘額（不同幣別不可相加） | 無 |
| `find_personal_transaction` | 用日期、金額、科目或水箱對個人現金流水（最多 5 筆，皆帶可編輯 `id`） | `date`／`amount`／`category`／`tank` |
| `get_ledger_settlement` | 傳選中的帳名。正好一本時回該本支出／收入／淨額（收入−支出）與各人結算。對不上時列出看得到的帳的名稱與起始日；多本對上時只列那幾本。都不要補金額。讀取失敗時同一列帶 `error` | `name` |
| `get_ledger_expenses` | 傳選中的帳名。正好一本時回該本明細（日期、類型、金額、說明、付款人顯示名，最近 20 筆；有下一頁時 `more: true`）。空白／零本／多本只有 `name` 與 `start_date`，不讀明細 | `name` |
| `get_portfolio_holdings` | 個人投資持倉台幣總市值／成本／未實現損益／各標的明細（最多 25 檔）＋獨立列示共享投資簿權益合計 | 無 |
| `get_dividend_year` | 指定年份個人配息台幣總額、現金／再投資（DRIP）拆解、非零月份與主要標的（保留已清倉標的） | `year` |
| `get_loans` | 個人未刪除貸款明細與進行中貸款台幣總餘額（含台北當日適用年利率、月繳、還款日與寬限期） | `status`（`open`／`paid_off`／`all`） |
| `get_retirement_summary` | 個人退休規劃摘要（連結資產池、目標模式與 FIRE 達成率、月投入／退休支出與勞保／勞退／國保年金）；無計畫回 `configured: false` | 無 |
| `get_net_worth_history` | 嚴格唯讀取得跨月淨資產歷史快照（水箱、個人持倉、共享投資、貸款、含／不含扣債淨值） | `limit`（1..24，預設 12） |
| `list_chat_catalog` | 列出提案草稿時可對上的水箱、科目、標的、帳本、投資簿與貸款名稱 | 無 |

`get_year_cashflow` 的描述寫明只要各月收支淨額時呼叫這一個。`list_spend_calendar` 寫明單月摘要；要看多個月的細項就每個月各呼叫一次。

這份靜態描述的 `month` 還寫著 `YYYY-MM`。真正送給模型的是 `chatReadTools()` 覆寫過的那份。

### `chatClock`（第 63–66 行）

`currentTaipeiMonth(nowMs)` 回台北時區的 `YYYY-MM`。`year` 是它的前四個字元。預設 `nowMs = Date.now()`，測試時可以傳入固定時間，但目前測試是跟系統今天比。

### `chatUserText`（第 69–73 行）

- body 不是物件（`null`、數字、字串）→ `""`。
- `text` 不是字串（例如數字 `1`）→ `""`。
- 是字串就 `trim()`。全空白也變成 `""`，呼叫端再回 400。

### `chatSystemPrompt`（第 75–78 行）

一整句話，沒有第二段。它告訴模型：今天的台北月份、今年、本月；「今年／本月」要用這個日期或省略參數；不要用訓練資料裡的年份；要數字就先叫工具；工具沒有的數字就說沒有。

### `chatReadTools`（第 80–100 行）

把 `CHAT_READ_TOOLS` 各複製一份，只改參數描述。

```ts
    const key =
      "month" in tool.function.parameters.properties ? "month" : "year";
```

靜態 schema 的 `properties` 裡有 `month` 就是月份工具，否則是年份工具。`as const` 讓 `"month" in ...` 能被 TypeScript 收窄。

月份描述變成「本月是 2026-11。省略則查本月。」年份描述同理。模型省略參數時，下面的 `monthArg` / `yearArg` 真的會補台北今天，所以這句描述是真的。

### `monthArg` / `yearArg`（第 102–118 行）

- `undefined`（JSON 裡沒有這個鍵）才算省略，補今天／今年。
- `""`、非字串、`2026-13`、`2026-00` 是錯誤，回 `null`。呼叫端把 `null` 變成「month 須為 YYYY-MM」這段**文字**送回模型，不查資料庫。
- `parseCalendarMonth` 是支出日曆既有的檢查：年 1970–2100、月 01–12，並正規化成 `YYYY-MM`。
- `yearArg` 用 `/^\d{4}$/`，再要求 1970–2100。`2026` 通過，`2026年` 不通過。

### `chatToolArgs`（第 120–137 行）

第二輪的 `arguments` 必須是 JSON 物件的字串。

1. 已經是普通物件（不是陣列、不是 `null`）→ `JSON.stringify`。Gemma 最常回這種。
2. 不是字串（`undefined`、數字）→ `"{}"`。
3. 字串能 `JSON.parse` 成普通物件 → 再 stringify 一次，拿掉多餘空白，保證合法。
4. 字串不是 JSON：若工具是 `get_ledger_settlement` 或 `get_ledger_expenses`，整段 trim 後當成 `{"name":"..."}`（例如 `2026 東京`），**不要**收成 `{year}`。其他工具才先找 `YYYY-MM`，再找 `19xx`／`20xx` 做成 `{"year":"..."}`；都沒有 → `"{}"`。
5. `"{}"` 進到 `runChatRead` 時，`month` / `year` 是 `undefined`，於是查台北本月／今年，而不是 500。帳本工具空白 `name` 則只列可見帳本的名稱與起始日。

`isPlainObject` 把陣列排除。`[]` 不是合法的工具參數；當字串 `"[]"` 來時 parse 成功但不是普通物件，於是掉進第 4 步。

### `parseArgs`（第 139–151 行）

給 `runChatRead` 用，跟 `chatToolArgs` 不同：它要的是物件，失敗回 `null`（呼叫端回「參數不是 JSON」）。字串就 parse；已是物件就用。陣列、`null`、parse 失敗都是 `null`。

`chat.ts` 先把 arguments 收成合法字串再傳進來，所以正常情況 parse 會成功。這個函式仍在，是因為測試與其他入口可以直接把物件傳進 `runChatRead`。

### `spendDigest`（第 154–193 行）

`listSpendCalendarMonth` 仍回該月每一筆（最多 2000，超過就丟 `SpendCalendarOverflowError`）。聊聊不把那些筆送進模型。

`categoryOf`：

- `kind === "transfer"`，或 `dest_funding_id !== null` → 科目算「轉帳」。轉帳常常沒有科目，若歸「未分類」會跟真的沒科目的支出加在一起，也會和 `get_month_stats`（轉帳不進月統計）對不上。
- 其他筆用 `category_name`，`null` 才變「未分類」。空字串 `""` 不會被換成「未分類」。

`by_category` 的 key 是 `科目 + NUL + 幣別`。TWD 的餐飲和 USD 的餐飲是兩筆合計，金額不相加。每一筆是 `{ category, currency, count, sum }`。`sum` 是原幣別金額直接加總，沒有換成台幣。

`largest`：依金額絕對值由大到小取 12 筆。每筆留 `date`、`amount`、`currency`、`kind`、`category`、`description`，並**僅於** `dest_funding_id === null && (!kind || kind === "cash")` 時附帶可編輯的 `id`（轉帳與投資事件不給 `id`）。描述切前 40 個 UTF-16 code unit（emoji 可能被切半，目前沒處理）。`category_id`、`dest_funding_id`、`updated_at` 不送。

回傳 `{ month, count, by_category, largest }`。`count` 是該月筆數，含沒被放進 `largest` 的那些，所以模型知道還有更多筆，只是沒逐筆看到。

### `runChatRead`（第 196–239 行）

回傳值永遠是字串，會變成工具訊息的 `content`。

- 名字不在聊聊工具清單裡 → `"未知工具"`。不會去跑 SQL。
- `parseArgs` 失敗 → `"參數不是 JSON"`。
- `get_month_stats`：月份不合法 → `MONTH_ERROR`。合法就 `getMonthStats(db, userId, month)`。拆掉 `_source`（那是內部標記資料從哪裡來，不是給模型的數字），其餘 `JSON.stringify`。
- `get_year_cashflow`：年份不合法 → `YEAR_ERROR`。合法就查今年各月，但每個月份只留 `month`、`income_twd`、`expense_twd`、`net_twd`、`investment_pnl_twd`。`by_category` 裡是科目 id，不是名稱，模型用不上，所以拿掉。`get_invest_year` 仍是整包 stringify。這兩個本來就是合計，不會爆上下文。
- `default` 就是 `list_spend_calendar`（前面已經擋掉未知名字）。月份不合法 → `MONTH_ERROR`。超過 2000 筆 → 把 `SpendCalendarOverflowError` 的訊息當工具結果，不讓例外變成 500。其他例外仍丟出去，`chat.ts` 沒有再包一層，會變成 Pages 的未處理錯誤。

---

## `chatReads.test.ts` 鎖了什麼

測試把 `getMonthStats`、`getYearCashflowStats`、`getInvestYearStats`、`listSpendCalendarMonth` 換成假的，所以不碰 D1。`parseCalendarMonth` 仍用真的。

| 測試 | 在防什麼 |
|---|---|
| `chatUserText` | 空白要 trim；`null`、非字串 `text` 變 `""` |
| `chatToolArgs` | 物件、合法 JSON 字串、`month: 2026-09`、`year 2025`、亂字、`undefined` 都變成 JSON 物件字串；`get_ledger_settlement`／`get_ledger_expenses` 的非 JSON `2026 東京` 收成 `{"name":"2026 東京"}`，其他工具仍可收成 `{year}` |
| `chat clock` | 系統提示和年份工具描述裡有台北今年 |
| 使用者 id 與 `_source` | 查詢收到的是 `"u1"`，輸出裡沒有 `_source` |
| JSON 字串參數 | `"{\"month\":\"2026-11\"}"` 也能查 |
| 非法月份 | `2026-13`、`2026-00`、`""` 不打到 `getMonthStats` |
| 省略年份 | `{}` 用台北今年；`{ year: "" }` 是錯誤，而且不會再查第二次 |
| 日曆超過 2000 筆 | 回錯誤訊息字串，不丟例外 |
| 摘要 | 30 筆只留 12 筆最大的；描述長度 40；科目合計；輸出不含 `raw-id` |
| 幣別與轉帳 | USD 與 TWD 分開加；`kind: "transfer"` 和有 `dest_funding_id` 的都進「轉帳」 |
| 未知工具 / 非物件 | `"未知工具"`、`"參數不是 JSON"` |

---

## `AiStreamPractice.tsx`

登入後的氣泡。桌機和手機各掛一個，元件自己管開合，不進網址、不進 Zustand。

### `textOf`（第 10–28 行）

從一包 `data:` 後面的 JSON 挖出要接上的字。

- `response` 是字串：Workers AI 有時用這個欄位，整段或一小段都可能。
- 否則看 `choices[0].delta.content`，再不然 `choices[0].message.content`。聊聊的兩種成功回應都走這裡。
- `content` 不是字串，但有 `choices`（例如只有 `delta.role`）→ 回 `""`。呼叫端看到空字就略過，不把 JSON 貼進氣泡。
- 整包不是 JSON → 把原文當文字。除錯時看得到，而不是靜靜丟掉。

### `splitSse`（第 30–39 行）

TCP 封包不會依 `\n` 切開。`data: {"resp` 和 `onse":"hi"}\n` 可能分兩次讀到。

- 以 `\n` 切開。最後一段可能不完整，放進 `rest`，下次跟新的位元組接起來。
- 完整行去掉結尾 `\r`。以 `data:` 開頭的，拿掉前綴和空白，放進 `data`。
- 空行、註解行被丟掉。SSE 的事件之間本來就有空行。

### `foldChunk`（第 42–60 行）

同一個 API 有時每個 chunk 是**新增的幾個字**（delta），有時是**到目前為止的全文**（snapshot）。看錯就會變成 `HeHello` 或只剩最後一個字。

- payload 是 `[DONE]` → `done: true`，文字不變。
- `textOf` 是空的 → 維持原文字，不當完成。
- 已經確定是全文模式，或第一包之後的下一包以目前文字開頭（`"He"` 然後 `"Hello"`）→ 用新的整段取代，模式改 `full`。
- 還不確定，而且已有文字、新的一段又不是往後接 → 當成 delta，改 `delta`，兩段相加（`"He"` + `"llo"`）。
- 第一包，或已經是 delta → 直接接上。

### `stickToBottom`（第 63–69 行）

`scrollHeight - scrollTop - clientHeight < 48`。離底部不到 48px 就跟著新字往下捲。人已經往上翻就不拉回去。48 是大約兩行的餘裕，不是精確的一行高度。

### `resizeFromCorner`（第 72–87 行）

面板固定在右下。左上角那塊往左上拖，寬高要變大：`新寬 = 起始寬 + (起始 x - 現在 x)`。再夾在最小 280×240 和視窗留白之間。

### 元件狀態（第 89–104 行）

| 狀態 | 用途 |
|---|---|
| `draft` | 輸入框。送出後立刻清空 |
| `bubble` | 已拼好的回答 |
| `status` | 「待命／串流中／完成／錯誤文字」 |
| `busy` | 送出鈕禁用、停止鈕可按 |
| `open` | 圓鈕或面板 |
| `size` | 面板寬高，預設 400×480。放到最大時不改這個數字，改由 CSS `calc(100vw - 32px)`／`calc(100dvh - 120px)` 跟隨視窗 |
| `maximized` | 是否放到最大。指令面板在面板已打開時再要求開啟，不重設這個狀態與 `size` |
| `abortRef` | 這次 `fetch` 的 `AbortController`。停止時 `abort()`，連線真的斷，不是只不再 `setState` |
| `loggedFirst` | 只 `console.log` 第一包 SSE，用來對格式 |
| `scrollerRef` | 回答區的 DOM，用來設 `scrollTop` |
| `stickRef` | 不放進 state。捲動時改它不該觸發重新渲染 |
| `panelRef` | Escape 只在焦點在面板裡時關閉 |

`dock` 預設 `"desk"`。手機傳 `"phone"`，只影響底部距離。

### `send`（第 106–184 行）

1. `draft.trim()` 為空或已經在送 → 直接返回。
2. 清空輸入框，並 `abort()` 上一次（若還在）。
3. 新的 `AbortController` 放進 ref。狀態改成忙碌、氣泡清空、「串流中」。
4. `fetch("/api/chat")`：`credentials: "include"` 帶 session cookie；body 是 `{ text, prior }`。`prior` 是送出前已寫完的問答，不含這一句、不含空白回答。`signal` 接到停止鈕。
5. `!res.ok`：試著讀 `{ error: string }`。讀得到就顯示那段（所以 500 的模型錯誤看得到）。body 不是 JSON（例如邊緣的 HTML 502）就顯示 `HTTP <狀態碼>`。
6. 沒有 `res.body` → 「空串流」。
7. `getReader()` + `TextDecoder`。`decode(..., { stream: true })` 才能正確處理被切在多位元組字中間的 UTF-8。
8. 迴圈：讀一段、接到 `buf`、`splitSse`、對每個完整 payload 呼叫 `take`。`take` 用 `foldChunk` 更新 `acc` / `mode`，並 `setBubble`。看到 `[DONE]` 就停。
9. 讀完後若 buffer 裡還有一行 `data:` 沒有換行，補吃一次。
10. 一包都沒看到 → 「空串流」。有 `[DONE]` → 「完成」。連線結束但沒有 `[DONE]` → 「已結束，沒有 [DONE]」。
11. `AbortError` → 「已停止」。其他例外 → 「串流中斷」。
12. `finally`：若 ref 仍是這次的 controller 就清掉（避免清到下一輪的），`busy` 設回 false。

### `stop`、兩個 effect（第 186–205 行）

`stop` 只 `abort()`。`send` 的 `catch` 會把狀態改成「已停止」。

第一個 effect：面板開著、而且 `stickRef` 為真，就把捲動設到最底。氣泡是空的時設回 0。依賴 `[bubble, open]`，所以每個新字都會跑。人往上捲時 `stickRef` 已是 false，這段不執行。

第二個 effect：面板開著才聽 `Escape`。焦點必須在面板裡面（`panelRef.contains(document.activeElement)`），避免在頁面別處按 Esc 把聊聊關掉。關掉時走 `closePanel()`，和關閉鈕同一條路徑。清理函式拿掉 listener。

### `onResizeDown`（第 207–229 行）

`preventDefault` 避免拖的時候選到文字。開始拖拉時讀一次 `window.innerWidth`／`innerHeight` 當上限。若目前是放到最大，起始寬高用當下最大化尺寸。只按到把手、尚未移動時仍維持放到最大；第一次 `pointermove` 才離開放到最大，並以那組尺寸當拖拉起點。`setPointerCapture` 讓指標移出按鈕仍收得到 move。move 時 `setSize(resizeFromCorner(...))`。pointerup / pointercancel 拿掉這三個 listener。`touchAction: "none"` 在按鈕樣式上，手機才不會把拖動變成捲頁。

### 畫面（第 231–372 行）

外層 `position: fixed; right: 16; z-index: 40`。`bottom`：桌機是至少 16px、並尊重安全區；手機是 `72px + 安全區`，避開底欄。`maxWidth: calc(100vw - 32px)` 避免寬面板超出螢幕。

關掉時是一顆「聊聊」鈕，`minHeight/minWidth: 44`，方便點。

打開時是 `<section aria-label="聊聊" className="glass-panel">`：

- 未最大化時寬高用 `min(設定值, 視窗)`，所以拖拉結果在窄螢幕上仍會縮小。放到最大時寬高改用 `calc(100vw - 32px)` 與 `calc(100dvh - 120px)`，旋轉或改視窗會自動跟隨。
- `display: flex; flex-direction: column; min-height: 0; overflow: hidden`。`min-height: 0` 讓中間那塊可以變矮並出現捲軸；沒有它，flex 子元素會被內容撐開，長回答就溢出去。
- 左上 28×28 的透明鈕是拖拉手把。`box-shadow: inset ...` 畫一個小角，不另做圖。`cursor: nwse-resize`。
- 標題「聊聊」、放到最大／恢復預設大小圖示，以及「關閉」。圖示未放大時名稱是「放到最大」，放大後是「恢復預設大小」。恢復回到預設 400×480，不是拖拉後的尺寸。關閉後再打開也回到預設大小。面板已打開時，指令面板再要求開啟聊聊，維持目前大小。
- 中間 `ref={scrollerRef}` 與捲動區（`onScroll` 更新 `stickRef`；狀態與最後完整回覆由 `aria-live="polite"` 區域播報）。`turns.length === 0` 時顯示 `<ChatQuickPrompts />` 6 枚快捷晶片；進入對話後每則氣泡保留 `whiteSpace: pre-wrap`（串流中）與 `overflowWrap: anywhere`，助理回覆完成串流且包含 Markdown 語法時以 `ReactMarkdown` + `remark-gfm`（`disallowedElements={["img"]}`）渲染。其中連結通過 `parseVerifiedPersonalTxId(href, turn.verifiedTxIds)`（僅限同源 `/personal?tx=<id>` 且命中該回合自工具 `items` / `largest` 擷取、上限 30 筆之白名單）時渲染為 `react-router-dom` `<Link>`（手機 `dock === "phone"` 點擊自動收合聊聊面板），未經驗證之 `?tx=` 或不安全協定降級為不可點 `<span data-unverified-tx-link="true">`。標題列於有對話且非串流時提供「新對話」按鈕一鍵清除暫存並回到初始快捷晶片。
- 狀態列用 `--ft-text-muted`，不佔彈性空間（`flex-shrink: 0`），所以不會被回答擠掉。
- 表單 `preventDefault` 後呼叫 `send()`。輸入框 `flex: 1; minWidth: 0` 才能在橫排裡縮小。送出在 `busy` 時禁用。停止在不忙時禁用。

---

## `AiStreamPractice.test.ts`

不渲染元件。只測四個純函式。

- 貼底：離底部 0px 為真；離底部很遠為假。
- 拖拉：往左上 40×60 時，400×480 變成 440×540。往右下拉超過極限時停在最小 280×240。
- `splitSse`：半行 `data: {"resp` 的 `data` 是空的、`rest` 留著；接上 `onse":"hi"}\n` 後得到完整 JSON。
- `foldChunk`：`"He"` + `"llo"` 是 delta，文字 `Hello`。`"He"` + `"Hello"` 是全文取代。`[DONE]` 把 `done` 設真。只有 `delta.role` 的那包不產生文字，下一包 `content: "He"` 才開始。

---

## 掛到畫面上

`widgets/ai-chat/index.ts` 匯出輕量入口：

```ts
export { AiChatDock } from "./ui/AiChatDock";
```

`AuthenticatedShell` 在 `<main>` 後面放 `<AiChatDock openRequestNonce={chatOpenNonce} />`。桌機登入後的每個工作區都有，因為那些路由共用這個殼；實際點擊或 `Ctrl+K` 喚起時才動態載入 `AiStreamPractice`。

`MobileLayout` 在底欄 `<nav>` 後面放 `<AiChatDock dock="phone" />`。`dock` 只把氣泡抬高，避免蓋住「總覽｜個人｜共享｜更多」。

兩處都是登入後的殼。登入頁沒有這顆鈕。

---

## 本地 dev：`scripts/pages-dev-proxy.mjs`

`wrangler.toml` 有 `pages_build_output_dir = "dist"`。部署需要它，Pages 才會套用同一個檔案裡的 D1／R2／AI／Durable Object binding。

`wrangler pages dev` 只要看到這個欄位，就改發 `dist/`，並且忽略 `--proxy`。結果你開的是舊的打包檔，改 `src` 不會熱更新，頁面裡也沒有 `/@vite/client`。

這個腳本包住 wrangler：

1. 若上次崩潰留下 `.wrangler/wrangler.toml.pages-dev-backup`，先把備份複製回 `apps/web/wrangler.toml`，避免你現在的檔還是被拿掉的版本。
2. 讀 toml。用正則刪掉 `pages_build_output_dir = ...` 那一行。
3. 有刪到才備份原檔、寫入刪過的版本。
4. `restore()` 把記憶體裡的原文寫回去。`exit`、子程序結束、子程序啟動失敗都會呼叫。`restored` 旗標避免寫兩次。
5. `spawn("npx", ["wrangler", "pages", "dev", ...process.argv.slice(2)])`，工作目錄是 `apps/web`，stdio 繼承。Windows 上 `shell: true`，因為 `npx` 是 `npx.cmd`。
6. `SIGINT` / `SIGTERM` 轉給子程序。子程序結束後 `exit` 事件會 `restore()`。

`package.json` 的 `dev:wrangler`、`dev:e2e:wrangler`、`dev:lan:wrangler` 從直接呼叫 `wrangler pages dev ...` 改成 `node ../../scripts/pages-dev-proxy.mjs ...`。後面的 `--proxy`、`--ai AI`、D1、R2、Durable Object 參數不變。`yarn dev` 仍是 Vite（5173）和這個 wrangler（8788）一起跑。瀏覽器開 `http://127.0.0.1:8788`。

`wrangler.toml` 頂部註解改成說明這件事。`compatibility_date` 仍是 `2024-01-01`，這次聊聊沒有改它。`[ai] binding = "AI"` 本來就在；註解裡「目前沒有功能使用」已經過時，聊聊在用它。

`README.md` 多一句：`yarn dev` 會暫時拿掉那一行，結束後寫回；頁面原始碼要有 `/@vite/client`，改 `src` 重新整理才看得到。

---

## 這次故意沒做的

- `POST /api/chat` 不直接寫入。新增財務事件必須先出草稿，使用者確認後才由 `/api/chat/drafts/:id/confirm` 寫入。刪除或修改既有紀錄、主檔新增、邀請、收據上傳仍不做。
- 不把完整逐筆流水送進模型。單月若要「每一筆都列出來」，目前只會看到合計和最大的 12 筆。
- 不做第二輪工具呼叫。模型不能先看九月再決定要不要看八月的明細。多個月的細項是一次裡面對每個月各查一份摘要。
- 不換模型、不開思考、不把 `max_completion_tokens` 拿掉。
- 助理回覆完成後可依需求安全渲染 GFM Markdown（禁用 `<img>`）與通過 `verifiedTxIds` 白名單驗證的 `/personal?tx=<id>` 站內修正 `<Link>`，未命中白名單者降級為純文字；`keepLatestContext` 裁剪舊回合 `context` JSON 送回模型時仍保留 `verifiedTxIds`（同一分頁重整或追問後歷史連結仍可點擊），切換帳號立即依 `user.id` 隔離並中止進行中串流。模型只看最近 6 則、每則 800 字，按停止的半截回答不送；金額仍須這一回合呼叫工具。
- 空白狀態提供 6 枚常用提問晶片與一鍵「新對話」清除對話，但不接任何直接寫入／修改／刪除帳務的對話工具（修正仍導向 `/personal?tx=<id>` 抽屜由使用者操作）。
- 不更新 `compatibility_date`。`8007` 和空回答都不是它造成的。
