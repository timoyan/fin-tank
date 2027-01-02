import { describe, expect, it } from "vitest";
import {
  appendTurns,
  CHAT_PANEL_DEFAULT_SIZE,
  contextOf,
  dropEmptyAssistant,
  extractVerifiedTxIds,
  findRegeneratableTarget,
  foldChunk,
  keepLatestContext,
  looksLikeMarkdown,
  MAX_VERIFIED_TX_IDS,
  markLastPartial,
  maximizedChatPanelSize,
  parseTurns,
  parseVerifiedPersonalTxId,
  priorPayload,
  resizeFromCorner,
  serializeTurns,
  setLastContext,
  setLastText,
  showMarkdown,
  splitSse,
  stickToBottom,
  type Turn,
  threadKey,
  widgetsFromContext,
} from "./AiStreamPractice";

describe("chat thread", () => {
  const q1: Turn = { role: "user", text: "Q1" };
  const a1: Turn = { role: "assistant", text: "A1" };

  it("keeps the first turn when a second question is added", () => {
    const first = appendTurns([], q1, a1);
    const second = appendTurns(first, { role: "user", text: "Q2" });
    expect(second.map((t) => t.text)).toEqual(["Q1", "A1", "Q2"]);
  });

  it("round-trips through storage", () => {
    const turns = appendTurns([], q1, a1);
    expect(parseTurns(serializeTurns(turns))).toEqual(turns);
  });

  it("drops the oldest turns past 20", () => {
    const many: Turn[] = Array.from({ length: 25 }, (_, i) => ({
      role: "user",
      text: `t${i}`,
    }));
    const capped = appendTurns([], ...many);
    expect(capped).toHaveLength(20);
    expect(capped[0].text).toBe("t5");
    expect(capped[19].text).toBe("t24");
  });

  it("starts the capped window on a user turn", () => {
    const alt: Turn[] = Array.from({ length: 21 }, (_, i) => ({
      role: i % 2 === 0 ? "user" : "assistant",
      text: `t${i}`,
    }));
    const capped = appendTurns([], ...alt);
    expect(capped[0]).toMatchObject({ role: "user", text: "t2" });
    expect(capped).toHaveLength(19);
    expect(appendTurns([], a1)).toEqual([]);
  });

  it("does not restore an empty assistant turn", () => {
    const raw = JSON.stringify([q1, { role: "assistant", text: "" }]);
    const restored = parseTurns(raw);
    expect(restored).toHaveLength(1);
    expect(restored[0]).toMatchObject({ role: "user", text: "Q1" });
    expect(restored[0]?.id).toEqual(expect.any(String));
  });

  it("keeps a stored turn id and fills one when older storage has none", () => {
    const kept = parseTurns(
      JSON.stringify([{ id: "turn-keep", role: "user", text: "Q1" }]),
    );
    expect(kept[0]?.id).toBe("turn-keep");
    const filled = parseTurns(JSON.stringify([{ role: "user", text: "Q1" }]));
    expect(filled[0]?.id).toEqual(expect.any(String));
    expect(filled[0]?.id).not.toBe("");
    const again = parseTurns(serializeTurns(filled));
    expect(again[0]?.id).toBe(filled[0]?.id);
  });

  it("stream updates touch only the last turn", () => {
    const turns = appendTurns([], q1, a1, q1, { role: "assistant", text: "" });
    const next = setLastText(turns, "A2");
    expect(next.slice(0, 3)).toEqual(turns.slice(0, 3));
    expect(next[3].text).toBe("A2");
  });

  it("a failure with no tokens drops only the empty assistant turn", () => {
    const pending = appendTurns([], q1, a1, q1, {
      role: "assistant",
      text: "",
    });
    expect(dropEmptyAssistant(pending).map((turn) => turn.text)).toEqual([
      "Q1",
      "A1",
      "Q1",
    ]);
    expect(dropEmptyAssistant(pending).every((turn) => turn.id)).toBe(true);
    expect(dropEmptyAssistant([q1, a1])).toEqual([q1, a1]);
  });

  it("sends only finished, non-empty turns as prior", () => {
    const prev: Turn[] = [q1, a1, { role: "user", text: "Q2" }];
    const pending: Turn[] = [...prev, { role: "assistant", text: "" }];
    expect(priorPayload(prev)).toEqual(prev);
    expect(priorPayload(pending)).toEqual(prev);
    expect(priorPayload([q1, a1]).map((t) => t.text)).not.toContain("Q3");
  });

  it("leaves a partial assistant out of prior and keeps its neighbors", () => {
    const partial: Turn = { role: "assistant", text: "cut", partial: true };
    const turns: Turn[] = [q1, a1, { role: "user", text: "Q2" }, partial];
    expect(priorPayload(turns)).toEqual([q1, a1, { role: "user", text: "Q2" }]);
  });

  it("marks only the last non-empty assistant partial, text kept", () => {
    const turns: Turn[] = [q1, { role: "assistant", text: "half" }];
    const marked = markLastPartial(turns);
    expect(marked[1]).toEqual({
      role: "assistant",
      text: "half",
      partial: true,
    });
    const empty: Turn[] = [q1, { role: "assistant", text: "" }];
    expect(markLastPartial(empty)).toBe(empty);
    expect(markLastPartial([q1])).toEqual([q1]);
  });

  it("round-trips partial true", () => {
    const turns: Turn[] = [
      q1,
      { role: "assistant", text: "half", partial: true },
    ];
    const restored = parseTurns(serializeTurns(turns));
    expect(
      restored.map(({ role, text, partial }) => ({ role, text, partial })),
    ).toEqual(turns);
    expect(
      restored.every((turn) => typeof turn.id === "string" && turn.id),
    ).toBe(true);
  });

  it("keeps context on prior and storage, not as reply text", () => {
    const ctx = JSON.stringify([
      { ledgers: [{ name: "東京", start_date: "2026-03-01" }] },
    ]);
    const withCtx: Turn[] = [
      q1,
      { role: "assistant", text: "這幾本", context: ctx },
    ];
    expect(priorPayload(withCtx)).toEqual(withCtx);
    const restoredCtx = parseTurns(serializeTurns(withCtx));
    expect(
      restoredCtx.map(({ role, text, context }) => ({ role, text, context })),
    ).toEqual(withCtx);
    expect(
      contextOf(JSON.stringify({ choices: [], context: JSON.parse(ctx) })),
    ).toBe(ctx);
    expect(
      contextOf(
        JSON.stringify({
          choices: [{ delta: { content: "hi" } }],
          context: [{ name: "x" }],
        }),
      ),
    ).toBeUndefined();
    expect(
      setLastContext([q1, { role: "assistant", text: "" }], ctx)[1],
    ).toEqual({ role: "assistant", text: "", context: ctx });
  });

  it("keeps context across setLastText and drops older or partial context", () => {
    const older: Turn = { role: "assistant", text: "舊", context: "old" };
    const latest: Turn = { role: "assistant", text: "", context: "new" };
    const turns: Turn[] = [q1, older, { role: "user", text: "Q2" }, latest];
    expect(setLastText(turns, "新")[3]).toEqual({
      role: "assistant",
      text: "新",
      context: "new",
    });
    const started = setLastContext(turns, "newer");
    expect(started[1].context).toBe("old");
    expect(started[3].context).toBe("newer");
    expect(dropEmptyAssistant(started)[1].context).toBe("old");
    expect(priorPayload(dropEmptyAssistant(started))).toEqual([
      q1,
      older,
      { role: "user", text: "Q2" },
    ]);
    expect(
      priorPayload([
        q1,
        older,
        { role: "user", text: "Q2" },
        { role: "assistant", text: "新", context: "newer" },
      ]),
    ).toEqual([
      q1,
      { role: "assistant", text: "舊" },
      { role: "user", text: "Q2" },
      { role: "assistant", text: "新", context: "newer" },
    ]);
    const partial = markLastPartial([
      q1,
      older,
      { role: "user", text: "Q2" },
      { role: "assistant", text: "半", context: "new" },
    ]);
    expect(priorPayload(partial)).toEqual([
      q1,
      { role: "assistant", text: "舊" },
      { role: "user", text: "Q2" },
    ]);
    expect(parseTurns(serializeTurns(turns))[1]).toMatchObject({
      role: "assistant",
      text: "舊",
    });
  });

  it("detects markdown but not a plain sentence", () => {
    expect(looksLikeMarkdown("這個月支出 12000")).toBe(false);
    expect(looksLikeMarkdown("總共 **12000** 元")).toBe(true);
    expect(looksLikeMarkdown("看這個：\n```\ncode\n```")).toBe(true);
    expect(looksLikeMarkdown("- 餐飲 500")).toBe(true);
    expect(looksLikeMarkdown("1. 餐飲 500")).toBe(true);
    expect(looksLikeMarkdown("## 本月")).toBe(true);
    expect(looksLikeMarkdown("用 `get_month_stats` 查")).toBe(true);
    expect(looksLikeMarkdown("總共 __12000__ 元")).toBe(true);
    expect(looksLikeMarkdown("~~錯的~~ 對的")).toBe(true);
    expect(looksLikeMarkdown("上面\n---\n下面")).toBe(true);
    expect(looksLikeMarkdown("| 月 | 支出 |")).toBe(true);
  });

  it("holds markdown back while streaming", () => {
    expect(showMarkdown("總共 **12000** 元", true)).toBe(false);
    expect(showMarkdown("總共 **12000** 元", false)).toBe(true);
  });

  it("keys the thread per user, never the bare key", () => {
    expect(threadKey("u1")).not.toBe(threadKey("u2"));
    expect(threadKey("u1")).not.toBe("ft-chat-thread");
    expect(threadKey("u2")).not.toBe("ft-chat-thread");
  });

  it("reads bad JSON as an empty list", () => {
    expect(parseTurns("{not json")).toEqual([]);
    expect(parseTurns('{"a":1}')).toEqual([]);
    expect(parseTurns(null)).toEqual([]);
  });
});

