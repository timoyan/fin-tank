import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { setPersonalReadsReady } from "@/shared/lib/personalReadsGate";
import { DEFAULT_STATE } from "@/shared/model/finance/persistMerge";
import { utcInstantToLocalYmd } from "@/shared/model/finance/scheduleTime";
import { useFinanceStore } from "@/shared/model/finance/store";
import { createQueryClientWrapper } from "@/test/withQueryClient";
import { ChatDraftCard } from "./ChatDraftCard";
import type { ChatDraftCardModel } from "./chatHelpers";

afterEach(() => {
  cleanup();
  setPersonalReadsReady(false);
  useFinanceStore.getState().importState({ ...DEFAULT_STATE });
  vi.restoreAllMocks();
});

function draft(patch: Partial<ChatDraftCardModel> = {}): ChatDraftCardModel {
  return {
    id: "draft-1",
    kind: "personal_cash",
    status: "pending",
    expires_at: Date.now() + 60_000,
    fields: { date: "2026-12-24", description: "午餐" },
    missing: ["amount", "tank"],
    choices: {},
    ...patch,
  };
}

describe("ChatDraftCard", () => {
  it("shows zh-TW missing labels instead of internal keys", () => {
    render(
      <MemoryRouter>
        <ChatDraftCard
          draft={draft()}
          dock="desk"
          onUpdated={() => undefined}
          onSettled={() => undefined}
        />
      </MemoryRouter>,
    );
    expect(screen.getByText("請補上金額")).toBeInTheDocument();
    expect(screen.getByText("請補上水箱")).toBeInTheDocument();
    expect(screen.queryByText("請補上amount")).toBeNull();
    expect(screen.queryByText("請補上tank")).toBeNull();
  });

  it("tells the user a shared ledger draft is paid and shared by them", () => {
    render(
      <MemoryRouter>
        <ChatDraftCard
          draft={draft({
            kind: "ledger_expense",
            missing: [],
            fields: {
              date: "2026-12-24",
              amount: 800,
              ledger_name: "聚餐帳",
              category_name: "餐飲",
            },
          })}
          dock="desk"
          onUpdated={() => undefined}
          onSettled={() => undefined}
        />
      </MemoryRouter>,
    );
    expect(screen.getByText("由你付款並全額分攤")).toBeInTheDocument();
  });

  it("always shows the sell realized category so the user can change it", () => {
    render(
      <MemoryRouter>
        <ChatDraftCard
          draft={draft({
            kind: "personal_invest_sell",
            missing: [],
            fields: {
              date: "2026-12-24",
              amount: 1200,
              quantity: 1,
              instrument_name: "台積電",
              tank_name: "銀行",
              realized_category_id: "cat-gain",
              realized_category_name: "已實現損益",
            },
            choices: {
              realized_category: [
                { id: "cat-gain", name: "已實現損益" },
                { id: "cat-salary", name: "薪資" },
              ],
            },
          })}
          dock="desk"
          onUpdated={() => undefined}
          onSettled={() => undefined}
        />
      </MemoryRouter>,
    );
    expect(screen.getByLabelText("已實現損益科目")).toBeInTheDocument();
  });

  it("lets the user change a uniquely matched tank, category, and type", async () => {
    const user = userEvent.setup();
    const filled = draft({
      missing: [],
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
      choices: {
        tank: [
          { id: "cash1", name: "現金" },
          { id: "bank1", name: "銀行" },
        ],
        category: [
          { id: "cat-food", name: "餐飲" },
          { id: "cat-misc", name: "雜支" },
        ],
      },
    });
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ draft: filled }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
    render(
      <MemoryRouter>
        <ChatDraftCard
          draft={filled}
          dock="desk"
          onUpdated={() => undefined}
          onSettled={() => undefined}
        />
      </MemoryRouter>,
    );
    expect(screen.queryByText("expense")).toBeNull();
    expect(screen.queryByText("income")).toBeNull();
    expect(screen.getByLabelText("類型")).toBeInTheDocument();
    expect(screen.getByLabelText("水箱")).toBeInTheDocument();
    expect(screen.getByLabelText("科目")).toBeInTheDocument();
    await user.click(screen.getByLabelText("水箱"));
    await user.click(await screen.findByRole("option", { name: "銀行" }));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalled();
    });
    const tankCall = fetchMock.mock.calls.find((call) => {
      const init = call[1] as RequestInit | undefined;
      return typeof init?.body === "string" && init.body.includes("bank1");
    });
    expect(tankCall).toBeDefined();
    expect(tankCall?.[0]).toBe("/api/chat/drafts/draft-1");
    expect(
      JSON.parse(String((tankCall?.[1] as RequestInit | undefined)?.body)),
    ).toEqual({
      fields: { source_funding_id: "bank1", tank_name: "銀行" },
    });
    await user.click(screen.getByLabelText("科目"));
    await user.click(await screen.findByRole("option", { name: "雜支" }));
    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some((call) => {
          const init = call[1] as RequestInit | undefined;
          return (
            typeof init?.body === "string" && init.body.includes("cat-misc")
          );
        }),
      ).toBe(true);
    });
    await user.click(screen.getByLabelText("類型"));
    await user.click(await screen.findByRole("option", { name: "收入" }));
    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some((call) => {
          const init = call[1] as RequestInit | undefined;
          return (
            typeof init?.body === "string" && init.body.includes('"income"')
          );
        }),
      ).toBe(true);
    });
  });

  it("hides raw cash_flow values from the summary and still lets type change", async () => {
    const user = userEvent.setup();
    const filled = draft({
      missing: [],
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
      choices: {
        tank: [{ id: "cash1", name: "現金" }],
        category: [{ id: "cat-food", name: "餐飲" }],
      },
    });
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          draft: {
            ...filled,
            fields: { ...filled.fields, cash_flow: "income" },
          },
        }),
        {
          status: 200,
          headers: { "content-type": "application/json" },
        },
      ),
    );
    render(
      <MemoryRouter>
        <ChatDraftCard
          draft={filled}
          dock="desk"
          onUpdated={() => undefined}
          onSettled={() => undefined}
        />
      </MemoryRouter>,
    );
    expect(screen.queryByText("expense")).toBeNull();
    expect(screen.queryByText("income")).toBeNull();
    expect(screen.getByLabelText("草稿說明")).toHaveValue("午餐");
    await user.click(screen.getByLabelText("類型"));
    await user.click(await screen.findByRole("option", { name: "收入" }));
    await waitFor(() => {
      expect(screen.getByLabelText("類型")).toHaveTextContent("收入");
    });
    expect(screen.queryByText("income")).toBeNull();
  });

  it("queues PATCH calls and keeps both field changes", async () => {
    const filled = draft({
      missing: [],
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
      choices: {
        tank: [{ id: "cash1", name: "現金" }],
        category: [{ id: "cat-food", name: "餐飲" }],
      },
    });
    let current = filled;
    let releaseFirst: () => void = () => undefined;
    const firstGate = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });
    let calls = 0;
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (_input, init) => {
        calls += 1;
        const body = JSON.parse(String(init?.body || "{}")) as {
          fields: Record<string, unknown>;
        };
        current = {
          ...current,
          fields: { ...current.fields, ...body.fields },
        };
        if (calls === 1) await firstGate;
        return new Response(JSON.stringify({ draft: current }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      });
    render(
      <MemoryRouter>
        <ChatDraftCard
          draft={filled}
          dock="desk"
          onUpdated={() => undefined}
          onSettled={() => undefined}
        />
      </MemoryRouter>,
    );
    act(() => {
      fireEvent.change(screen.getByLabelText("草稿日期"), {
        target: { value: "2026-12-25" },
      });
      fireEvent.blur(screen.getByLabelText("草稿日期"));
      fireEvent.change(screen.getByLabelText("草稿說明"), {
        target: { value: "晚餐" },
      });
      fireEvent.blur(screen.getByLabelText("草稿說明"));
    });
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
    expect(screen.getByRole("button", { name: "同步中…" })).toBeDisabled();
    expect(screen.getByLabelText("草稿日期")).not.toBeDisabled();
    expect(screen.getByLabelText("草稿說明")).not.toBeDisabled();
    releaseFirst();
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });
    await waitFor(() => {
      expect(screen.getByLabelText("草稿日期")).toHaveValue("2026-12-25");
      expect(screen.getByLabelText("草稿說明")).toHaveValue("晚餐");
    });
    expect(fetchMock.mock.calls[0]).toBeDefined();
    expect(fetchMock.mock.calls[1]).toBeDefined();
    expect(
      JSON.parse(
        String((fetchMock.mock.calls[0]?.[1] as RequestInit | undefined)?.body),
      ),
    ).toEqual({ fields: { date: "2026-12-25" } });
    expect(
      JSON.parse(
        String((fetchMock.mock.calls[1]?.[1] as RequestInit | undefined)?.body),
      ),
    ).toEqual({ fields: { description: "晚餐" } });
  });

  it("re-enables draft controls after a failed PATCH", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ error: "改正失敗" }), {
        status: 400,
        headers: { "content-type": "application/json" },
      }),
    );
    render(
      <MemoryRouter>
        <ChatDraftCard
          draft={draft({
            missing: [],
            fields: {
              date: "2026-12-24",
              amount: 120,
              cash_flow: "expense",
              description: "午餐",
            },
          })}
          dock="desk"
          onUpdated={() => undefined}
          onSettled={() => undefined}
        />
      </MemoryRouter>,
    );
    fireEvent.change(screen.getByLabelText("草稿說明"), {
      target: { value: "晚餐" },
    });
    fireEvent.blur(screen.getByLabelText("草稿說明"));
    await waitFor(() => {
      expect(screen.getByText("改正失敗")).toBeInTheDocument();
    });
    expect(screen.getByLabelText("草稿說明")).toHaveValue("午餐");
    expect(screen.getByLabelText("草稿說明")).not.toBeDisabled();
    expect(screen.getByRole("button", { name: "確認入帳" })).not.toBeDisabled();
  });

  it("reverts only the failed queued PATCH and keeps a later optimistic field", async () => {
    const filled = draft({
      missing: [],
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
      choices: {
        tank: [{ id: "cash1", name: "現金" }],
        category: [{ id: "cat-food", name: "餐飲" }],
      },
    });
    let releaseFirst: () => void = () => undefined;
    let releaseSecond: () => void = () => undefined;
    const firstGate = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });
    const secondGate = new Promise<void>((resolve) => {
      releaseSecond = resolve;
    });
    let calls = 0;
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => {
      calls += 1;
      if (calls === 1) await firstGate;
      if (calls === 2) await secondGate;
      return new Response(JSON.stringify({ error: "改正失敗" }), {
        status: 400,
        headers: { "content-type": "application/json" },
      });
    });
    render(
      <MemoryRouter>
        <ChatDraftCard
          draft={filled}
          dock="desk"
          onUpdated={() => undefined}
          onSettled={() => undefined}
        />
      </MemoryRouter>,
    );
    act(() => {
      fireEvent.change(screen.getByLabelText("草稿日期"), {
        target: { value: "2026-12-25" },
      });
      fireEvent.change(screen.getByLabelText("草稿說明"), {
        target: { value: "晚餐" },
      });
      fireEvent.blur(screen.getByLabelText("草稿說明"));
    });
    await waitFor(() => {
      expect(calls).toBe(1);
    });
    expect(screen.getByLabelText("草稿日期")).toHaveValue("2026-12-25");
    expect(screen.getByLabelText("草稿說明")).toHaveValue("晚餐");
    releaseFirst();
    await waitFor(() => {
      expect(screen.getByLabelText("草稿日期")).toHaveValue("2026-12-24");
    });
    expect(screen.getByLabelText("草稿說明")).toHaveValue("晚餐");
    await waitFor(() => {
      expect(calls).toBe(2);
    });
    expect(screen.getByLabelText("草稿說明")).toHaveValue("晚餐");
    releaseSecond();
    await waitFor(() => {
      expect(screen.getByLabelText("草稿說明")).toHaveValue("午餐");
    });
    expect(screen.getByLabelText("草稿日期")).toHaveValue("2026-12-24");
  });

  it("does not overwrite a field the user is still typing", async () => {
    const filled = draft({
      missing: [],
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
      choices: {
        tank: [{ id: "cash1", name: "現金" }],
        category: [{ id: "cat-food", name: "餐飲" }],
      },
    });
    let releaseFirst: () => void = () => undefined;
    const firstGate = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });
    vi.spyOn(globalThis, "fetch").mockImplementation(async (_input, init) => {
      const body = JSON.parse(String(init?.body || "{}")) as {
        fields: Record<string, unknown>;
      };
      await firstGate;
      return new Response(
        JSON.stringify({
          draft: {
            ...filled,
            fields: { ...filled.fields, ...body.fields },
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    });
    render(
      <MemoryRouter>
        <ChatDraftCard
          draft={filled}
          dock="desk"
          onUpdated={() => undefined}
          onSettled={() => undefined}
        />
      </MemoryRouter>,
    );
    fireEvent.change(screen.getByLabelText("草稿日期"), {
      target: { value: "2026-12-25" },
    });
    await waitFor(() => {
      expect(screen.getByLabelText("草稿日期")).toHaveValue("2026-12-25");
    });
    fireEvent.change(screen.getByLabelText("草稿說明"), {
      target: { value: "還在打" },
    });
    expect(screen.getByLabelText("草稿說明")).toHaveValue("還在打");
    releaseFirst();
    await waitFor(() => {
      expect(screen.getByLabelText("草稿日期")).toHaveValue("2026-12-25");
    });
    expect(screen.getByLabelText("草稿說明")).toHaveValue("還在打");
  });

  it("reports the server draft while a later PATCH is still in flight", async () => {
    const filled = draft({
      missing: [],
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
      choices: {
        tank: [{ id: "cash1", name: "現金" }],
        category: [{ id: "cat-food", name: "餐飲" }],
      },
    });
    let releaseFirst: () => void = () => undefined;
    let releaseSecond: () => void = () => undefined;
    const firstGate = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });
    const secondGate = new Promise<void>((resolve) => {
      releaseSecond = resolve;
    });
    let calls = 0;
    const onUpdated = vi.fn();
    vi.spyOn(globalThis, "fetch").mockImplementation(async (_input, init) => {
      calls += 1;
      const body = JSON.parse(String(init?.body || "{}")) as {
        fields: Record<string, unknown>;
      };
      if (calls === 1) {
        await firstGate;
        return new Response(
          JSON.stringify({
            draft: {
              ...filled,
              fields: { ...filled.fields, ...body.fields },
            },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      await secondGate;
      return new Response(JSON.stringify({ error: "改正失敗" }), {
        status: 400,
        headers: { "content-type": "application/json" },
      });
    });
    render(
      <MemoryRouter>
        <ChatDraftCard
          draft={filled}
          dock="desk"
          onUpdated={onUpdated}
          onSettled={() => undefined}
        />
      </MemoryRouter>,
    );
    act(() => {
      fireEvent.change(screen.getByLabelText("草稿日期"), {
        target: { value: "2026-12-25" },
      });
      fireEvent.change(screen.getByLabelText("草稿說明"), {
        target: { value: "晚餐" },
      });
      fireEvent.blur(screen.getByLabelText("草稿說明"));
    });
    await waitFor(() => {
      expect(calls).toBe(1);
    });
    releaseFirst();
    await waitFor(() => {
      expect(onUpdated).toHaveBeenCalled();
    });
    const reported = onUpdated.mock.calls[0]?.[0] as ChatDraftCardModel;
    expect(reported.fields.date).toBe("2026-12-25");
    expect(reported.fields.description).toBe("午餐");
    expect(screen.getByLabelText("草稿說明")).toHaveValue("晚餐");
    await waitFor(() => {
      expect(calls).toBe(2);
    });
    releaseSecond();
    await waitFor(() => {
      expect(screen.getByLabelText("草稿說明")).toHaveValue("午餐");
    });
    expect(screen.getByLabelText("草稿日期")).toHaveValue("2026-12-25");
    expect(
      onUpdated.mock.calls.every(
        (call) => (call[0] as ChatDraftCardModel).fields.description !== "晚餐",
      ),
    ).toBe(true);
  });

  it("resets invalid amount, quantity, and reinvest inputs on blur", () => {
    const cash = draft({
      missing: [],
      fields: {
        date: "2026-12-24",
        amount: 120,
        cash_flow: "expense",
        description: "午餐",
      },
    });
    const { rerender } = render(
      <MemoryRouter>
        <ChatDraftCard
          draft={cash}
          dock="desk"
          onUpdated={() => undefined}
          onSettled={() => undefined}
        />
      </MemoryRouter>,
    );
    fireEvent.change(screen.getByLabelText("草稿金額"), {
      target: { value: "0" },
    });
    fireEvent.blur(screen.getByLabelText("草稿金額"));
    expect(screen.getByLabelText("草稿金額")).toHaveValue("120");
    fireEvent.change(screen.getByLabelText("草稿金額"), {
      target: { value: "abc" },
    });
    fireEvent.blur(screen.getByLabelText("草稿金額"));
    expect(screen.getByLabelText("草稿金額")).toHaveValue("120");

    rerender(
      <MemoryRouter>
        <ChatDraftCard
          draft={draft({
            id: "draft-buy",
            kind: "personal_invest_buy",
            missing: [],
            fields: {
              date: "2026-12-24",
              amount: 500,
              quantity: 2,
              description: "買進",
            },
          })}
          dock="desk"
          onUpdated={() => undefined}
          onSettled={() => undefined}
        />
      </MemoryRouter>,
    );
    fireEvent.change(screen.getByLabelText("草稿數量"), {
      target: { value: "-1" },
    });
    fireEvent.blur(screen.getByLabelText("草稿數量"));
    expect(screen.getByLabelText("草稿數量")).toHaveValue("2");

    rerender(
      <MemoryRouter>
        <ChatDraftCard
          draft={draft({
            id: "draft-drip",
            kind: "personal_dividend_drip",
            missing: [],
            fields: {
              date: "2026-12-24",
              amount: 80,
              reinvest_quantity: 3,
              description: "再投資",
            },
          })}
          dock="desk"
          onUpdated={() => undefined}
          onSettled={() => undefined}
        />
      </MemoryRouter>,
    );
    fireEvent.change(screen.getByLabelText("草稿再投資股數"), {
      target: { value: "0" },
    });
    fireEvent.blur(screen.getByLabelText("草稿再投資股數"));
    expect(screen.getByLabelText("草稿再投資股數")).toHaveValue("3");

    rerender(
      <MemoryRouter>
        <ChatDraftCard
          draft={draft({
            id: "draft-pnl",
            kind: "portfolio_capital",
            missing: [],
            fields: {
              date: "2026-12-24",
              amount: -40,
              capital_kind: "pnl",
              description: "損益",
            },
          })}
          dock="desk"
          onUpdated={() => undefined}
          onSettled={() => undefined}
        />
      </MemoryRouter>,
    );
    fireEvent.change(screen.getByLabelText("草稿金額"), {
      target: { value: "0" },
    });
    fireEvent.blur(screen.getByLabelText("草稿金額"));
    expect(screen.getByLabelText("草稿金額")).toHaveValue("-40");
  });

  it("uses DateField, defaults a blank date to today, and shows bank tank labels", () => {
    const ymd = utcInstantToLocalYmd(Date.now(), "Asia/Taipei");
    render(
      <MemoryRouter>
        <ChatDraftCard
          draft={draft({
            missing: [],
            fields: {
              amount: 120,
              cash_flow: "expense",
              description: "午餐",
              source_funding_id: "t-cathay",
              tank_name: "(帳號)(TWD) 國泰世華銀行 · 活存",
            },
            choices: {
              tank: [
                { id: "t-first", name: "(帳號)(TWD) 第一銀行 · 活存" },
                { id: "t-cathay", name: "(帳號)(TWD) 國泰世華銀行 · 活存" },
              ],
            },
          })}
          dock="phone"
          onUpdated={() => undefined}
          onSettled={() => undefined}
        />
      </MemoryRouter>,
    );
    expect(
      screen.getByText("日期預設為當天。", { exact: false }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("草稿日期")).toHaveValue(ymd);
    expect(screen.getByLabelText("水箱")).toHaveTextContent(
      "國泰世華銀行 · 活存",
    );
  });

  it("coalesces multiple rapid field edits while a PATCH is in flight into one follow-up PATCH", async () => {
    const filled = draft({
      missing: [],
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
      choices: {
        tank: [{ id: "cash1", name: "現金" }],
        category: [{ id: "cat-food", name: "餐飲" }],
      },
    });
    let current = filled;
    let releaseFirst: () => void = () => undefined;
    const firstGate = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });
    let calls = 0;
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (_input, init) => {
        calls += 1;
        const body = JSON.parse(String(init?.body || "{}")) as {
          fields: Record<string, unknown>;
        };
        current = {
          ...current,
          fields: { ...current.fields, ...body.fields },
        };
        if (calls === 1) await firstGate;
        return new Response(JSON.stringify({ draft: current }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      });
    render(
      <MemoryRouter>
        <ChatDraftCard
          draft={filled}
          dock="desk"
          onUpdated={() => undefined}
          onSettled={() => undefined}
        />
      </MemoryRouter>,
    );
    act(() => {
      fireEvent.change(screen.getByLabelText("草稿日期"), {
        target: { value: "2026-12-25" },
      });
      fireEvent.change(screen.getByLabelText("草稿說明"), {
        target: { value: "晚餐" },
      });
      fireEvent.blur(screen.getByLabelText("草稿說明"));
      fireEvent.change(screen.getByLabelText("草稿金額"), {
        target: { value: "250" },
      });
      fireEvent.blur(screen.getByLabelText("草稿金額"));
    });
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
    expect(screen.getByRole("button", { name: "同步中…" })).toBeDisabled();
    releaseFirst();
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "確認入帳" }),
      ).not.toBeDisabled();
    });
    expect(
      JSON.parse(
        String((fetchMock.mock.calls[0]?.[1] as RequestInit | undefined)?.body),
      ),
    ).toEqual({ fields: { date: "2026-12-25" } });
    expect(
      JSON.parse(
        String((fetchMock.mock.calls[1]?.[1] as RequestInit | undefined)?.body),
      ),
    ).toEqual({
      fields: { description: "晚餐", amount: 250, principal: 250 },
    });
  });

  it("shows 入帳中… while confirming and does not revert a key overridden by a queued edit", async () => {
    const filled = draft({
      missing: [],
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
      choices: {
        tank: [{ id: "cash1", name: "現金" }],
        category: [{ id: "cat-food", name: "餐飲" }],
      },
    });
    let releaseFirst: () => void = () => undefined;
    let releaseConfirm: () => void = () => undefined;
    const firstGate = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });
    const confirmGate = new Promise<void>((resolve) => {
      releaseConfirm = resolve;
    });
    let calls = 0;
    const onSettled = vi.fn();
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith("/confirm")) {
        await confirmGate;
        return new Response(
          JSON.stringify({ result: { view_path: "/personal?tx=1" } }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      calls += 1;
      const body = JSON.parse(String(init?.body || "{}")) as {
        fields: Record<string, unknown>;
      };
      if (calls === 1) {
        await firstGate;
        return new Response(JSON.stringify({ error: "改正失敗" }), {
          status: 400,
          headers: { "content-type": "application/json" },
        });
      }
      return new Response(
        JSON.stringify({
          draft: { ...filled, fields: { ...filled.fields, ...body.fields } },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    });
    render(
      <MemoryRouter>
        <ChatDraftCard
          draft={filled}
          dock="desk"
          onUpdated={() => undefined}
          onSettled={onSettled}
        />
      </MemoryRouter>,
    );
    act(() => {
      fireEvent.change(screen.getByLabelText("草稿說明"), {
        target: { value: "晚餐" },
      });
      fireEvent.blur(screen.getByLabelText("草稿說明"));
      fireEvent.change(screen.getByLabelText("草稿說明"), {
        target: { value: "宵夜" },
      });
      fireEvent.blur(screen.getByLabelText("草稿說明"));
    });
    await waitFor(() => {
      expect(calls).toBe(1);
    });
    releaseFirst();
    await waitFor(() => {
      expect(calls).toBe(2);
    });
    await waitFor(() => {
      expect(screen.getByLabelText("草稿說明")).toHaveValue("宵夜");
    });
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "確認入帳" }),
      ).not.toBeDisabled();
    });
    fireEvent.click(screen.getByRole("button", { name: "確認入帳" }));
    expect(screen.getByRole("button", { name: "入帳中…" })).toBeDisabled();
    releaseConfirm();
    await waitFor(() => {
      expect(onSettled).toHaveBeenCalledWith({
        status: "confirmed",
        viewPath: "/personal?tx=1",
      });
    });
  });

  it("cancels cleanly while a PATCH is in flight without flushing queued edits or calling onUpdated", async () => {
    const filled = draft({
      missing: [],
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
      choices: {
        tank: [{ id: "cash1", name: "現金" }],
        category: [{ id: "cat-food", name: "餐飲" }],
      },
    });
    let releasePatch: () => void = () => undefined;
    const patchGate = new Promise<void>((resolve) => {
      releasePatch = resolve;
    });
    const onUpdated = vi.fn();
    const onSettled = vi.fn();
    let patchCalls = 0;
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (input, init) => {
        const url = String(input);
        if (url.endsWith("/cancel")) {
          return new Response(JSON.stringify({ draft: { id: "draft-1" } }), {
            status: 200,
            headers: { "content-type": "application/json" },
          });
        }
        patchCalls += 1;
        const body = JSON.parse(String(init?.body || "{}")) as {
          fields: Record<string, unknown>;
        };
        await patchGate;
        return new Response(
          JSON.stringify({
            draft: {
              ...filled,
              fields: { ...filled.fields, ...body.fields },
            },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      });
    render(
      <MemoryRouter>
        <ChatDraftCard
          draft={filled}
          dock="desk"
          onUpdated={onUpdated}
          onSettled={onSettled}
        />
      </MemoryRouter>,
    );
    act(() => {
      fireEvent.change(screen.getByLabelText("草稿日期"), {
        target: { value: "2026-12-25" },
      });
      fireEvent.change(screen.getByLabelText("草稿說明"), {
        target: { value: "晚餐" },
      });
      fireEvent.blur(screen.getByLabelText("草稿說明"));
    });
    await waitFor(() => {
      expect(patchCalls).toBe(1);
    });
    fireEvent.click(screen.getByRole("button", { name: "取消" }));
    await waitFor(() => {
      expect(onSettled).toHaveBeenCalledWith({ status: "cancelled" });
    });
    releasePatch();
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(patchCalls).toBe(1);
    expect(onUpdated).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("allows explicit confirm after a failed PATCH has already rolled back", async () => {
    const filled = draft({
      missing: [],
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
      choices: {
        tank: [{ id: "cash1", name: "現金" }],
        category: [{ id: "cat-food", name: "餐飲" }],
      },
    });
    let confirmCalls = 0;
    const onSettled = vi.fn();
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      if (String(input).endsWith("/confirm")) {
        confirmCalls += 1;
        return new Response(
          JSON.stringify({ result: { view_path: "/personal?tx=1" } }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      return new Response(JSON.stringify({ error: "改正失敗" }), {
        status: 400,
        headers: { "content-type": "application/json" },
      });
    });
    render(
      <MemoryRouter>
        <ChatDraftCard
          draft={filled}
          dock="desk"
          onUpdated={() => undefined}
          onSettled={onSettled}
        />
      </MemoryRouter>,
    );
    fireEvent.change(screen.getByLabelText("草稿說明"), {
      target: { value: "晚餐" },
    });
    fireEvent.blur(screen.getByLabelText("草稿說明"));
    await waitFor(() => {
      expect(screen.getByText("改正失敗")).toBeInTheDocument();
    });
    expect(screen.getByLabelText("草稿說明")).toHaveValue("午餐");
    fireEvent.click(screen.getByRole("button", { name: "確認入帳" }));
    await waitFor(() => {
      expect(confirmCalls).toBe(1);
    });
    expect(onSettled).toHaveBeenCalledWith({
      status: "confirmed",
      viewPath: "/personal?tx=1",
    });
  });

  it("aborts confirm without posting if a drained PATCH leaves missing fields", async () => {
    const filled = draft({
      missing: [],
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
      choices: {
        tank: [{ id: "cash1", name: "現金" }],
        category: [{ id: "cat-food", name: "餐飲" }],
      },
    });
    let confirmCalls = 0;
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      if (String(input).endsWith("/confirm")) {
        confirmCalls += 1;
        return new Response(
          JSON.stringify({ result: { view_path: "/personal?tx=1" } }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      return new Response(
        JSON.stringify({
          draft: { ...filled, missing: ["category"] },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    });
    render(
      <MemoryRouter>
        <ChatDraftCard
          draft={filled}
          dock="desk"
          onUpdated={() => undefined}
          onSettled={() => undefined}
        />
      </MemoryRouter>,
    );
    fireEvent.change(screen.getByLabelText("草稿說明"), {
      target: { value: "晚餐" },
    });
    fireEvent.blur(screen.getByLabelText("草稿說明"));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "確認入帳" })).toBeDisabled();
    });
    expect(confirmCalls).toBe(0);
  });

  it("lets the user close an expired draft", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ draft: { id: "draft-1" } }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
    const onSettled = vi.fn();
    render(
      <MemoryRouter>
        <ChatDraftCard
          draft={draft({ expires_at: Date.now() - 1000, missing: [] })}
          dock="desk"
          onUpdated={() => undefined}
          onSettled={onSettled}
        />
      </MemoryRouter>,
    );
    expect(
      screen.getByText("草稿已過期，請關閉後重新說一次。"),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "關閉" }));
    await waitFor(() => {
      expect(onSettled).toHaveBeenCalledWith({ status: "cancelled" });
    });
  });

  it("renders draft card and settled link in English and switches live to zh-TW", async () => {
    const { i18n } = await import("@/shared/i18n");
    const { ChatDraftResultLink } = await import("./ChatDraftCard");
    await act(async () => {
      await i18n.changeLanguage("en");
    });
    render(
      <MemoryRouter>
        <ChatDraftCard
          draft={draft({ missing: [] })}
          dock="desk"
          onUpdated={() => undefined}
          onSettled={() => undefined}
        />
        <ChatDraftResultLink
          viewPath="/personal?tx=tx-1"
          onNavigate={() => undefined}
        />
      </MemoryRouter>,
    );
    expect(
      screen.getByRole("button", { name: "Confirm & post" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        (_, el) =>
          el?.tagName === "P" && el.textContent === "Posted. View entry",
      ),
    ).toBeInTheDocument();

    await act(async () => {
      await i18n.changeLanguage("zh-TW");
    });
    expect(
      screen.getByRole("button", { name: "確認入帳" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        (_, el) =>
          el?.tagName === "P" && el.textContent === "已入帳。查看這筆紀錄",
      ),
    ).toBeInTheDocument();
  });

  it("uses grouped PersonalCategorySelect for personal_cash and filters by cash_flow", async () => {
    const user = userEvent.setup();
    setPersonalReadsReady(false);
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      groups: [
        { id: "g-food", name: "餐飲", updated_at: 1, is_deleted: 0 },
        { id: "g-trans", name: "交通", updated_at: 1, is_deleted: 0 },
        { id: "g-salary", name: "薪資", updated_at: 1, is_deleted: 0 },
      ],
      categories: [
        {
          id: "cat-food-other",
          group_id: "g-food",
          name: "其他",
          type: "expense",
          updated_at: 1,
          is_deleted: 0,
        },
        {
          id: "cat-trans-other",
          group_id: "g-trans",
          name: "其他",
          type: "expense",
          updated_at: 1,
          is_deleted: 0,
        },
        {
          id: "cat-food-lunch",
          group_id: "g-food",
          name: "午餐",
          type: "expense",
          updated_at: 1,
          is_deleted: 0,
        },
        {
          id: "cat-salary",
          group_id: "g-salary",
          name: "月薪",
          type: "income",
          updated_at: 1,
          is_deleted: 0,
        },
      ],
    });
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ draft: draft({ missing: [] }) }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );

    const Wrapper = createQueryClientWrapper();
    render(
      <Wrapper>
        <MemoryRouter>
          <ChatDraftCard
            draft={draft({
              missing: ["category"],
              fields: {
                date: "2026-12-24",
                amount: 120,
                cash_flow: "expense",
                description: "其他",
              },
              choices: {
                category: [
                  { id: "cat-food-other", name: "餐飲 · 其他" },
                  { id: "cat-trans-other", name: "交通 · 其他" },
                ],
              },
            })}
            dock="desk"
            onUpdated={() => undefined}
            onSettled={() => undefined}
          />
        </MemoryRouter>
      </Wrapper>,
    );

    await user.click(screen.getByRole("combobox", { name: "科目" }));
    expect(await screen.findByText("餐飲")).toBeInTheDocument();
    expect(screen.getByText("交通")).toBeInTheDocument();
    expect(screen.getAllByRole("option", { name: "其他 (支出)" })).toHaveLength(
      2,
    );
    expect(
      screen.getByRole("option", { name: "午餐 (支出)" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("option", { name: "月薪 (收入)" }),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole("option", { name: "午餐 (支出)" }));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalled();
    });
    expect(
      JSON.parse(
        String((fetchMock.mock.calls[0]?.[1] as RequestInit | undefined)?.body),
      ),
    ).toEqual({
      fields: { category_id: "cat-food-lunch", category_name: "餐飲 · 午餐" },
    });
  });

  it("groups personal tank options by bank and restricts to backend draft choices", async () => {
    const user = userEvent.setup();
    setPersonalReadsReady(false);
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      banks: [
        {
          id: "b-cathay",
          name: "國泰世華銀行",
          typical_statement_day: null,
          updated_at: 1,
          is_deleted: 0,
        },
        {
          id: "b-first",
          name: "第一銀行",
          typical_statement_day: null,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      fundingLocations: [
        {
          id: "t-cathay",
          name: "活存",
          kind: "bank_account",
          bank_id: "b-cathay",
          currency: "TWD",
          balance: 5000,
          card_last4: null,
          can_pay: 1,
          updated_at: 1,
          is_deleted: 0,
        },
        {
          id: "t-first-usd",
          name: "外幣活存",
          kind: "bank_account",
          bank_id: "b-first",
          currency: "USD",
          balance: 100,
          card_last4: null,
          can_pay: 1,
          updated_at: 1,
          is_deleted: 0,
        },
        {
          id: "t-cash",
          name: "錢包",
          kind: "cash",
          bank_id: null,
          currency: "TWD",
          balance: 1000,
          card_last4: null,
          can_pay: 1,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
    });
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ draft: draft({ missing: [] }) }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );

    const Wrapper = createQueryClientWrapper();
    render(
      <Wrapper>
        <MemoryRouter>
          <ChatDraftCard
            draft={draft({
              kind: "personal_transfer",
              missing: ["source", "dest"],
              fields: { date: "2026-12-24", amount: 500 },
              choices: {
                source: [
                  { id: "t-cathay", name: "(帳號)(TWD) 國泰世華銀行 · 活存" },
                  { id: "t-cash", name: "(現金)(TWD) 錢包" },
                ],
                dest: [
                  { id: "t-cathay", name: "(帳號)(TWD) 國泰世華銀行 · 活存" },
                  { id: "t-cash", name: "(現金)(TWD) 錢包" },
                ],
              },
            })}
            dock="desk"
            onUpdated={() => undefined}
            onSettled={() => undefined}
          />
        </MemoryRouter>
      </Wrapper>,
    );

    const sourceTrigger = screen.getByRole("combobox", { name: "轉出水箱" });
    await user.click(sourceTrigger);
    const listboxId = sourceTrigger.getAttribute("aria-controls");
    const listbox = listboxId ? document.getElementById(listboxId) : null;
    expect(listbox).not.toBeNull();
    if (!listbox) return;
    expect(within(listbox).getByText("國泰世華銀行")).toBeInTheDocument();
    expect(within(listbox).getByText("其他")).toBeInTheDocument();
    expect(within(listbox).queryByText(/外幣活存/)).not.toBeInTheDocument();
    await user.click(
      within(listbox).getByRole("option", {
        name: "(帳號)(TWD) 國泰世華銀行 · 活存",
      }),
    );
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalled();
    });
    expect(
      JSON.parse(
        String((fetchMock.mock.calls[0]?.[1] as RequestInit | undefined)?.body),
      ),
    ).toEqual({
      fields: {
        source_funding_id: "t-cathay",
        tank_name: "(帳號)(TWD) 國泰世華銀行 · 活存",
      },
    });
  });

  it("falls back to flat draft.choices when QueryClientProvider is present but store is empty", async () => {
    const user = userEvent.setup();
    setPersonalReadsReady(false);
    useFinanceStore.getState().importState({ ...DEFAULT_STATE });

    const Wrapper = createQueryClientWrapper();
    render(
      <Wrapper>
        <MemoryRouter>
          <ChatDraftCard
            draft={draft({
              missing: ["tank", "category"],
              fields: {
                date: "2026-12-24",
                amount: 120,
                cash_flow: "expense",
              },
              choices: {
                tank: [{ id: "cash-1", name: "預設現金" }],
                category: [{ id: "cat-1", name: "預設科目" }],
              },
            })}
            dock="desk"
            onUpdated={() => undefined}
            onSettled={() => undefined}
          />
        </MemoryRouter>
      </Wrapper>,
    );

    await user.click(screen.getByRole("combobox", { name: "水箱" }));
    expect(
      await screen.findByRole("option", { name: "預設現金" }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("combobox", { name: "科目" }));
    expect(
      await screen.findByRole("option", { name: "預設科目" }),
    ).toBeInTheDocument();
  });

  it("falls back to flat tank options when the local store is missing a server-offered tank", async () => {
    const user = userEvent.setup();
    setPersonalReadsReady(false);
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      banks: [
        {
          id: "b-cathay",
          name: "國泰世華銀行",
          typical_statement_day: null,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      fundingLocations: [
        {
          id: "t-cathay",
          name: "活存",
          kind: "bank_account",
          bank_id: "b-cathay",
          currency: "TWD",
          balance: 5000,
          card_last4: null,
          can_pay: 1,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
    });

    const Wrapper = createQueryClientWrapper();
    render(
      <Wrapper>
        <MemoryRouter>
          <ChatDraftCard
            draft={draft({
              missing: ["tank"],
              fields: {
                date: "2026-12-24",
                amount: 120,
                cash_flow: "expense",
              },
              choices: {
                tank: [
                  { id: "t-cathay", name: "(帳號)(TWD) 國泰世華銀行 · 活存" },
                  { id: "t-new", name: "(現金)(TWD) 新建錢包" },
                ],
              },
            })}
            dock="desk"
            onUpdated={() => undefined}
            onSettled={() => undefined}
          />
        </MemoryRouter>
      </Wrapper>,
    );

    const trigger = screen.getByRole("combobox", { name: "水箱" });
    await user.click(trigger);
    const listboxId = trigger.getAttribute("aria-controls");
    const listbox = listboxId ? document.getElementById(listboxId) : null;
    expect(listbox).not.toBeNull();
    if (!listbox) return;
    expect(
      within(listbox).getByRole("option", {
        name: "(帳號)(TWD) 國泰世華銀行 · 活存",
      }),
    ).toBeInTheDocument();
    expect(
      within(listbox).getByRole("option", {
        name: "(現金)(TWD) 新建錢包",
      }),
    ).toBeInTheDocument();
  });
});
