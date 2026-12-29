import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AiStreamPractice,
  CHAT_PANEL_DEFAULT_SIZE,
  QUICK_CHAT_PROMPTS,
  threadKey,
} from "./AiStreamPractice";

const mockUser = vi.hoisted(() => ({ id: "user-a", email: "a@example.com" }));
const mockCompressChatImage = vi.hoisted(() => vi.fn());

vi.mock("@/shared/model/appContext", () => ({
  useApp: () => ({ user: mockUser, triggerSync: vi.fn() }),
}));

vi.mock("@/shared/lib/compressChatImage", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/shared/lib/compressChatImage")>()),
  compressChatImage: mockCompressChatImage,
}));

function sseResponse(events: string[]) {
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const evt of events) {
        controller.enqueue(encoder.encode(`data: ${evt}\n\n`));
      }
      controller.close();
    },
  });
  return new Response(body, {
    status: 200,
    headers: { "content-type": "text/event-stream" },
  });
}

function gatedSse() {
  const encoder = new TextEncoder();
  let controller: ReadableStreamDefaultController<Uint8Array> | undefined;
  const body = new ReadableStream<Uint8Array>({
    start(next) {
      controller = next;
    },
  });
  return {
    response: new Response(body, {
      status: 200,
      headers: { "content-type": "text/event-stream" },
    }),
    push(evt: string) {
      controller?.enqueue(encoder.encode(`data: ${evt}\n\n`));
    },
    close() {
      controller?.close();
    },
  };
}

function LocationProbe() {
  const loc = useLocation();
  return (
    <div data-testid="location-probe">
      {loc.pathname}
      {loc.search}
    </div>
  );
}

function setViewport(width: number, height: number) {
  Object.defineProperty(window, "innerWidth", {
    configurable: true,
    writable: true,
    value: width,
  });
  Object.defineProperty(window, "innerHeight", {
    configurable: true,
    writable: true,
    value: height,
  });
}

function chatPanel() {
  return screen.getByRole("region", { name: "聊聊" });
}

function expectMaximizedPanel() {
  const panel = chatPanel();
  expect(panel.style.width).toMatch(/100vw/);
  expect(panel.style.width).toMatch(/32px/);
  expect(panel.style.height).toMatch(/100dvh/);
  expect(panel.style.height).toMatch(/120px/);
}

function renderChat(
  dock: "desk" | "phone" = "desk",
  initialEntry = "/",
  openRequestNonce?: number,
) {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <LocationProbe />
      <Routes>
        <Route
          path="*"
          element={
            <AiStreamPractice dock={dock} openRequestNonce={openRequestNonce} />
          }
        />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  sessionStorage.clear();
  mockUser.id = "user-a";
  vi.restoreAllMocks();
});

afterEach(() => {
  cleanup();
});