describe("stickToBottom", () => {
  it("follows when the reader is near the end and holds when they scrolled up", () => {
    expect(
      stickToBottom({ scrollHeight: 800, scrollTop: 760, clientHeight: 40 }),
    ).toBe(true);
    expect(
      stickToBottom({ scrollHeight: 800, scrollTop: 100, clientHeight: 40 }),
    ).toBe(false);
  });
});

describe("resizeFromCorner", () => {
  const bounds = { minW: 280, minH: 240, maxW: 800, maxH: 700 };
  const start = { x: 100, y: 100, w: 400, h: 480 };

  it("grows up-left and shrinks down-right, then stops at the bounds", () => {
    expect(resizeFromCorner(start, { x: 60, y: 40 }, bounds)).toEqual({
      w: 440,
      h: 540,
    });
    expect(resizeFromCorner(start, { x: 400, y: 400 }, bounds)).toEqual({
      w: 280,
      h: 240,
    });
  });
});

describe("chat panel size", () => {
  it("keeps the default panel at 400 by 480", () => {
    expect(CHAT_PANEL_DEFAULT_SIZE).toEqual({ w: 400, h: 480 });
  });

  it("maximizes within the available viewport margins", () => {
    expect(maximizedChatPanelSize({ width: 1280, height: 800 })).toEqual({
      w: 1248,
      h: 680,
    });
  });

  it("stays within a viewport smaller than the default panel", () => {
    expect(maximizedChatPanelSize({ width: 320, height: 480 })).toEqual({
      w: 288,
      h: 360,
    });
  });
});

