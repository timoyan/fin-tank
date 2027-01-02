/** @vitest-environment node */
import { describe, expect, it } from "vitest";
import type { ChatReadWidget } from "#fn/chatReads/widgets";
import { streamChatSseResponse } from "#fn/chatTurn";

const widget: ChatReadWidget = {
  kind: "month_cashflow_summary",
  month: "2026-01",
  income_twd: 1,
  expense_twd: 2,
  net_twd: -1,
  top_categories: [],
};

async function readPreamble(res: Response): Promise<unknown> {
  const text = await new Response(res.body).text();
  const line = text.split("\n").find((l) => l.startsWith("data:"));
  if (!line) throw new Error("missing preamble data line");
  const json = JSON.parse(line.slice(5).trim()) as {
    choices: unknown[];
    context: unknown;
  };
  expect(json.choices).toEqual([]);
  return json.context;
}

describe("streamChatSseResponse widgets preamble", () => {
  it("keeps raw tool array when no draft and no widgets", async () => {
    const stream = new ReadableStream({
      start(c) {
        c.enqueue(new TextEncoder().encode("data: [DONE]\n\n"));
        c.close();
      },
    });
    const ctx = await readPreamble(
      streamChatSseResponse(
        stream,
        [{ role: "tool", tool_call_id: "1", content: '{"ok":true}' }],
        null,
        [],
      ),
    );
    expect(ctx).toEqual([{ ok: true }]);
  });

  it("wraps tools and widgets when widgets present without draft", async () => {
    const stream = new ReadableStream({
      start(c) {
        c.close();
      },
    });
    const ctx = (await readPreamble(
      streamChatSseResponse(stream, [], null, [widget]),
    )) as { tools: unknown[]; widgets: unknown[]; draft?: unknown };
    expect(ctx.tools).toEqual([]);
    expect(ctx.widgets).toHaveLength(1);
    expect(ctx.draft).toBeUndefined();
  });

  it("includes draft and widgets together", async () => {
    const stream = new ReadableStream({
      start(c) {
        c.close();
      },
    });
    const draft = {
      id: "d1",
      kind: "personal_cash" as const,
      status: "pending" as const,
      expires_at: 1,
      fields: {},
      missing: [] as string[],
      choices: {} as Record<string, Array<{ id: string; name: string }>>,
    };
    const ctx = (await readPreamble(
      streamChatSseResponse(stream, [], draft, [widget]),
    )) as { draft: unknown; widgets: unknown[] };
    expect(ctx.draft).toEqual(draft);
    expect(ctx.widgets).toHaveLength(1);
  });
});