describe("AiStreamPractice UI (143-chat-ai-enhancements)", () => {
  it("shows 6 quick prompt chips in empty state, click-to-send streams and hides chips, and 新對話 resets", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        sseResponse([
          JSON.stringify({ response: "本月支出 10,000 元" }),
          "[DONE]",
        ]),
      );

    renderChat("desk");
    fireEvent.click(screen.getByRole("button", { name: "聊聊" }));

    for (const chip of QUICK_CHAT_PROMPTS) {
      expect(
        screen.getByRole("button", { name: chip.label }),
      ).toBeInTheDocument();
    }
    expect(screen.queryByRole("button", { name: "新對話" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "本月收支" }));

    await waitFor(() => {
      expect(screen.getByText("完成")).toBeInTheDocument();
    });
    expect(
      screen.getAllByText("本月支出 10,000 元").length,
    ).toBeGreaterThanOrEqual(1);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const body = JSON.parse(String(fetchSpy.mock.calls[0]?.[1]?.body));
    expect(body.text).toBe("本月日常收支與最大消費是什麼？");

    // Chips hidden once turns exist; 新對話 visible
    expect(screen.queryByRole("button", { name: "本月收支" })).toBeNull();
    const resetBtn = screen.getByRole("button", { name: "新對話" });
    expect(resetBtn).toBeEnabled();

    fireEvent.click(resetBtn);
    expect(
      screen.getByRole("button", { name: "本月收支" }),
    ).toBeInTheDocument();
    expect(sessionStorage.getItem(threadKey("user-a"))).toBeNull();
  });

  it("renders verified /personal?tx= as in-app Link, downgrades unverified links, and keeps external links safe", async () => {
    const context = JSON.stringify({
      items: [{ id: "tx-ok", date: "2026-12-05", amount: -180 }],
    });
    const reply =
      "已找到：[午餐](/personal?tx=tx-ok)、[偽造](/personal?tx=tx-fake)、[官網](https://example.com)";
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      sseResponse([
        JSON.stringify({ choices: [], context }),
        JSON.stringify({ response: reply }),
        "[DONE]",
      ]),
    );

    renderChat("desk");
    fireEvent.click(screen.getByRole("button", { name: "聊聊" }));
    fireEvent.change(screen.getByLabelText("要送給模型的句子"), {
      target: { value: "找午餐" },
    });
    fireEvent.click(screen.getByRole("button", { name: "送出" }));

    await waitFor(() => {
      expect(screen.getByRole("link", { name: "午餐" })).toBeInTheDocument();
    });

    const verifiedLink = screen.getByRole("link", { name: "午餐" });
    expect(verifiedLink.getAttribute("href")).toBe("/personal?tx=tx-ok");
    expect(verifiedLink.style.color).toBe("var(--ft-accent-text)");

    // Unverified link downgraded to unclickable span
    const fakeEl = screen.getByText("偽造");
    expect(fakeEl.tagName.toLowerCase()).toBe("span");
    expect(fakeEl.getAttribute("data-unverified-tx-link")).toBe("true");

    // External link keeps safe target/rel
    const extLink = screen.getByRole("link", { name: "官網" });
    expect(extLink.getAttribute("href")).toBe("https://example.com");
    expect(extLink.getAttribute("target")).toBe("_blank");
    expect(extLink.getAttribute("rel")).toBe("noreferrer");

    // Clicking verified link navigates in-app without page reload
    fireEvent.click(verifiedLink);
    expect(screen.getByTestId("location-probe").textContent).toBe(
      "/personal?tx=tx-ok",
    );
  });

  it("closes phone dock panel when clicking a verified ?tx= link and preserves links across reload", async () => {
    const seeded = [
      { role: "user", text: "找午餐" },
      {
        role: "assistant",
        text: "點此修改：[午餐](/personal?tx=tx-phone)",
        verifiedTxIds: ["tx-phone"],
      },
    ];
    sessionStorage.setItem(threadKey("user-a"), JSON.stringify(seeded));

    renderChat("phone");
    fireEvent.click(screen.getByRole("button", { name: "聊聊" }));
    const link = screen.getByRole("link", { name: "午餐" });
    fireEvent.click(link);

    expect(screen.getByTestId("location-probe").textContent).toBe(
      "/personal?tx=tx-phone",
    );
    // Panel auto-collapsed on phone dock
    expect(screen.queryByRole("region", { name: "聊聊" })).toBeNull();
  });

  it("isolates threads and verifiedTxIds when switching signed-in accounts", () => {
    sessionStorage.setItem(
      threadKey("user-a"),
      JSON.stringify([
        { role: "user", text: "帳號A問題" },
        {
          role: "assistant",
          text: "[A的交易](/personal?tx=tx-a)",
          verifiedTxIds: ["tx-a"],
        },
      ]),
    );
    sessionStorage.setItem(
      threadKey("user-b"),
      JSON.stringify([
        { role: "user", text: "帳號B問題" },
        { role: "assistant", text: "B的回覆" },
      ]),
    );

    const view = renderChat("desk");
    fireEvent.click(screen.getByRole("button", { name: "聊聊" }));
    expect(screen.getByText("帳號A問題")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "A的交易" })).toBeInTheDocument();

    mockUser.id = "user-b";
    view.rerender(
      <MemoryRouter initialEntries={["/"]}>
        <LocationProbe />
        <Routes>
          <Route path="*" element={<AiStreamPractice dock="desk" />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.queryByText("帳號A問題")).toBeNull();
    expect(screen.queryByRole("link", { name: "A的交易" })).toBeNull();
    expect(screen.getByText("帳號B問題")).toBeInTheDocument();
  });

  it("never writes Account A turns into Account B sessionStorage when switching to an empty account", () => {
    sessionStorage.setItem(
      threadKey("user-a"),
      JSON.stringify([
        { role: "user", text: "帳號A私密問題" },
        {
          role: "assistant",
          text: "[A的交易](/personal?tx=tx-a)",
          verifiedTxIds: ["tx-a"],
        },
      ]),
    );

    const view = renderChat("desk");
    fireEvent.click(screen.getByRole("button", { name: "聊聊" }));
    expect(screen.getByText("帳號A私密問題")).toBeInTheDocument();

    mockUser.id = "user-empty";
    view.rerender(
      <MemoryRouter initialEntries={["/"]}>
        <LocationProbe />
        <Routes>
          <Route path="*" element={<AiStreamPractice dock="desk" />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.queryByText("帳號A私密問題")).toBeNull();
    expect(
      screen.getByRole("button", { name: "本月收支" }),
    ).toBeInTheDocument();
    expect(sessionStorage.getItem(threadKey("user-empty"))).toBeNull();
    expect(sessionStorage.getItem(threadKey("user-a"))).toContain(
      "帳號A私密問題",
    );
  });

  it("aborts Account A in-flight stream on account switch without mutating Account B", async () => {
    const deferred: { resolve?: (res: Response) => void } = {};
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementationOnce(
      (_url, init) =>
        new Promise<Response>((resolve, reject) => {
          deferred.resolve = resolve;
          init?.signal?.addEventListener("abort", () => {
            reject(new DOMException("Aborted", "AbortError"));
          });
        }),
    );

    const view = renderChat("desk");
    fireEvent.click(screen.getByRole("button", { name: "聊聊" }));
    fireEvent.click(screen.getByRole("button", { name: "本月收支" }));
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByText("串流中")).toBeInTheDocument();

    // Switch to Account B while Account A stream is still pending
    mockUser.id = "user-b";
    view.rerender(
      <MemoryRouter initialEntries={["/"]}>
        <LocationProbe />
        <Routes>
          <Route path="*" element={<AiStreamPractice dock="desk" />} />
        </Routes>
      </MemoryRouter>,
    );

    // Even if Account A promise settles late, Account B stays clean and idle
    deferred.resolve?.(
      sseResponse([JSON.stringify({ response: "帳號A遲到回覆" }), "[DONE]"]),
    );
    await waitFor(() => {
      expect(screen.getByText("待命")).toBeInTheDocument();
    });
    expect(screen.queryByText("帳號A遲到回覆")).toBeNull();
    expect(screen.queryByText("已停止")).toBeNull();
    expect(sessionStorage.getItem(threadKey("user-b"))).toBeNull();
  });

  it("shows analysis first, then a draft card on the next turn", async () => {
    const draft = {
      id: "draft-lunch",
      kind: "personal_cash",
      status: "pending",
      expires_at: Date.now() + 60_000,
      fields: {
        date: "2026-12-24",
        amount: 120,
        cash_flow: "expense",
        tank_name: "現金",
        category_name: "餐飲",
        description: "午餐",
      },
      missing: [],
      choices: {},
    };
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        sseResponse([
          JSON.stringify({
            choices: [],
            context: { tools: [{ month_expense: 800 }] },
          }),
          JSON.stringify({ response: "這個月午餐合計 800" }),
          "[DONE]",
        ]),
      )
      .mockResolvedValueOnce(
        sseResponse([
          JSON.stringify({ choices: [], context: { tools: [], draft } }),
          JSON.stringify({ response: "請確認這筆午餐草稿" }),
          "[DONE]",
        ]),
      );

    renderChat("desk");
    fireEvent.click(screen.getByRole("button", { name: "聊聊" }));
    fireEvent.change(screen.getByLabelText("要送給模型的句子"), {
      target: { value: "這個月午餐花多少" },
    });
    fireEvent.click(screen.getByRole("button", { name: "送出" }));
    await waitFor(() => {
      expect(screen.getAllByText("這個月午餐合計 800").length).toBeGreaterThan(
        0,
      );
    });
    expect(screen.queryByLabelText("財務事件草稿")).toBeNull();

    fireEvent.change(screen.getByLabelText("要送給模型的句子"), {
      target: { value: "幫我記今天午餐 120" },
    });
    fireEvent.click(screen.getByRole("button", { name: "送出" }));
    await waitFor(() => {
      expect(screen.getByLabelText("財務事件草稿")).toBeInTheDocument();
    });
    expect(
      screen.getByRole("button", { name: "確認入帳" }).style.minHeight,
    ).toBe("var(--ft-touch-min)");
  });

  it("keeps the streamed turn mounted when the draft arrives", async () => {
    const draft = {
      id: "draft-arrive",
      kind: "personal_cash",
      status: "pending",
      expires_at: Date.now() + 60_000,
      fields: {
        date: "2026-12-24",
        amount: 120,
        cash_flow: "expense",
        description: "午餐",
      },
      missing: [],
      choices: {},
    };
    const sse = gatedSse();
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(sse.response);

    renderChat("desk");
    fireEvent.click(screen.getByRole("button", { name: "聊聊" }));
    fireEvent.change(screen.getByLabelText("要送給模型的句子"), {
      target: { value: "幫我記今天午餐 120" },
    });
    fireEvent.click(screen.getByRole("button", { name: "送出" }));
    sse.push(JSON.stringify({ response: "請確認這筆午餐草稿" }));
    const bubbleText = await screen.findByText("請確認這筆午餐草稿");
    sse.push(JSON.stringify({ choices: [], context: { tools: [], draft } }));
    await waitFor(() => {
      expect(screen.getByLabelText("財務事件草稿")).toBeInTheDocument();
    });
    expect(bubbleText.isConnected).toBe(true);
    expect(screen.getByText("請確認這筆午餐草稿")).toBe(bubbleText);
    sse.push("[DONE]");
    sse.close();
    await waitFor(() => {
      expect(screen.getByText("完成")).toBeInTheDocument();
    });
  });

  it("patches and confirms the same draft after older turns are dropped", async () => {
    const draft = {
      id: "draft-keep",
      kind: "personal_cash",
      status: "pending",
      expires_at: Date.now() + 60_000,
      fields: {
        date: "2026-12-24",
        amount: 120,
        cash_flow: "expense",
        description: "午餐",
        source_funding_id: "cash1",
        tank_name: "現金",
        category_id: "cat-food",
        category_name: "餐飲",
      },
      missing: [],
      choices: {
        tank: [{ id: "cash1", name: "現金" }],
        category: [{ id: "cat-food", name: "餐飲" }],
      },
    };
    const seeded: Array<Record<string, unknown>> = [];
    for (let n = 0; n < 9; n += 1) {
      seeded.push({ role: "user", text: `舊問 ${n}` });
      seeded.push({ role: "assistant", text: `舊答 ${n}` });
    }
    seeded.push({ role: "user", text: "幫我記午餐 120" });
    seeded.push({
      role: "assistant",
      text: "請確認這筆午餐草稿",
      draft,
    });
    sessionStorage.setItem(threadKey("user-a"), JSON.stringify(seeded));

    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (input, init) => {
        const url = String(input);
        if (url === "/api/chat") {
          return sseResponse([
            JSON.stringify({ response: "下一句已收到" }),
            "[DONE]",
          ]);
        }
        if (url === "/api/chat/drafts/draft-keep" && init?.method === "PATCH") {
          const body = JSON.parse(String(init.body || "{}")) as {
            fields: Record<string, unknown>;
          };
          return new Response(
            JSON.stringify({
              draft: {
                ...draft,
                fields: { ...draft.fields, ...body.fields },
              },
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        if (url === "/api/chat/drafts/draft-keep/confirm") {
          return new Response(
            JSON.stringify({ result: { view_path: "/personal?tx=tx-keep" } }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        return new Response("{}", { status: 404 });
      });

    renderChat("desk");
    fireEvent.click(screen.getByRole("button", { name: "聊聊" }));
    expect(screen.getByLabelText("財務事件草稿")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("要送給模型的句子"), {
      target: { value: "下一句" },
    });
    fireEvent.click(screen.getByRole("button", { name: "送出" }));
    await waitFor(() => {
      expect(screen.getByText("完成")).toBeInTheDocument();
    });
    expect(screen.queryByText("舊問 0")).toBeNull();
    expect(screen.getByLabelText("財務事件草稿")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("草稿說明"), {
      target: { value: "晚餐" },
    });
    fireEvent.blur(screen.getByLabelText("草稿說明"));
    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(
          (call) =>
            String(call[0]) === "/api/chat/drafts/draft-keep" &&
            (call[1] as RequestInit | undefined)?.method === "PATCH",
        ),
      ).toBe(true);
    });
    await waitFor(() => {
      const stored = JSON.parse(
        String(sessionStorage.getItem(threadKey("user-a"))),
      ) as Array<{
        text?: string;
        draft?: { id?: string; fields?: { description?: string } };
        draftSettled?: { status?: string };
      }>;
      const keep = stored.find((turn) => turn.draft?.id === "draft-keep");
      expect(keep?.draft?.fields?.description).toBe("晚餐");
      expect(
        stored.filter((turn) => turn.draft?.fields?.description === "晚餐"),
      ).toHaveLength(1);
    });

    fireEvent.click(screen.getByRole("button", { name: "確認入帳" }));
    await waitFor(() => {
      expect(screen.getByText("已入帳。")).toBeInTheDocument();
    });
    await waitFor(() => {
      const settled = JSON.parse(
        String(sessionStorage.getItem(threadKey("user-a"))),
      ) as Array<{
        draft?: { id?: string };
        draftSettled?: { status?: string; viewPath?: string };
      }>;
      const keep = settled.find((turn) => turn.draft?.id === "draft-keep");
      expect(keep?.draftSettled).toEqual({
        status: "confirmed",
        viewPath: "/personal?tx=tx-keep",
      });
      expect(settled.filter((turn) => turn.draftSettled).length).toBe(1);
    });
  });

  it("keeps in-progress draft input after older turns are dropped", async () => {
    const draft = {
      id: "draft-typing",
      kind: "personal_cash",
      status: "pending",
      expires_at: Date.now() + 60_000,
      fields: {
        date: "2026-12-24",
        amount: 120,
        cash_flow: "expense",
        description: "午餐",
        source_funding_id: "cash1",
        tank_name: "現金",
        category_id: "cat-food",
        category_name: "餐飲",
      },
      missing: [],
      choices: {
        tank: [{ id: "cash1", name: "現金" }],
        category: [{ id: "cat-food", name: "餐飲" }],
      },
    };
    const seeded: Array<Record<string, unknown>> = [];
    for (let n = 0; n < 9; n += 1) {
      seeded.push({ role: "user", text: `舊問 ${n}` });
      seeded.push({ role: "assistant", text: `舊答 ${n}` });
    }
    seeded.push({ role: "user", text: "幫我記午餐 120" });
    seeded.push({
      role: "assistant",
      text: "請確認這筆午餐草稿",
      draft,
    });
    sessionStorage.setItem(threadKey("user-a"), JSON.stringify(seeded));

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      if (String(input) === "/api/chat") {
        return sseResponse([
          JSON.stringify({ response: "下一句已收到" }),
          "[DONE]",
        ]);
      }
      return new Response("{}", { status: 404 });
    });

    renderChat("desk");
    fireEvent.click(screen.getByRole("button", { name: "聊聊" }));
    fireEvent.change(screen.getByLabelText("草稿說明"), {
      target: { value: "還在打" },
    });
    expect(screen.getByLabelText("草稿說明")).toHaveValue("還在打");

    fireEvent.change(screen.getByLabelText("要送給模型的句子"), {
      target: { value: "下一句" },
    });
    fireEvent.click(screen.getByRole("button", { name: "送出" }));
    await waitFor(() => {
      expect(screen.getByText("完成")).toBeInTheDocument();
    });
    expect(screen.queryByText("舊問 0")).toBeNull();
    expect(screen.getByLabelText("草稿說明")).toHaveValue("還在打");
  });

  it("maximizes the desk panel and keeps input, header actions, and a draft card usable", async () => {
    setViewport(1280, 800);
    const draft = {
      id: "draft-max",
      kind: "personal_cash",
      status: "pending",
      expires_at: Date.now() + 60_000,
      fields: {
        date: "2026-12-24",
        amount: 120,
        cash_flow: "expense",
        description: "午餐",
        source_funding_id: "cash1",
        tank_name: "現金",
        category_id: "cat-food",
        category_name: "餐飲",
      },
      missing: [],
      choices: {
        tank: [{ id: "cash1", name: "現金" }],
        category: [{ id: "cat-food", name: "餐飲" }],
      },
    };
    sessionStorage.setItem(
      threadKey("user-a"),
      JSON.stringify([
        { role: "user", text: "幫我記午餐 120" },
        { role: "assistant", text: "請確認這筆午餐草稿", draft },
      ]),
    );
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      if (
        String(input) === "/api/chat/drafts/draft-max" &&
        init?.method === "PATCH"
      ) {
        const body = JSON.parse(String(init.body || "{}")) as {
          fields: Record<string, unknown>;
        };
        return new Response(
          JSON.stringify({
            draft: { ...draft, fields: { ...draft.fields, ...body.fields } },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      return new Response("{}", { status: 404 });
    });

    renderChat("desk");
    fireEvent.click(screen.getByRole("button", { name: "聊聊" }));
    expect(chatPanel().style.width).toContain(`${CHAT_PANEL_DEFAULT_SIZE.w}px`);
    fireEvent.change(screen.getByLabelText("要送給模型的句子"), {
      target: { value: "還在輸入" },
    });
    fireEvent.click(screen.getByRole("button", { name: "放到最大" }));

    expectMaximizedPanel();
    expect(
      screen.getByRole("button", { name: "恢復預設大小" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "新對話" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "關閉" })).toBeInTheDocument();
    expect(screen.getByLabelText("要送給模型的句子")).toHaveValue("還在輸入");
    expect(screen.getByLabelText("財務事件草稿")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("草稿說明"), {
      target: { value: "晚餐" },
    });
    fireEvent.blur(screen.getByLabelText("草稿說明"));
    await waitFor(() => {
      expect(screen.getByLabelText("草稿說明")).toHaveValue("晚餐");
    });

    setViewport(1100, 700);
    fireEvent(window, new Event("resize"));
    expectMaximizedPanel();
  });

  it("restores the default size, including after a drag, and resets after close", () => {
    setViewport(1280, 800);
    renderChat("desk");
    fireEvent.click(screen.getByRole("button", { name: "聊聊" }));

    const handle = screen.getByRole("button", { name: "拖拉調整大小" });
    fireEvent.pointerDown(handle, { clientX: 200, clientY: 200, pointerId: 1 });
    fireEvent.pointerMove(handle, { clientX: 120, clientY: 80, pointerId: 1 });
    fireEvent.pointerUp(handle, { pointerId: 1 });
    expect(chatPanel().style.width).not.toContain(
      `${CHAT_PANEL_DEFAULT_SIZE.w}px`,
    );

    fireEvent.click(screen.getByRole("button", { name: "放到最大" }));
    fireEvent.click(screen.getByRole("button", { name: "恢復預設大小" }));
    expect(chatPanel().style.width).toContain(`${CHAT_PANEL_DEFAULT_SIZE.w}px`);
    expect(chatPanel().style.height).toContain(
      `${CHAT_PANEL_DEFAULT_SIZE.h}px`,
    );
    expect(
      screen.getByRole("button", { name: "放到最大" }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "放到最大" }));
    fireEvent.pointerDown(handle, { clientX: 200, clientY: 200, pointerId: 1 });
    expectMaximizedPanel();
    expect(
      screen.getByRole("button", { name: "恢復預設大小" }),
    ).toBeInTheDocument();
    fireEvent.pointerMove(handle, { clientX: 280, clientY: 260, pointerId: 1 });
    fireEvent.pointerUp(handle, { pointerId: 1 });
    expect(
      screen.getByRole("button", { name: "放到最大" }),
    ).toBeInTheDocument();
    expect(chatPanel().style.width.startsWith("min(")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "放到最大" }));
    fireEvent.click(screen.getByRole("button", { name: "恢復預設大小" }));
    expect(chatPanel().style.width).toContain(`${CHAT_PANEL_DEFAULT_SIZE.w}px`);

    fireEvent.click(screen.getByRole("button", { name: "放到最大" }));
    fireEvent.click(screen.getByRole("button", { name: "關閉" }));
    fireEvent.click(screen.getByRole("button", { name: "聊聊" }));
    expect(chatPanel().style.width).toContain(`${CHAT_PANEL_DEFAULT_SIZE.w}px`);
    expect(
      screen.getByRole("button", { name: "放到最大" }),
    ).toBeInTheDocument();
  });

  it("maximizes and restores on the phone dock and from the keyboard", async () => {
    const user = userEvent.setup();
    setViewport(390, 844);
    renderChat("phone");
    fireEvent.click(screen.getByRole("button", { name: "聊聊" }));
    const maximize = screen.getByRole("button", { name: "放到最大" });
    expect(maximize.style.minHeight).toBe("var(--ft-touch-min)");
    maximize.focus();
    await user.keyboard("{Enter}");
    expectMaximizedPanel();
    expect(
      screen.getByRole("button", { name: "恢復預設大小" }),
    ).toBeInTheDocument();
    await user.keyboard("{Enter}");
    expect(chatPanel().style.width).toContain(`${CHAT_PANEL_DEFAULT_SIZE.w}px`);
    expect(
      screen.getByRole("button", { name: "放到最大" }),
    ).toBeInTheDocument();
  });

  it("keeps the maximized size when openRequestNonce increments while the panel is already open", () => {
    setViewport(1280, 800);
    const view = renderChat("desk", "/", 1);
    expect(chatPanel()).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "放到最大" }));
    expectMaximizedPanel();

    view.rerender(
      <MemoryRouter initialEntries={["/"]}>
        <LocationProbe />
        <Routes>
          <Route
            path="*"
            element={<AiStreamPractice dock="desk" openRequestNonce={2} />}
          />
        </Routes>
      </MemoryRouter>,
    );

    expectMaximizedPanel();
    expect(
      screen.getByRole("button", { name: "恢復預設大小" }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "關閉" }));
    view.rerender(
      <MemoryRouter initialEntries={["/"]}>
        <LocationProbe />
        <Routes>
          <Route
            path="*"
            element={<AiStreamPractice dock="desk" openRequestNonce={3} />}
          />
        </Routes>
      </MemoryRouter>,
    );
    expect(chatPanel().style.width).toContain(`${CHAT_PANEL_DEFAULT_SIZE.w}px`);
    expect(
      screen.getByRole("button", { name: "放到最大" }),
    ).toBeInTheDocument();
  });
});