describe("SSE fold", () => {
  it("keeps a data line split across chunks", () => {
    const first = splitSse('data: {"resp');
    expect(first.data).toEqual([]);
    const second = splitSse(`${first.rest}onse":"hi"}\n`);
    expect(second.data).toEqual(['{"response":"hi"}']);
  });

  it("appends deltas and replaces cumulative snapshots", () => {
    const a = foldChunk("", '{"response":"He"}', "unknown");
    const b = foldChunk(a.text, '{"response":"llo"}', a.mode);
    expect(b).toMatchObject({ text: "Hello", mode: "delta", done: false });
    const c = foldChunk("", '{"response":"He"}', "unknown");
    const d = foldChunk(c.text, '{"response":"Hello"}', c.mode);
    expect(d).toMatchObject({ text: "Hello", mode: "full", done: false });
    expect(foldChunk(d.text, "[DONE]", d.mode).done).toBe(true);
    const role = foldChunk(
      "",
      '{"choices":[{"delta":{"role":"assistant"}}]}',
      "unknown",
    );
    const he = foldChunk(
      role.text,
      '{"choices":[{"delta":{"content":"He"}}]}',
      role.mode,
    );
    const hello = foldChunk(
      he.text,
      '{"choices":[{"delta":{"content":"llo"}}]}',
      he.mode,
    );
    expect(hello).toMatchObject({ text: "Hello", mode: "delta", done: false });
  });
});

