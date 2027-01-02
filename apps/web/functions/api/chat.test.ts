/** @vitest-environment node */
import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ authenticate: vi.fn() }));
const reads = vi.hoisted(() => {
  const runChatRead = vi.fn(async () => '{"ledgers":[]}');
  return {
    runChatRead,
    runChatReadWithWidget: vi.fn(async (...args: unknown[]) => ({
      content: await runChatRead(...(args as Parameters<typeof runChatRead>)),
      widget: null,
    })),
  };
});
const writes = vi.hoisted(() => ({
  proposeFinanceEvent: vi.fn(),
  expireStaleDrafts: vi.fn(async () => undefined),
}));

vi.mock("#fn/authn", async (importOriginal) => ({
  ...(await importOriginal<typeof import("#fn/authn")>()),
  authenticate: auth.authenticate,
}));

vi.mock("#fn/chatReads", async (importOriginal) => ({
  ...(await importOriginal<typeof import("#fn/chatReads")>()),
  runChatRead: reads.runChatRead,
  runChatReadWithWidget: reads.runChatReadWithWidget,
}));

vi.mock("#fn/chatWrites", async (importOriginal) => ({
  ...(await importOriginal<typeof import("#fn/chatWrites")>()),
  proposeFinanceEvent: writes.proposeFinanceEvent,
  expireStaleDrafts: writes.expireStaleDrafts,
}));

import {
  DEFAULT_CHAT_MODEL_FALLBACK_TEXT,
  DEFAULT_CHAT_MODEL_FALLBACK_VISION,
  DEFAULT_CHAT_MODEL_PRIMARY,
} from "#fn/chatModel";
import { onRequestPost } from "./chat";

const run = vi.fn();

beforeEach(() => {
  run.mockReset();
  run.mockResolvedValue({
    choices: [{ message: { content: "ok" } }],
  });
  writes.proposeFinanceEvent.mockReset();
  writes.expireStaleDrafts.mockReset();
  writes.expireStaleDrafts.mockResolvedValue(undefined);
  auth.authenticate.mockResolvedValue({
    kind: "user_session",
    userId: "u1",
    email: "a@b.c",
    nickname: "n",
    sessionId: "s1",
    authenticatedAt: 1_000,
  });
});