describe("AiStreamPractice image analysis UI (157-chat-image-analysis)", () => {
  const compressedFixture = {
    dataUrl: "data:image/webp;base64,UklGRh4AAABXRUJQ",
    mimeType: "image/webp" as const,
    bytes: 512,
    width: 640,
    height: 480,
  };

  beforeEach(() => {
    mockCompressChatImage.mockReset();
    mockCompressChatImage.mockResolvedValue(compressedFixture);
  });

  it("sends image+text, renders user thumbnail, and strips data:image/ from sessionStorage", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        sseResponse([
          JSON.stringify({ response: "這張收據總金額 320 元" }),
          "[DONE]",
        ]),
      );

    renderChat("desk");
    fireEvent.click(screen.getByRole("button", { name: "聊聊" }));

    fireEvent.change(screen.getByLabelText("選擇圖片檔案"), {
      target: {
        files: [new File(["img"], "coffee.jpg", { type: "image/jpeg" })],
      },
    });
    await waitFor(() => {
      expect(screen.getByAltText("待送出圖片預覽")).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText("要送給模型的句子"), {
      target: { value: "這張多少錢？" },
    });
    fireEvent.click(screen.getByRole("button", { name: "送出" }));

    await waitFor(() => {
      expect(screen.getByText("完成")).toBeInTheDocument();
    });

    const sentBody = JSON.parse(String(fetchSpy.mock.calls[0]?.[1]?.body)) as {
      text: string;
      image?: { dataUrl: string };
    };
    expect(sentBody.text).toBe("這張多少錢？");
    expect(sentBody.image?.dataUrl).toBe(compressedFixture.dataUrl);

    const bubbleImg = screen.getByAltText("已附圖片");
    expect(bubbleImg).toHaveAttribute("src", compressedFixture.dataUrl);

    const stored = String(sessionStorage.getItem(threadKey("user-a")));
    expect(stored).not.toContain("data:image/");
    expect(stored).not.toContain("imagePreviewUrl");
    expect(stored).toContain('"hasImage":true');
  });

  it("allows image-only send and shows muted 已附圖片 indicator after reload", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        sseResponse([JSON.stringify({ response: "已摘要收據內容" }), "[DONE]"]),
      );

    const first = renderChat("desk");
    fireEvent.click(screen.getByRole("button", { name: "聊聊" }));

    fireEvent.change(screen.getByLabelText("選擇圖片檔案"), {
      target: {
        files: [new File(["img"], "only.png", { type: "image/png" })],
      },
    });
    await waitFor(() => {
      expect(screen.getByAltText("待送出圖片預覽")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: "送出" }));
    await waitFor(() => {
      expect(screen.getByText("完成")).toBeInTheDocument();
    });

    const sentBody = JSON.parse(String(fetchSpy.mock.calls[0]?.[1]?.body)) as {
      text: string;
      image?: { dataUrl: string };
    };
    expect(sentBody.text).toBe("");
    expect(sentBody.image?.dataUrl).toBe(compressedFixture.dataUrl);

    // Simulate reload: unmount and re-mount from sessionStorage
    first.unmount();
    renderChat("desk");
    fireEvent.click(screen.getByRole("button", { name: "聊聊" }));
    expect(screen.queryByAltText("已附圖片")).toBeNull();
    expect(screen.getByText("已附圖片")).toBeInTheDocument();
  });

  it("clears pending preview immediately on 新對話 and account switch", async () => {
    sessionStorage.setItem(
      threadKey("user-a"),
      JSON.stringify([
        { role: "user", text: "舊訊息" },
        { role: "assistant", text: "舊回覆" },
      ]),
    );
    const view = renderChat("desk");
    fireEvent.click(screen.getByRole("button", { name: "聊聊" }));

    // Attach image and clear via 新對話
    fireEvent.change(screen.getByLabelText("選擇圖片檔案"), {
      target: {
        files: [new File(["img"], "reset.jpg", { type: "image/jpeg" })],
      },
    });
    await waitFor(() => {
      expect(screen.getByAltText("待送出圖片預覽")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: "新對話" }));
    expect(screen.queryByAltText("待送出圖片預覽")).toBeNull();
    expect(screen.queryByText("舊訊息")).toBeNull();

    // Attach image again and clear via account switch
    fireEvent.change(screen.getByLabelText("選擇圖片檔案"), {
      target: {
        files: [new File(["img2"], "switch.jpg", { type: "image/jpeg" })],
      },
    });
    await waitFor(() => {
      expect(screen.getByAltText("待送出圖片預覽")).toBeInTheDocument();
    });

    mockUser.id = "user-b";
    view.rerender(
      <MemoryRouter initialEntries={["/"]}>
        <LocationProbe />
        <Routes>
          <Route path="*" element={<AiStreamPractice dock="desk" />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.queryByAltText("待送出圖片預覽")).toBeNull();
  });
});