describe("verified ?tx= allowlist helpers (143-chat-ai-enhancements)", () => {
  it("extracts up to 30 unique IDs from items and largest arrays", () => {
    const many = Array.from({ length: 35 }, (_, i) => ({ id: `tx-${i}` }));
    const raw = JSON.stringify({
      items: [{ id: "tx-0" }, { id: "  tx-1  " }, { id: "" }],
      largest: many,
    });
    const ids = extractVerifiedTxIds(raw);
    expect(ids).toHaveLength(MAX_VERIFIED_TX_IDS);
    expect(ids[0]).toBe("tx-0");
    expect(ids[1]).toBe("tx-1");
    expect(extractVerifiedTxIds("not-json")).toEqual([]);
  });

  it("validates relative and same-origin /personal?tx= links strictly", () => {
    const verified = new Set(["tx-1", "tx/special"]);
    expect(parseVerifiedPersonalTxId("/personal?tx=tx-1", verified)).toBe(
      "tx-1",
    );
    expect(
      parseVerifiedPersonalTxId("/personal?tx=tx%2Fspecial", verified),
    ).toBe("tx/special");
    expect(
      parseVerifiedPersonalTxId("/personal?tx=tx-evil", verified),
    ).toBeNull();
    expect(
      parseVerifiedPersonalTxId(
        "https://evil.example/personal?tx=tx-1",
        verified,
      ),
    ).toBeNull();
    expect(
      parseVerifiedPersonalTxId("//evil.example/personal?tx=tx-1", verified),
    ).toBeNull();
    expect(
      parseVerifiedPersonalTxId("javascript:alert(1)", verified),
    ).toBeNull();
  });

  it("preserves verifiedTxIds on older assistant turns across keepLatestContext and parseTurns", () => {
    const turns: Turn[] = [
      { role: "user", text: "Q1" },
      {
        role: "assistant",
        text: "A1",
        context: JSON.stringify({ items: [{ id: "tx-old" }] }),
        verifiedTxIds: ["tx-old"],
      },
      { role: "user", text: "Q2" },
      {
        role: "assistant",
        text: "A2",
        context: JSON.stringify({ items: [{ id: "tx-new" }] }),
        verifiedTxIds: ["tx-new"],
      },
    ];
    const trimmed = keepLatestContext(turns);
    expect(trimmed[1]?.context).toBeUndefined();
    expect(trimmed[1]?.verifiedTxIds).toEqual(["tx-old"]);
    expect(trimmed[3]?.context).toBeDefined();
    expect(trimmed[3]?.verifiedTxIds).toEqual(["tx-new"]);

    const roundTripped = parseTurns(serializeTurns(turns));
    expect(roundTripped[1]?.verifiedTxIds).toEqual(["tx-old"]);
    expect(roundTripped[3]?.verifiedTxIds).toEqual(["tx-new"]);
  });
});

describe("turn image metadata helpers (157-chat-image-analysis)", () => {
  const preview = "data:image/webp;base64,UklGRh4AAABXRUJQ";

  it("strips imagePreviewUrl in serializeTurns while preserving hasImage on user turns", () => {
    const turns: Turn[] = [
      {
        role: "user",
        text: "這張收據多少錢？",
        hasImage: true,
        imagePreviewUrl: preview,
      },
      { role: "assistant", text: "總計 250 元" },
    ];
    const serialized = serializeTurns(turns);
    expect(serialized).not.toContain("imagePreviewUrl");
    expect(serialized).not.toContain("data:image/");
    const restored = parseTurns(serialized);
    expect(restored[0]).toMatchObject({
      role: "user",
      text: "這張收據多少錢？",
      hasImage: true,
    });
    expect(restored[0]?.imagePreviewUrl).toBeUndefined();
  });

  it("ignores unexpected imagePreviewUrl in storage and allows empty text on user turns with hasImage", () => {
    const raw = JSON.stringify([
      {
        role: "user",
        text: "",
        hasImage: true,
        imagePreviewUrl: preview,
      },
      {
        role: "assistant",
        text: "已辨識收據",
        hasImage: true,
        imagePreviewUrl: preview,
      },
    ]);
    const restored = parseTurns(raw);
    expect(restored).toHaveLength(2);
    expect(restored[0]).toMatchObject({
      role: "user",
      text: "",
      hasImage: true,
    });
    expect(restored[0]?.imagePreviewUrl).toBeUndefined();
    expect(restored[1]?.hasImage).toBeUndefined();
    expect(restored[1]?.imagePreviewUrl).toBeUndefined();
  });

  it("strips imagePreviewUrl in priorPayload and synthesizes placeholder for image-only user turns", () => {
    const turns: Turn[] = [
      {
        role: "user",
        text: "",
        hasImage: true,
        imagePreviewUrl: preview,
      },
      { role: "assistant", text: "這是一張 120 元的午餐收據" },
      {
        role: "user",
        text: "幫我分類",
        hasImage: true,
        imagePreviewUrl: preview,
      },
    ];
    const payload = priorPayload(turns);
    expect(payload).toEqual([
      { role: "user", text: "[使用者附上一張圖片]", hasImage: true },
      { role: "assistant", text: "這是一張 120 元的午餐收據" },
      { role: "user", text: "幫我分類", hasImage: true },
    ]);
    expect(JSON.stringify(payload)).not.toContain("imagePreviewUrl");
  });
});