function post(
  body: unknown,
  headers?: HeadersInit,
  envOverrides?: Record<string, string | undefined>,
) {
  const request = new Request("http://x/api/chat", {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
  return onRequestPost({
    request,
    env: { DB: {}, AI: { run }, ...envOverrides },
  } as unknown as Parameters<typeof onRequestPost>[0]);
}

const sent = () =>
  (run.mock.calls[0][1] as { messages: { role: string; content: string }[] })
    .messages;

describe("POST /api/chat prior", () => {
  it("puts prior turns between the system prompt and the question", async () => {
    const res = await post({
      text: "餘額?",
      prior: [
        { role: "user", text: "before" },
        { role: "assistant", text: "answer" },
      ],
    });
    expect(res.status).toBe(200);
    expect(run).toHaveBeenCalledTimes(1);
    expect(sent().map((m) => m.role)).toEqual([
      "system",
      "user",
      "assistant",
      "user",
    ]);
    expect(sent()[3].content).toBe("餘額?");
  });

  it("ignores a junk prior", async () => {
    const res = await post({ text: "餘額?", prior: "junk" });
    expect(res.status).toBe(200);
    expect(sent().map((m) => m.role)).toEqual(["system", "user"]);
    expect(sent()[1].content).toBe("餘額?");
  });

  it("rejects blank text even when prior is valid", async () => {
    const res = await post({
      text: "   ",
      prior: [
        { role: "user", text: "before" },
        { role: "assistant", text: "answer" },
      ],
    });
    expect(res.status).toBe(400);
    expect(run).not.toHaveBeenCalled();
  });

  it("does not send a context event when the model calls no tool", async () => {
    const res = await post({ text: "餘額" });
    expect(await res.text()).not.toContain("context");
  });

  async function openToolStream(stream: ReadableStream) {
    run.mockReset();
    run.mockResolvedValueOnce({
      choices: [
        {
          message: {
            content: "",
            tool_calls: [
              {
                id: "c1",
                type: "function",
                function: { name: "get_balances", arguments: "{}" },
              },
            ],
          },
        },
      ],
    });
    run.mockResolvedValueOnce(stream);
    const res = await post({ text: "餘額" });
    const reader = res.body?.getReader();
    if (!reader) throw new Error("missing body");
    return reader;
  }

  it("prepends the tool payload and cancels the model stream", async () => {
    let canceled = false;
    const reader = await openToolStream(
      new ReadableStream({
        start(controller) {
          controller.enqueue(
            new TextEncoder().encode(
              'data: {"choices":[{"delta":{"content":"hi"}}]}\n\ndata: [DONE]\n\n',
            ),
          );
        },
        cancel() {
          canceled = true;
        },
      }),
    );
    const first = new TextDecoder().decode((await reader.read()).value);
    expect(first).toContain('"choices":[]');
    expect(first).toContain("context");
    await reader.cancel();
    expect(canceled).toBe(true);
  });

  it("rejects the client read when the model stream errors", async () => {
    const reader = await openToolStream(
      new ReadableStream({
        pull(controller) {
          controller.error(new Error("upstream"));
        },
      }),
    );
    const first = new TextDecoder().decode((await reader.read()).value);
    expect(first).toContain("context");
    await expect(reader.read()).rejects.toThrow("upstream");
  });

  it("keeps modelStream unlocked until read and forwards cancel(reason) before any read", async () => {
    let canceledReason: unknown;
    const modelStream = new ReadableStream({
      start() {},
      cancel(reason) {
        canceledReason = reason;
      },
    });
    const reader = await openToolStream(modelStream);
    expect(modelStream.locked).toBe(false);
    await reader.cancel("client-abort");
    expect(canceledReason).toBe("client-abort");
  });
});

describe("POST /api/chat drafts and intent", () => {
  it("returns 401 when the session is missing", async () => {
    auth.authenticate.mockResolvedValue(
      new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 }),
    );
    const res = await post({ text: "本月收支" });
    expect(res.status).toBe(401);
    expect(run).not.toHaveBeenCalled();
    expect(writes.proposeFinanceEvent).not.toHaveBeenCalled();
  });

  it("does not propose a draft for a colloquial query", async () => {
    run.mockReset();
    run.mockResolvedValueOnce({
      choices: [
        {
          message: {
            content: "",
            tool_calls: [
              {
                id: "c1",
                type: "function",
                function: {
                  name: "propose_finance_event",
                  arguments: JSON.stringify({
                    kind: "personal_cash",
                    amount: 120,
                  }),
                },
              },
            ],
          },
        },
      ],
    });
    run.mockResolvedValueOnce(
      new ReadableStream({
        start(controller) {
          controller.enqueue(
            new TextEncoder().encode(
              'data: {"choices":[{"delta":{"content":"本月支出"}}]}\n\ndata: [DONE]\n\n',
            ),
          );
          controller.close();
        },
      }),
    );
    const res = await post({ text: "這個月午餐花多少" });
    const text = await res.text();
    expect(writes.proposeFinanceEvent).not.toHaveBeenCalled();
    expect(text).toContain("context");
    expect(text).not.toContain('"draft"');
  });

  it("creates a draft when the user asks to record lunch", async () => {
    writes.proposeFinanceEvent.mockResolvedValue({
      ok: true,
      draft: {
        id: "draft-1",
        kind: "personal_cash",
        status: "pending",
        expires_at: 1,
        fields: { amount: 120 },
        missing: [],
        choices: {},
      },
    });
    run.mockReset();
    run.mockResolvedValueOnce({
      choices: [
        {
          message: {
            content: "",
            tool_calls: [
              {
                id: "c1",
                type: "function",
                function: {
                  name: "propose_finance_event",
                  arguments: JSON.stringify({
                    kind: "personal_cash",
                    amount: 120,
                    description: "午餐",
                  }),
                },
              },
            ],
          },
        },
      ],
    });
    run.mockResolvedValueOnce(
      new ReadableStream({
        start(controller) {
          controller.enqueue(
            new TextEncoder().encode(
              'data: {"choices":[{"delta":{"content":"請確認草稿"}}]}\n\ndata: [DONE]\n\n',
            ),
          );
          controller.close();
        },
      }),
    );
    const res = await post({ text: "幫我記今天午餐 120" });
    const text = await res.text();
    expect(writes.proposeFinanceEvent).toHaveBeenCalledTimes(1);
    expect(writes.proposeFinanceEvent.mock.calls[0]?.[4]).toBe(
      "幫我記今天午餐 120",
    );
    expect(text).toContain('"draft"');
    expect(text).toContain("draft-1");
  });

  it("proposes after a catalog-only first round for a write sentence", async () => {
    writes.proposeFinanceEvent.mockResolvedValue({
      ok: true,
      draft: {
        id: "draft-bento",
        kind: "personal_cash",
        status: "pending",
        expires_at: 1,
        fields: { amount: 120, description: "晚餐 便當" },
        missing: ["category"],
        choices: {},
      },
    });
    run.mockReset();
    run.mockResolvedValueOnce({
      choices: [
        {
          message: {
            content: "",
            tool_calls: [
              {
                id: "c1",
                type: "function",
                function: { name: "list_chat_catalog", arguments: "{}" },
              },
            ],
          },
        },
      ],
    });
    run.mockResolvedValueOnce({
      choices: [
        {
          message: {
            content: "",
            tool_calls: [
              {
                id: "c2",
                type: "function",
                function: {
                  name: "propose_finance_event",
                  arguments: JSON.stringify({
                    kind: "personal_cash",
                    amount: 120,
                    description: "晚餐 便當",
                    tank: "現金",
                  }),
                },
              },
            ],
          },
        },
      ],
    });
    run.mockResolvedValueOnce(
      new ReadableStream({
        start(controller) {
          controller.enqueue(
            new TextEncoder().encode(
              'data: {"choices":[{"delta":{"content":"請在草稿卡確認"}}]}\n\ndata: [DONE]\n\n',
            ),
          );
          controller.close();
        },
      }),
    );
    const res = await post({ text: "記錄 晚餐 便當 120塊 現金" });
    const text = await res.text();
    expect(run).toHaveBeenCalledTimes(3);
    expect(writes.proposeFinanceEvent).toHaveBeenCalledTimes(1);
    expect(text).toContain('"draft"');
    expect(text).toContain("draft-bento");
  });

  it("does not open a second tool round for a colloquial query", async () => {
    run.mockReset();
    run.mockResolvedValueOnce({
      choices: [
        {
          message: {
            content: "",
            tool_calls: [
              {
                id: "c1",
                type: "function",
                function: { name: "list_chat_catalog", arguments: "{}" },
              },
            ],
          },
        },
      ],
    });
    run.mockResolvedValueOnce(
      new ReadableStream({
        start(controller) {
          controller.enqueue(
            new TextEncoder().encode(
              'data: {"choices":[{"delta":{"content":"本月午餐支出"}}]}\n\ndata: [DONE]\n\n',
            ),
          );
          controller.close();
        },
      }),
    );
    const res = await post({ text: "這個月午餐花多少" });
    const text = await res.text();
    expect(run).toHaveBeenCalledTimes(2);
    expect(writes.proposeFinanceEvent).not.toHaveBeenCalled();
    expect(text).toContain("context");
    expect(text).not.toContain('"draft"');
  });

  it("opens an extra tool round when a write sentence returns no tools", async () => {
    writes.proposeFinanceEvent.mockResolvedValue({
      ok: true,
      draft: {
        id: "draft-zero",
        kind: "personal_cash",
        status: "pending",
        expires_at: 1,
        fields: { amount: 120, description: "晚餐 便當" },
        missing: ["category"],
        choices: {},
      },
    });
    run.mockReset();
    run.mockResolvedValueOnce({
      choices: [{ message: { content: "我先看看目錄" } }],
    });
    run.mockResolvedValueOnce({
      choices: [
        {
          message: {
            content: "",
            tool_calls: [
              {
                id: "c2",
                type: "function",
                function: {
                  name: "propose_finance_event",
                  arguments: JSON.stringify({
                    amount: 120,
                    description: "晚餐 便當",
                    tank: "現金",
                  }),
                },
              },
            ],
          },
        },
      ],
    });
    run.mockResolvedValueOnce(
      new ReadableStream({
        start(controller) {
          controller.enqueue(
            new TextEncoder().encode(
              'data: {"choices":[{"delta":{"content":"請在草稿卡確認"}}]}\n\ndata: [DONE]\n\n',
            ),
          );
          controller.close();
        },
      }),
    );
    const res = await post({ text: "記錄 晚餐 便當 120塊 現金" });
    const text = await res.text();
    expect(run).toHaveBeenCalledTimes(3);
    expect(writes.proposeFinanceEvent).toHaveBeenCalledTimes(1);
    expect(text).toContain('"draft"');
    expect(text).toContain("draft-zero");
  });

  it("retries propose on the extra round after a failed first propose", async () => {
    writes.proposeFinanceEvent
      .mockResolvedValueOnce({
        ok: false,
        message: "無法判斷要新增哪一種財務事件，請再說一次。",
      })
      .mockResolvedValueOnce({
        ok: true,
        draft: {
          id: "draft-retry",
          kind: "personal_cash",
          status: "pending",
          expires_at: 1,
          fields: { amount: 120 },
          missing: ["category"],
          choices: {},
        },
      });
    run.mockReset();
    run.mockResolvedValueOnce({
      choices: [
        {
          message: {
            content: "",
            tool_calls: [
              {
                id: "c1",
                type: "function",
                function: {
                  name: "propose_finance_event",
                  arguments: JSON.stringify({ kind: "支出", amount: 120 }),
                },
              },
            ],
          },
        },
      ],
    });
    run.mockResolvedValueOnce({
      choices: [
        {
          message: {
            content: "",
            tool_calls: [
              {
                id: "c2",
                type: "function",
                function: {
                  name: "propose_finance_event",
                  arguments: JSON.stringify({
                    kind: "personal_cash",
                    amount: 120,
                    description: "晚餐 便當",
                    tank: "現金",
                  }),
                },
              },
            ],
          },
        },
      ],
    });
    run.mockResolvedValueOnce(
      new ReadableStream({
        start(controller) {
          controller.enqueue(
            new TextEncoder().encode(
              'data: {"choices":[{"delta":{"content":"請在草稿卡確認"}}]}\n\ndata: [DONE]\n\n',
            ),
          );
          controller.close();
        },
      }),
    );
    const res = await post({ text: "記錄 晚餐 便當 120塊 現金" });
    const text = await res.text();
    expect(writes.proposeFinanceEvent).toHaveBeenCalledTimes(2);
    expect(text).toContain("draft-retry");
  });

  it("does not open an extra tool round for a greeting", async () => {
    run.mockReset();
    run.mockResolvedValueOnce({
      choices: [{ message: { content: "你好" } }],
    });
    run.mockResolvedValueOnce(
      new ReadableStream({
        start(controller) {
          controller.enqueue(
            new TextEncoder().encode(
              'data: {"choices":[{"delta":{"content":"你好，我是聊聊"}}]}\n\ndata: [DONE]\n\n',
            ),
          );
          controller.close();
        },
      }),
    );
    const res = await post({ text: "你好" });
    expect(res.status).toBe(200);
    await res.text();
    expect(run).toHaveBeenCalledTimes(2);
    expect(writes.proposeFinanceEvent).not.toHaveBeenCalled();
  });

  it("does not retry propose after a terminal master-data refusal", async () => {
    writes.proposeFinanceEvent.mockResolvedValue({
      ok: false,
      message:
        "聊聊這次不能新增或修改主檔（水箱、科目、標的、貸款契約、排程、新帳本或投資簿），也不能刪改既有紀錄、改市價、邀請成員或上傳收據。請到設定、個人或共享頁的既有入口處理。",
    });
    run.mockReset();
    run.mockResolvedValueOnce({
      choices: [
        {
          message: {
            content: "",
            tool_calls: [
              {
                id: "c1",
                type: "function",
                function: {
                  name: "propose_finance_event",
                  arguments: JSON.stringify({ kind: "create_tank" }),
                },
              },
            ],
          },
        },
      ],
    });
    run.mockResolvedValueOnce(
      new ReadableStream({
        start(controller) {
          controller.enqueue(
            new TextEncoder().encode(
              'data: {"choices":[{"delta":{"content":"聊聊不能新增主檔"}}]}\n\ndata: [DONE]\n\n',
            ),
          );
          controller.close();
        },
      }),
    );
    const res = await post({ text: "幫我記今天午餐 120" });
    await res.text();
    expect(run).toHaveBeenCalledTimes(2);
    expect(writes.proposeFinanceEvent).toHaveBeenCalledTimes(1);
  });

  it("adds the propose hint when a write sentence returns no first-round tools", async () => {
    writes.proposeFinanceEvent.mockResolvedValue({
      ok: true,
      draft: {
        id: "draft-hint",
        kind: "personal_cash",
        status: "pending",
        expires_at: 1,
        fields: { amount: 120 },
        missing: [],
        choices: {},
      },
    });
    run.mockReset();
    run.mockResolvedValueOnce({
      choices: [{ message: { content: "我先看看" } }],
    });
    run.mockResolvedValueOnce({
      choices: [
        {
          message: {
            content: "",
            tool_calls: [
              {
                id: "c2",
                type: "function",
                function: {
                  name: "propose_finance_event",
                  arguments: JSON.stringify({
                    kind: "personal_cash",
                    amount: 120,
                  }),
                },
              },
            ],
          },
        },
      ],
    });
    run.mockResolvedValueOnce(
      new ReadableStream({
        start(controller) {
          controller.enqueue(
            new TextEncoder().encode(
              'data: {"choices":[{"delta":{"content":"請在草稿卡確認"}}]}\n\ndata: [DONE]\n\n',
            ),
          );
          controller.close();
        },
      }),
    );
    const res = await post({ text: "記錄 晚餐 便當 120塊 現金" });
    await res.text();
    const extra = run.mock.calls[1][1] as {
      messages: { role: string; content?: string }[];
    };
    expect(
      extra.messages.some(
        (row) =>
          row.role === "system" &&
          row.content ===
            "The user wants to record a financial entry. Please call propose_finance_event.",
      ),
    ).toBe(true);
  });

  it("omits tool_calls when the extra round returns no tools", async () => {
    run.mockReset();
    run.mockResolvedValueOnce({
      choices: [{ message: { content: "我先看看" } }],
    });
    run.mockResolvedValueOnce({
      choices: [{ message: { content: "請再說一次金額" } }],
    });
    run.mockResolvedValueOnce(
      new ReadableStream({
        start(controller) {
          controller.enqueue(
            new TextEncoder().encode(
              'data: {"choices":[{"delta":{"content":"請補金額"}}]}\n\ndata: [DONE]\n\n',
            ),
          );
          controller.close();
        },
      }),
    );
    const res = await post({ text: "記錄 晚餐 便當 120塊 現金" });
    await res.text();
    const streamCall = run.mock.calls[2][1] as {
      messages: Record<string, unknown>[];
    };
    const extraAssistant = streamCall.messages.find(
      (row, index) =>
        row.role === "assistant" &&
        index > 0 &&
        streamCall.messages[index - 1]?.role === "system" &&
        streamCall.messages[index - 1]?.content ===
          "The user wants to record a financial entry. Please call propose_finance_event.",
    );
    expect(extraAssistant).toBeTruthy();
    expect(extraAssistant && "tool_calls" in extraAssistant).toBe(false);
  });

  it("does not propose or open an extra round for a teaching question", async () => {
    run.mockReset();
    run.mockResolvedValueOnce({
      choices: [{ message: { content: "記帳要先有水箱和科目" } }],
    });
    const res = await post({ text: "怎麼記帳" });
    expect(res.status).toBe(200);
    await res.text();
    expect(run).toHaveBeenCalledTimes(1);
    expect(writes.proposeFinanceEvent).not.toHaveBeenCalled();
  });

  it("does not propose for invest teaching questions", async () => {
    run.mockReset();
    run.mockResolvedValueOnce({
      choices: [
        {
          message: {
            content: "",
            tool_calls: [
              {
                id: "c1",
                type: "function",
                function: { name: "get_portfolio_holdings", arguments: "{}" },
              },
            ],
          },
        },
      ],
    });
    run.mockResolvedValueOnce(
      new ReadableStream({
        start(controller) {
          controller.enqueue(
            new TextEncoder().encode(
              'data: {"choices":[{"delta":{"content":"成本算法"}}]}\n\ndata: [DONE]\n\n',
            ),
          );
          controller.close();
        },
      }),
    );
    const first = await post({ text: "買進成本怎麼算" });
    await first.text();
    expect(run).toHaveBeenCalledTimes(2);
    expect(writes.proposeFinanceEvent).not.toHaveBeenCalled();

    run.mockReset();
    run.mockResolvedValueOnce({
      choices: [
        {
          message: {
            content: "",
            tool_calls: [
              {
                id: "c1",
                type: "function",
                function: { name: "get_portfolio_holdings", arguments: "{}" },
              },
            ],
          },
        },
      ],
    });
    run.mockResolvedValueOnce(
      new ReadableStream({
        start(controller) {
          controller.enqueue(
            new TextEncoder().encode(
              'data: {"choices":[{"delta":{"content":"稅務說明"}}]}\n\ndata: [DONE]\n\n',
            ),
          );
          controller.close();
        },
      }),
    );
    const second = await post({ text: "賣出後稅怎麼處理" });
    await second.text();
    expect(run).toHaveBeenCalledTimes(2);
    expect(writes.proposeFinanceEvent).not.toHaveBeenCalled();
  });

  it("keeps catalog choices in SSE draft but not in the model tool message", async () => {
    writes.proposeFinanceEvent.mockResolvedValue({
      ok: true,
      draft: {
        id: "draft-choices",
        kind: "personal_cash",
        status: "pending",
        expires_at: 1,
        fields: { amount: 120, tank_name: "現金" },
        missing: [],
        choices: {
          tank: [
            { id: "cash1", name: "現金" },
            { id: "bank1", name: "銀行" },
          ],
        },
      },
    });
    run.mockReset();
    run.mockResolvedValueOnce({
      choices: [
        {
          message: {
            content: "",
            tool_calls: [
              {
                id: "c1",
                type: "function",
                function: {
                  name: "propose_finance_event",
                  arguments: JSON.stringify({
                    kind: "personal_cash",
                    amount: 120,
                  }),
                },
              },
            ],
          },
        },
      ],
    });
    run.mockResolvedValueOnce(
      new ReadableStream({
        start(controller) {
          controller.enqueue(
            new TextEncoder().encode(
              'data: {"choices":[{"delta":{"content":"請確認草稿"}}]}\n\ndata: [DONE]\n\n',
            ),
          );
          controller.close();
        },
      }),
    );
    const res = await post({ text: "幫我記今天午餐 120" });
    const text = await res.text();
    const streamCall = run.mock.calls[1][1] as {
      messages: { role: string; content?: string }[];
    };
    const tool = streamCall.messages.find((row) => row.role === "tool");
    expect(tool?.content).toBeTruthy();
    const toolBody = JSON.parse(String(tool?.content)) as {
      draft?: { choices?: unknown; fields?: unknown; missing?: unknown };
    };
    expect(toolBody.draft?.choices).toBeUndefined();
    expect(toolBody.draft?.fields).toEqual({ amount: 120, tank_name: "現金" });
    expect(toolBody.draft?.missing).toEqual([]);
    expect(String(tool?.content)).not.toContain("cash1");
    const contextLine = text
      .split("\n")
      .find((line) => line.startsWith("data: ") && line.includes('"context"'));
    expect(contextLine).toBeTruthy();
    const payload = JSON.parse(String(contextLine).slice(6)) as {
      context?: {
        draft?: { choices?: { tank?: Array<{ id: string }> } };
      };
    };
    expect(payload.context?.draft?.choices?.tank?.map((row) => row.id)).toEqual(
      ["cash1", "bank1"],
    );
  });
});