describe("AiStreamPractice chat UI polish (163-chat-ui-polish)", () => {
  it("pauses auto-stick on scroll-up, shows 回到底部 button, and hides it on click", async () => {
    const sse = gatedSse();
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(sse.response);

    renderChat("desk");
    fireEvent.click(screen.getByRole("button", { name: "聊聊" }));
    fireEvent.change(screen.getByLabelText("要送給模型的句子"), {
      target: { value: "長回覆測試" },
    });
    fireEvent.click(screen.getByRole("button", { name: "送出" }));
    sse.push(JSON.stringify({ response: "第一段內容" }));
    await waitFor(() => {
      expect(screen.getByText("第一段內容")).toBeInTheDocument();
    });

    const scroller = screen.getByTestId("chat-scroller") as HTMLDivElement;
    expect(scroller).toBeTruthy();

    Object.defineProperty(scroller, "scrollHeight", {
      configurable: true,
      value: 1000,
    });
    Object.defineProperty(scroller, "clientHeight", {
      configurable: true,
      value: 200,
    });
    Object.defineProperty(scroller, "scrollTop", {
      configurable: true,
      writable: true,
      value: 100,
    });

    fireEvent.scroll(scroller);
    expect(
      screen.getByRole("button", { name: "回到底部" }),
    ).toBeInTheDocument();

    // New streaming chunk arrives while scrolled up: scrollTop must stay put
    sse.push(JSON.stringify({ response: "第二段內容" }));
    await waitFor(() => {
      expect(screen.getByText("第一段內容第二段內容")).toBeInTheDocument();
    });
    expect(scroller.scrollTop).toBe(100);

    // Clicking 回到底部 while busy uses instant scroll (no smooth scrollTo)
    const scrollToSpy = vi.fn((opts?: ScrollToOptions) => {
      if (typeof opts?.top === "number") scroller.scrollTop = opts.top;
    });
    Object.defineProperty(scroller, "scrollTo", {
      configurable: true,
      value: scrollToSpy,
    });

    fireEvent.click(screen.getByRole("button", { name: "回到底部" }));
    expect(scrollToSpy).not.toHaveBeenCalled();
    expect(scroller.scrollTop).toBe(1000);
    expect(screen.queryByRole("button", { name: "回到底部" })).toBeNull();

    sse.push("[DONE]");
    sse.close();
    await waitFor(() => {
      expect(screen.getByText("完成")).toBeInTheDocument();
    });
  });

  it("ignores intermediate onScroll frames during idle smooth scroll and clears once bottom is reached", () => {
    sessionStorage.setItem(
      threadKey("user-a"),
      JSON.stringify([
        { role: "user", text: "問題" },
        { role: "assistant", text: "很長的回覆內容" },
      ]),
    );
    renderChat("desk");
    fireEvent.click(screen.getByRole("button", { name: "聊聊" }));

    const scroller = screen.getByTestId("chat-scroller") as HTMLDivElement;
    Object.defineProperty(scroller, "scrollHeight", {
      configurable: true,
      value: 1000,
    });
    Object.defineProperty(scroller, "clientHeight", {
      configurable: true,
      value: 200,
    });
    Object.defineProperty(scroller, "scrollTop", {
      configurable: true,
      writable: true,
      value: 100,
    });
    const scrollToSpy = vi.fn();
    Object.defineProperty(scroller, "scrollTo", {
      configurable: true,
      value: scrollToSpy,
    });

    fireEvent.scroll(scroller);
    expect(
      screen.getByRole("button", { name: "回到底部" }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "回到底部" }));
    expect(scrollToSpy).toHaveBeenCalledWith({ top: 1000, behavior: "smooth" });
    expect(screen.queryByRole("button", { name: "回到底部" })).toBeNull();

    // Intermediate frame during smooth scroll: button must NOT flash back on
    scroller.scrollTop = 400;
    fireEvent.scroll(scroller);
    expect(screen.queryByRole("button", { name: "回到底部" })).toBeNull();

    // Reaching bottom clears programmatic scroll mode
    scroller.scrollTop = 800;
    fireEvent.scroll(scroller);
    expect(screen.queryByRole("button", { name: "回到底部" })).toBeNull();

    // Subsequent manual scroll up shows button again
    scroller.scrollTop = 200;
    fireEvent.scroll(scroller);
    expect(
      screen.getByRole("button", { name: "回到底部" }),
    ).toBeInTheDocument();
  });

  it("shows 思考中 indicator while waiting for the first streaming chunk and hides routine status visually", async () => {
    const sse = gatedSse();
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(sse.response);

    renderChat("desk");
    fireEvent.click(screen.getByRole("button", { name: "聊聊" }));
    expect(screen.getByText("待命")).toHaveClass("ft-sr-only");

    fireEvent.change(screen.getByLabelText("要送給模型的句子"), {
      target: { value: "等待測試" },
    });
    fireEvent.click(screen.getByRole("button", { name: "送出" }));

    expect(screen.getByText("思考中")).toBeInTheDocument();
    expect(screen.queryByText("思考中…")).toBeNull();
    expect(screen.getByText("串流中")).toHaveClass("ft-sr-only");

    sse.push(JSON.stringify({ response: "第一個字" }));
    await waitFor(() => {
      expect(screen.getByText("第一個字")).toBeInTheDocument();
    });
    expect(screen.queryByText("思考中")).toBeNull();

    sse.push("[DONE]");
    sse.close();
    await waitFor(() => {
      expect(screen.getByText("完成")).toHaveClass("ft-sr-only");
    });
  });

  it("copies assistant reply text and toggles 已複製, degrading silently on rejection", async () => {
    const writeText = vi.fn().mockResolvedValueOnce(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    sessionStorage.setItem(
      threadKey("user-a"),
      JSON.stringify([
        { role: "user", text: "本月支出？" },
        { role: "assistant", text: "總計 12,345 元" },
      ]),
    );

    renderChat("desk");
    fireEvent.click(screen.getByRole("button", { name: "聊聊" }));

    const copyBtn = screen.getByRole("button", { name: "複製回覆" });
    fireEvent.click(copyBtn);
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "已複製" }),
      ).toBeInTheDocument();
    });
    expect(writeText).toHaveBeenCalledWith("總計 12,345 元");

    // Simulate clipboard failure on a fresh mount
    cleanup();
    const rejectWrite = vi.fn().mockRejectedValueOnce(new Error("denied"));
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: rejectWrite },
    });
    renderChat("desk");
    fireEvent.click(screen.getByRole("button", { name: "聊聊" }));
    fireEvent.click(screen.getByRole("button", { name: "複製回覆" }));
    await waitFor(() => {
      expect(rejectWrite).toHaveBeenCalledTimes(1);
    });
    expect(screen.queryByRole("button", { name: "已複製" })).toBeNull();
    expect(
      screen.getByRole("button", { name: "複製回覆" }),
    ).toBeInTheDocument();
  });

  it("shows 已中斷 badge on stopped partial reply and regenerates last reply without duplicating user turn", async () => {
    const encoder = new TextEncoder();
    let streamController:
      | ReadableStreamDefaultController<Uint8Array>
      | undefined;
    const abortableStream = new ReadableStream<Uint8Array>({
      start(next) {
        streamController = next;
      },
    });
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockImplementationOnce(async (_url, init) => {
        init?.signal?.addEventListener("abort", () => {
          streamController?.error(new DOMException("Aborted", "AbortError"));
        });
        return new Response(abortableStream, {
          status: 200,
          headers: { "content-type": "text/event-stream" },
        });
      })
      .mockResolvedValueOnce(
        sseResponse([
          JSON.stringify({ response: "重新生成的完整回覆" }),
          "[DONE]",
        ]),
      );

    renderChat("desk");
    fireEvent.click(screen.getByRole("button", { name: "聊聊" }));
    fireEvent.change(screen.getByLabelText("要送給模型的句子"), {
      target: { value: "整理本月消費" },
    });
    fireEvent.click(screen.getByRole("button", { name: "送出" }));

    streamController?.enqueue(
      encoder.encode(`data: ${JSON.stringify({ response: "只收到一半" })}\n\n`),
    );
    await waitFor(() => {
      expect(screen.getByText("只收到一半")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: "停止" }));

    await waitFor(() => {
      const stopped = screen.getByText("已停止");
      expect(stopped).toBeInTheDocument();
      expect(stopped).not.toHaveClass("ft-sr-only");
    });
    expect(screen.getByText("已中斷")).toBeInTheDocument();

    // Regenerate replaces partial reply and keeps single user bubble
    fireEvent.click(screen.getByRole("button", { name: "重新生成" }));
    await waitFor(() => {
      expect(screen.getByText("完成")).toBeInTheDocument();
    });
    expect(
      screen.getAllByText("重新生成的完整回覆").length,
    ).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText("只收到一半")).toBeNull();
    expect(screen.queryByText("已中斷")).toBeNull();
    expect(screen.getAllByText("整理本月消費")).toHaveLength(1);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    const secondBody = JSON.parse(String(fetchSpy.mock.calls[1]?.[1]?.body));
    expect(secondBody.text).toBe("整理本月消費");
    expect(secondBody.prior).toEqual([]);
  });

  it("hides 重新生成 button for post-reload image-only turns", () => {
    sessionStorage.setItem(
      threadKey("user-a"),
      JSON.stringify([
        { role: "user", text: "", hasImage: true },
        { role: "assistant", text: "這是收據摘要" },
      ]),
    );

    renderChat("desk");
    fireEvent.click(screen.getByRole("button", { name: "聊聊" }));
    expect(screen.getAllByText("這是收據摘要").length).toBeGreaterThanOrEqual(
      1,
    );
    expect(screen.queryByRole("button", { name: "重新生成" })).toBeNull();
  });

  it("wraps Markdown tables in .ft-chat-md-table while preserving verified ?tx= links and unverified link downgrade", () => {
    const reply = [
      "| 項目 | 金額 |",
      "| --- | ---: |",
      "| [午餐](/personal?tx=tx-tbl) | 150 |",
      "| [偽造](/personal?tx=tx-bad) | 999 |",
    ].join("\n");
    sessionStorage.setItem(
      threadKey("user-a"),
      JSON.stringify([
        { role: "user", text: "列表" },
        { role: "assistant", text: reply, verifiedTxIds: ["tx-tbl"] },
      ]),
    );

    renderChat("desk");
    fireEvent.click(screen.getByRole("button", { name: "聊聊" }));

    const table = screen.getByRole("table");
    expect(table.parentElement?.className).toBe("ft-chat-md-table");
    expect(
      screen.getByRole("link", { name: "午餐" }).getAttribute("href"),
    ).toBe("/personal?tx=tx-tbl");
    const fakeEl = screen.getByText("偽造");
    expect(fakeEl.tagName.toLowerCase()).toBe("span");
    expect(fakeEl.getAttribute("data-unverified-tx-link")).toBe("true");
  });
});