describe("read widgets (175-chat-read-widgets)", () => {
  const sampleWidget = {
    kind: "month_cashflow_summary" as const,
    month: "2026-01",
    income_twd: 1,
    expense_twd: 2,
    net_twd: -1,
    top_categories: [] as {
      name: string;
      amount_twd: number;
      share_pct: number;
    }[],
  };

  it("widgetsFromContext reads widgets from context object", () => {
    const ctx = JSON.stringify({ tools: [], widgets: [sampleWidget] });
    expect(widgetsFromContext(ctx)?.[0]?.kind).toBe("month_cashflow_summary");
  });

  it("setLastContext persists widgets on the latest assistant turn", () => {
    const turns: Turn[] = [
      { role: "user", text: "Q" },
      { role: "assistant", text: "" },
    ];
    const ctx = JSON.stringify({ tools: [{}], widgets: [sampleWidget] });
    const next = setLastContext(turns, ctx);
    expect(next[1]?.widgets).toEqual([sampleWidget]);
  });

  it("priorPayload does not send widgets back to the API", () => {
    const turns: Turn[] = [
      { role: "user", text: "Q" },
      {
        role: "assistant",
        text: "A",
        widgets: [sampleWidget],
        context: JSON.stringify({ tools: [], widgets: [sampleWidget] }),
      },
    ];
    const payload = priorPayload(turns);
    expect(payload[1]?.widgets).toBeUndefined();
  });

  it("parseTurns silently drops unknown widget kinds", () => {
    const raw = JSON.stringify([
      {
        role: "assistant",
        text: "hi",
        widgets: [{ kind: "not_allowed", month: "2026-01" }],
      },
    ]);
    expect(parseTurns(raw)[0]?.widgets).toBeUndefined();
  });

  it("serializeTurns round-trips widgets on historical assistant turns", () => {
    const turns: Turn[] = [
      { role: "user", text: "Q" },
      {
        role: "assistant",
        text: "A",
        widgets: [sampleWidget],
        context: JSON.stringify({ tools: [], widgets: [sampleWidget] }),
      },
    ];
    const restored = parseTurns(serializeTurns(turns));
    expect(restored[1]?.widgets).toEqual([sampleWidget]);
  });
});

describe("findRegeneratableTarget (163-chat-ui-polish)", () => {
  const preview = "data:image/webp;base64,UklGRh4AAABXRUJQ";

  it("returns baseTurns and userTurn for a normal text Q&A pair", () => {
    const q1: Turn = { role: "user", text: "第一題" };
    const a1: Turn = { role: "assistant", text: "第一答" };
    const q2: Turn = { role: "user", text: "第二題" };
    const a2: Turn = { role: "assistant", text: "第二答" };
    expect(findRegeneratableTarget([q1, a1, q2, a2])).toEqual({
      baseTurns: [q1, a1],
      userTurn: q2,
    });
  });

  it("returns target when the last assistant reply is partial", () => {
    const q: Turn = { role: "user", text: "幫我整理" };
    const a: Turn = { role: "assistant", text: "一半", partial: true };
    expect(findRegeneratableTarget([q, a])).toEqual({
      baseTurns: [],
      userTurn: q,
    });
  });

  it("returns target for an in-session image-only user turn with imagePreviewUrl", () => {
    const q: Turn = {
      role: "user",
      text: "",
      hasImage: true,
      imagePreviewUrl: preview,
    };
    const a: Turn = { role: "assistant", text: "已辨識收據" };
    expect(findRegeneratableTarget([q, a])).toEqual({
      baseTurns: [],
      userTurn: q,
    });
  });

  it("returns null for post-reload image-only user turns without imagePreviewUrl", () => {
    const q: Turn = { role: "user", text: "", hasImage: true };
    const a: Turn = { role: "assistant", text: "已辨識收據" };
    expect(findRegeneratableTarget([q, a])).toBeNull();
  });

  it("returns null for empty, single-turn, or user-ending arrays", () => {
    expect(findRegeneratableTarget([])).toBeNull();
    expect(findRegeneratableTarget([{ role: "user", text: "hi" }])).toBeNull();
    expect(
      findRegeneratableTarget([{ role: "assistant", text: "hi" }]),
    ).toBeNull();
    expect(
      findRegeneratableTarget([
        { role: "user", text: "Q1" },
        { role: "assistant", text: "A1" },
        { role: "user", text: "Q2" },
      ]),
    ).toBeNull();
  });
});