describe("POST /api/chat image analysis (157-chat-image-analysis)", () => {
  const validDataUrl =
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";

  it("rejects both empty text and missing image with 400 before calling AI", async () => {
    const res = await post({ text: "   " });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({
      error: "請輸入內容或附上圖片",
      code: "chat_input_required",
    });
    expect(run).not.toHaveBeenCalled();
  });

  it("rejects unsupported MIME, corrupt base64, and oversized images with 400 before calling AI", async () => {
    const badMime = await post({
      text: "看圖",
      image: { dataUrl: "data:image/gif;base64,AAAA" },
    });
    expect(badMime.status).toBe(400);
    expect(await badMime.json()).toEqual({
      error: "僅支援 JPEG、PNG 或 WebP 圖片",
    });

    const badB64 = await post({
      text: "看圖",
      image: { dataUrl: "data:image/png;base64,!!!" },
    });
    expect(badB64.status).toBe(400);
    expect(await badB64.json()).toEqual({ error: "圖片資料無效" });

    const huge = "A".repeat((1_572_864 / 3) * 4 + 4);
    const overSize = await post({
      text: "看圖",
      image: { dataUrl: `data:image/jpeg;base64,${huge}` },
    });
    expect(overSize.status).toBe(400);
    expect(await overSize.json()).toEqual({
      error: "圖片超過大小上限（1.5 MB），請壓縮後重試",
    });

    expect(run).not.toHaveBeenCalled();
  });

  it("sends multimodal content with DEFAULT_IMAGE_PROMPT on image-only upload and uses single-call fast path", async () => {
    run.mockReset();
    run.mockResolvedValueOnce({
      choices: [{ message: { content: "這是 250 元的咖啡收據" } }],
    });

    const res = await post(
      {
        text: "",
        image: { dataUrl: validDataUrl },
      },
      { "Accept-Language": "zh-TW" },
    );
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).toContain("這是 250 元的咖啡收據");
    expect(text).toContain("[DONE]");
    // Single-call fast path: no second multimodal AI invocation
    expect(run).toHaveBeenCalledTimes(1);
    expect(writes.proposeFinanceEvent).not.toHaveBeenCalled();

    const firstMessages = (
      run.mock.calls[0][1] as {
        messages: { role: string; content: unknown }[];
      }
    ).messages;
    const userMsg = firstMessages[firstMessages.length - 1];
    expect(userMsg.role).toBe("user");
    expect(Array.isArray(userMsg.content)).toBe(true);
    const parts = userMsg.content as Array<{
      type: string;
      text?: string;
      image_url?: { url: string };
    }>;
    expect(parts[0]?.type).toBe("text");
    expect(parts[0]?.text).toContain("財務資訊");
    expect(parts[1]).toEqual({
      type: "image_url",
      image_url: { url: validDataUrl },
    });
  });

  it("proposes a draft on image + write intent without writing finance tables", async () => {
    writes.proposeFinanceEvent.mockResolvedValue({
      ok: true,
      draft: {
        id: "draft-img-1",
        kind: "personal_cash",
        status: "pending",
        expires_at: 1,
        fields: { amount: 250, description: "咖啡" },
        missing: ["category"],
        choices: {},
      },
    });
    run.mockReset();
    run.mockResolvedValueOnce({
      choices: [
        {
          message: {
            content: "",
            tool_calls: [
              {
                id: "c1",
                type: "function",
                function: {
                  name: "propose_finance_event",
                  arguments: JSON.stringify({
                    kind: "personal_cash",
                    amount: 250,
                    description: "咖啡",
                  }),
                },
              },
            ],
          },
        },
      ],
    });
    run.mockResolvedValueOnce(
      new ReadableStream({
        start(controller) {
          controller.enqueue(
            new TextEncoder().encode(
              'data: {"choices":[{"delta":{"content":"請確認草稿卡"}}]}\n\ndata: [DONE]\n\n',
            ),
          );
          controller.close();
        },
      }),
    );

    const res = await post({
      text: "幫我記這筆帳",
      image: { dataUrl: validDataUrl },
    });
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(writes.proposeFinanceEvent).toHaveBeenCalledTimes(1);
    expect(writes.proposeFinanceEvent.mock.calls[0]?.[4]).toBe("幫我記這筆帳");
    expect(text).toContain('"draft"');
    expect(text).toContain("draft-img-1");
  });

  it("blocks propose_finance_event when image is paired with a query question", async () => {
    run.mockReset();
    run.mockResolvedValueOnce({
      choices: [
        {
          message: {
            content: "",
            tool_calls: [
              {
                id: "c1",
                type: "function",
                function: {
                  name: "propose_finance_event",
                  arguments: JSON.stringify({
                    kind: "personal_cash",
                    amount: 250,
                  }),
                },
              },
            ],
          },
        },
      ],
    });
    run.mockResolvedValueOnce(
      new ReadableStream({
        start(controller) {
          controller.enqueue(
            new TextEncoder().encode(
              'data: {"choices":[{"delta":{"content":"這張收據 250 元"}}]}\n\ndata: [DONE]\n\n',
            ),
          );
          controller.close();
        },
      }),
    );

    const res = await post({
      text: "這張收據多少錢？",
      image: { dataUrl: validDataUrl },
    });
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(writes.proposeFinanceEvent).not.toHaveBeenCalled();
    expect(text).not.toContain('"draft"');
  });

  it("blocks spontaneous propose_finance_event on image-only turns", async () => {
    run.mockReset();
    run.mockResolvedValueOnce({
      choices: [
        {
          message: {
            content: "",
            tool_calls: [
              {
                id: "c1",
                type: "function",
                function: {
                  name: "propose_finance_event",
                  arguments: JSON.stringify({
                    kind: "personal_cash",
                    amount: 250,
                  }),
                },
              },
            ],
          },
        },
      ],
    });
    run.mockResolvedValueOnce(
      new ReadableStream({
        start(controller) {
          controller.enqueue(
            new TextEncoder().encode(
              'data: {"choices":[{"delta":{"content":"這張收據摘要"}}]}\n\ndata: [DONE]\n\n',
            ),
          );
          controller.close();
        },
      }),
    );

    const res = await post({
      text: "",
      image: { dataUrl: validDataUrl },
    });
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(writes.proposeFinanceEvent).not.toHaveBeenCalled();
    expect(text).not.toContain('"draft"');
    const streamCall = run.mock.calls[1]?.[1] as {
      messages: { role: string; content?: string }[];
    };
    const toolMsg = streamCall.messages.find((row) => row.role === "tool");
    expect(toolMsg?.content).toBe(
      "This is a read-only query; do not record or propose an entry.",
    );
  });

  it("preserves image summary and triggers writeLike round 2 when user replies 要", async () => {
    writes.proposeFinanceEvent.mockResolvedValue({
      ok: true,
      draft: {
        id: "draft-img-followup",
        kind: "personal_cash",
        status: "pending",
        expires_at: 1,
        fields: { amount: 250, description: "星巴克" },
        missing: ["category"],
        choices: {},
      },
    });
    run.mockReset();
    run.mockResolvedValueOnce({
      choices: [{ message: { content: "我來幫你建立草稿" } }],
    });
    run.mockResolvedValueOnce({
      choices: [
        {
          message: {
            content: "",
            tool_calls: [
              {
                id: "c2",
                type: "function",
                function: {
                  name: "propose_finance_event",
                  arguments: JSON.stringify({
                    kind: "personal_cash",
                    amount: 250,
                    description: "星巴克",
                  }),
                },
              },
            ],
          },
        },
      ],
    });
    run.mockResolvedValueOnce(
      new ReadableStream({
        start(controller) {
          controller.enqueue(
            new TextEncoder().encode(
              'data: {"choices":[{"delta":{"content":"請確認草稿卡"}}]}\n\ndata: [DONE]\n\n',
            ),
          );
          controller.close();
        },
      }),
    );

    const res = await post(
      {
        text: "要",
        prior: [
          {
            role: "user",
            text: "[使用者附上一張圖片]",
            hasImage: true,
          },
          {
            role: "assistant",
            text: "商家：星巴克，日期：2026-12-26，金額：TWD 250。需要幫您建立草稿嗎？",
          },
        ],
      },
      { "Accept-Language": "zh-TW" },
    );
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(run).toHaveBeenCalledTimes(3);
    expect(writes.proposeFinanceEvent).toHaveBeenCalledTimes(1);
    expect(text).toContain("draft-img-followup");

    const firstMessages = (
      run.mock.calls[0][1] as {
        messages: { role: string; content: string }[];
      }
    ).messages;
    expect(firstMessages[2]).toEqual({
      role: "assistant",
      content:
        "圖片摘要：商家：星巴克，日期：2026-12-26，金額：TWD 250。需要幫您建立草稿嗎？",
    });
    expect(firstMessages[0]?.content).toContain("圖片摘要：");
  });

  it("does not trigger writeLike round 2 when user replies 不要 after image summary", async () => {
    run.mockReset();
    run.mockResolvedValueOnce({
      choices: [{ message: { content: "好的，不建立草稿" } }],
    });
    run.mockResolvedValueOnce(
      new ReadableStream({
        start(controller) {
          controller.enqueue(
            new TextEncoder().encode(
              'data: {"choices":[{"delta":{"content":"好的，不建立草稿"}}]}\n\ndata: [DONE]\n\n',
            ),
          );
          controller.close();
        },
      }),
    );

    const res = await post({
      text: "不要",
      prior: [
        {
          role: "user",
          text: "[使用者附上一張圖片]",
          hasImage: true,
        },
        {
          role: "assistant",
          text: "商家：星巴克，金額：TWD 250。需要幫您建立草稿嗎？",
        },
      ],
    });
    expect(res.status).toBe(200);
    await res.text();
    expect(run).toHaveBeenCalledTimes(2);
    expect(writes.proposeFinanceEvent).not.toHaveBeenCalled();
  });

  it("uses Japanese and Korean system prompts and inline notes based on Accept-Language", async () => {
    run.mockReset();
    run.mockResolvedValueOnce({
      choices: [
        {
          message: {
            content: "",
            tool_calls: [
              {
                id: "ja_q1",
                type: "function",
                function: { name: "propose_finance_event", arguments: "{}" },
              },
            ],
          },
        },
      ],
    });
    run.mockResolvedValueOnce(
      new ReadableStream({
        start(controller) {
          controller.enqueue(
            new TextEncoder().encode(
              'data: {"choices":[{"delta":{"content":"ok"}}]}\n\ndata: [DONE]\n\n',
            ),
          );
          controller.close();
        },
      }),
    );
    const jaRes = await post(
      { text: "這個月花多少" },
      { "Accept-Language": "ja-JP,ja;q=0.9" },
    );
    expect(jaRes.status).toBe(200);
    await jaRes.text();
    expect(sent()[0]?.content).toContain("必ず日本語で回答してください");
    const jaFinalMsgs = (
      run.mock.calls[1][1] as { messages: { role: string; content: string }[] }
    ).messages;
    expect(
      jaFinalMsgs.some(
        (m) =>
          m.role === "tool" &&
          m.content.includes("これは読み取り専用の質問です"),
      ),
    ).toBe(true);
    expect(jaFinalMsgs[jaFinalMsgs.length - 1]?.content).toContain(
      "このターンでは確認待ちの下書きは作成されていません",
    );

    run.mockReset();
    run.mockResolvedValueOnce({
      choices: [{ message: { content: "" } }],
    });
    run.mockResolvedValueOnce({
      choices: [{ message: { content: "" } }],
    });
    run.mockResolvedValueOnce(
      new ReadableStream({
        start(controller) {
          controller.enqueue(
            new TextEncoder().encode(
              'data: {"choices":[{"delta":{"content":"ok"}}]}\n\ndata: [DONE]\n\n',
            ),
          );
          controller.close();
        },
      }),
    );
    const koRes = await post(
      { text: "記錄 午餐 120 現金" },
      { "Accept-Language": "ko-KR,ko;q=0.9" },
    );
    expect(koRes.status).toBe(200);
    await koRes.text();
    expect(sent()[0]?.content).toContain("반드시 한국어로 답변하세요");
    const koRetryMsgs = (
      run.mock.calls[1][1] as { messages: { role: string; content: string }[] }
    ).messages;
    expect(
      koRetryMsgs.some(
        (m) =>
          m.role === "system" &&
          m.content.includes(
            "사용자가 기록을 원합니다. propose_finance_event를 호출하세요.",
          ),
      ),
    ).toBe(true);
    const koFinalMsgs = (
      run.mock.calls[2][1] as { messages: { role: string; content: string }[] }
    ).messages;
    expect(koFinalMsgs[koFinalMsgs.length - 1]?.content).toContain(
      "이번 턴에는 확인 대기 초안이 생성되지 않았습니다",
    );
  });

  it("strips Base64 image_url from Round 2 and final stream calls when Round 1 processed the image", async () => {
    const imgUrl =
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
    run.mockReset();
    run.mockResolvedValueOnce({
      choices: [
        {
          message: {
            content: "I see a Starbucks receipt for 150.",
            tool_calls: [
              {
                id: "c1",
                type: "function",
                function: { name: "list_chat_catalog", arguments: "{}" },
              },
            ],
          },
        },
      ],
    });
    run.mockResolvedValueOnce({
      choices: [{ message: { content: "No draft needed." } }],
    });
    run.mockResolvedValueOnce(
      new ReadableStream({
        start(controller) {
          controller.enqueue(
            new TextEncoder().encode(
              'data: {"choices":[{"delta":{"content":"done"}}]}\n\ndata: [DONE]\n\n',
            ),
          );
          controller.close();
        },
      }),
    );

    const res = await post(
      {
        text: "Record this lunch 150",
        image: { dataUrl: imgUrl },
      },
      { "Accept-Language": "en" },
    );
    expect(res.status).toBe(200);
    await res.text();
    expect(run).toHaveBeenCalledTimes(3);
    expect(JSON.stringify(run.mock.calls[0][1])).toContain(imgUrl);
    expect(JSON.stringify(run.mock.calls[1][1])).not.toContain("data:image/");
    expect(JSON.stringify(run.mock.calls[2][1])).not.toContain("data:image/");
  });

  it("keeps image for Round 2 when Round 1 returned no tool calls and empty text, then strips for final stream", async () => {
    const imgUrl =
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
    run.mockReset();
    run.mockResolvedValueOnce({
      choices: [{ message: { content: "" } }],
    });
    run.mockResolvedValueOnce({
      choices: [{ message: { content: "Still checking." } }],
    });
    run.mockResolvedValueOnce(
      new ReadableStream({
        start(controller) {
          controller.enqueue(
            new TextEncoder().encode(
              'data: {"choices":[{"delta":{"content":"done"}}]}\n\ndata: [DONE]\n\n',
            ),
          );
          controller.close();
        },
      }),
    );

    const res = await post(
      {
        text: "Record this lunch 150",
        image: { dataUrl: imgUrl },
      },
      { "Accept-Language": "en" },
    );
    expect(res.status).toBe(200);
    await res.text();
    expect(run).toHaveBeenCalledTimes(3);
    expect(JSON.stringify(run.mock.calls[0][1])).toContain(imgUrl);
    expect(JSON.stringify(run.mock.calls[1][1])).toContain(imgUrl);
    expect(JSON.stringify(run.mock.calls[2][1])).not.toContain("data:image/");
  });

  it("keeps image_url for Round 2 when Round 1 returned empty content with a tool call, then strips after Round 2 text", async () => {
    const imgUrl =
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
    run.mockReset();
    run.mockResolvedValueOnce({
      choices: [
        {
          message: {
            content: "",
            tool_calls: [
              {
                id: "c1",
                type: "function",
                function: { name: "list_chat_catalog", arguments: "{}" },
              },
            ],
          },
        },
      ],
    });
    run.mockResolvedValueOnce({
      choices: [{ message: { content: "Receipt shows lunch 150 TWD." } }],
    });
    run.mockResolvedValueOnce(
      new ReadableStream({
        start(controller) {
          controller.enqueue(
            new TextEncoder().encode(
              'data: {"choices":[{"delta":{"content":"done"}}]}\n\ndata: [DONE]\n\n',
            ),
          );
          controller.close();
        },
      }),
    );

    const res = await post(
      {
        text: "Record this lunch 150",
        image: { dataUrl: imgUrl },
      },
      { "Accept-Language": "en" },
    );
    expect(res.status).toBe(200);
    await res.text();
    expect(run).toHaveBeenCalledTimes(3);
    expect(JSON.stringify(run.mock.calls[0][1])).toContain(imgUrl);
    expect(JSON.stringify(run.mock.calls[1][1])).toContain(imgUrl);
    expect(JSON.stringify(run.mock.calls[2][1])).not.toContain("data:image/");
  });

  it("preserves image_url for final stream on multi-turn chat when prior has assistant text but current-turn Round 1/2 returned empty content", async () => {
    const imgUrl =
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
    run.mockReset();
    run.mockResolvedValueOnce({
      choices: [
        {
          message: {
            content: "",
            tool_calls: [
              {
                id: "c1",
                type: "function",
                function: { name: "list_chat_catalog", arguments: "{}" },
              },
            ],
          },
        },
      ],
    });
    run.mockResolvedValueOnce({
      choices: [{ message: { content: "" } }],
    });
    run.mockResolvedValueOnce(
      new ReadableStream({
        start(controller) {
          controller.enqueue(
            new TextEncoder().encode(
              'data: {"choices":[{"delta":{"content":"done"}}]}\n\ndata: [DONE]\n\n',
            ),
          );
          controller.close();
        },
      }),
    );

    const res = await post(
      {
        text: "Record this lunch 150",
        image: { dataUrl: imgUrl },
        prior: [
          { role: "user", text: "Hi" },
          { role: "assistant", text: "Hello! How can I help?" },
        ],
      },
      { "Accept-Language": "en" },
    );
    expect(res.status).toBe(200);
    await res.text();
    expect(run).toHaveBeenCalledTimes(3);
    expect(JSON.stringify(run.mock.calls[0][1])).toContain(imgUrl);
    expect(JSON.stringify(run.mock.calls[1][1])).toContain(imgUrl);
    expect(JSON.stringify(run.mock.calls[2][1])).toContain(imgUrl);
  });
});

describe("POST /api/chat model fallback & env overrides (172-chat-model-profile-fallback)", () => {
  const validDataUrl =
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";

  it("falls back to DEFAULT_CHAT_MODEL_FALLBACK_TEXT on text-only Round 1 primary failure without chat_template_kwargs", async () => {
    run.mockReset();
    run.mockRejectedValueOnce(new Error("upstream 503"));
    run.mockResolvedValueOnce({
      choices: [{ message: { content: "fallback text ok" } }],
    });

    const res = await post({ text: "餘額?" });
    expect(res.status).toBe(200);
    const body = await res.text();
    expect(body).toContain("fallback text ok");
    expect(body).toContain("[DONE]");

    expect(run).toHaveBeenCalledTimes(2);
    expect(run.mock.calls[0]?.[0]).toBe(DEFAULT_CHAT_MODEL_PRIMARY);
    expect(run.mock.calls[0]?.[1]).toHaveProperty("chat_template_kwargs");
    expect(run.mock.calls[1]?.[0]).toBe(DEFAULT_CHAT_MODEL_FALLBACK_TEXT);
    expect(run.mock.calls[1]?.[1]).not.toHaveProperty("chat_template_kwargs");
  });

  it("falls back to DEFAULT_CHAT_MODEL_FALLBACK_VISION on image-attached Round 1 primary failure without chat_template_kwargs", async () => {
    run.mockReset();
    run.mockRejectedValueOnce(new Error("upstream timeout"));
    run.mockResolvedValueOnce({
      choices: [{ message: { content: "vision fallback ok" } }],
    });

    const res = await post({
      text: "",
      image: { dataUrl: validDataUrl },
    });
    expect(res.status).toBe(200);
    const body = await res.text();
    expect(body).toContain("vision fallback ok");
    expect(body).toContain("[DONE]");

    expect(run).toHaveBeenCalledTimes(2);
    expect(run.mock.calls[0]?.[0]).toBe(DEFAULT_CHAT_MODEL_PRIMARY);
    expect(run.mock.calls[1]?.[0]).toBe(DEFAULT_CHAT_MODEL_FALLBACK_VISION);
    expect(run.mock.calls[1]?.[1]).not.toHaveProperty("chat_template_kwargs");
  });

  it("falls back to DEFAULT_CHAT_MODEL_FALLBACK_TEXT on final streaming call after image was stripped", async () => {
    run.mockReset();
    run.mockResolvedValueOnce({
      choices: [
        {
          message: {
            content: "Receipt shows lunch 150 TWD.",
            tool_calls: [
              {
                id: "c1",
                type: "function",
                function: { name: "list_chat_catalog", arguments: "{}" },
              },
            ],
          },
        },
      ],
    });
    run.mockRejectedValueOnce(new Error("stream primary 502"));
    run.mockResolvedValueOnce(
      new ReadableStream({
        start(controller) {
          controller.enqueue(
            new TextEncoder().encode(
              'data: {"choices":[{"delta":{"content":"stream recovered"}}]}\n\ndata: [DONE]\n\n',
            ),
          );
          controller.close();
        },
      }),
    );

    const res = await post(
      {
        text: "這張收據多少錢？",
        image: { dataUrl: validDataUrl },
      },
      { "Accept-Language": "zh-TW" },
    );
    expect(res.status).toBe(200);
    const body = await res.text();
    expect(body).toContain("stream recovered");
    expect(run).toHaveBeenCalledTimes(3);
    expect(run.mock.calls[0]?.[0]).toBe(DEFAULT_CHAT_MODEL_PRIMARY);
    expect(run.mock.calls[1]?.[0]).toBe(DEFAULT_CHAT_MODEL_PRIMARY);
    expect(run.mock.calls[2]?.[0]).toBe(DEFAULT_CHAT_MODEL_FALLBACK_TEXT);
    expect(run.mock.calls[2]?.[1]).not.toHaveProperty("chat_template_kwargs");
    expect(JSON.stringify(run.mock.calls[2]?.[1])).not.toContain("data:image/");
  });

  it("returns HTTP 500 chat_model_error when both primary and fallback fail", async () => {
    run.mockReset();
    run.mockRejectedValueOnce(new Error("primary 503"));
    run.mockRejectedValueOnce(new Error("fallback 500"));

    const res = await post({ text: "餘額?" });
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({
      error: "fallback 500",
      code: "chat_model_error",
    });
    expect(run).toHaveBeenCalledTimes(2);
  });

  it("respects CHAT_MODEL_PRIMARY, CHAT_MODEL_FALLBACK_TEXT, and CHAT_MODEL_FALLBACK_VISION env overrides", async () => {
    const customEnv = {
      CHAT_MODEL_PRIMARY: "  @cf/custom/primary  ",
      CHAT_MODEL_FALLBACK_TEXT: "  @cf/custom/text-fb  ",
      CHAT_MODEL_FALLBACK_VISION: "  @cf/custom/vision-fb  ",
    };

    run.mockReset();
    run.mockRejectedValueOnce(new Error("primary down"));
    run.mockResolvedValueOnce({
      choices: [{ message: { content: "custom text fb" } }],
    });
    const textRes = await post({ text: "餘額?" }, undefined, customEnv);
    expect(textRes.status).toBe(200);
    expect(run.mock.calls[0]?.[0]).toBe("@cf/custom/primary");
    expect(run.mock.calls[1]?.[0]).toBe("@cf/custom/text-fb");
    expect(run.mock.calls[0]?.[1]).not.toHaveProperty("chat_template_kwargs");

    run.mockReset();
    run.mockRejectedValueOnce(new Error("primary down"));
    run.mockResolvedValueOnce({
      choices: [{ message: { content: "custom vision fb" } }],
    });
    const imgRes = await post(
      { text: "", image: { dataUrl: validDataUrl } },
      undefined,
      customEnv,
    );
    expect(imgRes.status).toBe(200);
    expect(run.mock.calls[0]?.[0]).toBe("@cf/custom/primary");
    expect(run.mock.calls[1]?.[0]).toBe("@cf/custom/vision-fb");
  });
});
