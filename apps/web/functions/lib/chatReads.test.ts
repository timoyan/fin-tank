/** @vitest-environment node */
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  chatPrior,
  chatReadTools,
  chatSystemPrompt,
  chatToolArgs,
  chatUserText,
  priorEndedWithImageSummary,
  priorFromRead,
  runChatRead,
} from "./chatReads";
import { currentTaipeiMonth } from "./mcp/projections";
import { SpendCalendarOverflowError } from "./mcp/spendCalendar";

const mocks = vi.hoisted(() => ({
  getMonthStats: vi.fn(),
  getYearCashflowStats: vi.fn(),
  listSpendCalendarMonth: vi.fn(),
  loadExchangeRates: vi.fn(),
  personalPositionsMarketTwd: vi.fn(),
  listFundingLocations: vi.fn(),
  listSharedLedgers: vi.fn(),
  getLedgerSettlementView: vi.fn(),
  listLedgerExpenses: vi.fn(),
  listLedgerParties: vi.fn(),
  readPortfolioHoldings: vi.fn(),
  readDividendYear: vi.fn(),
  readLoans: vi.fn(),
  readRetirementSummary: vi.fn(),
  readNetWorthHistory: vi.fn(),
  sharedEquityForUser: vi.fn(),
}));

vi.mock("./mcp/projections", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./mcp/projections")>()),
  getMonthStats: mocks.getMonthStats,
  loadExchangeRates: mocks.loadExchangeRates,
  personalPositionsMarketTwd: mocks.personalPositionsMarketTwd,
}));
vi.mock("./mcp/catalog", () => ({
  listFundingLocations: mocks.listFundingLocations,
}));
vi.mock("./mcp/ledgerReads", () => ({
  listSharedLedgers: mocks.listSharedLedgers,
  getLedgerSettlementView: mocks.getLedgerSettlementView,
  listLedgerExpenses: mocks.listLedgerExpenses,
  listLedgerParties: mocks.listLedgerParties,
}));
vi.mock("./mcp/yearStats", () => ({
  getYearCashflowStats: mocks.getYearCashflowStats,
}));
vi.mock("./mcp/investYearStats", () => ({ getInvestYearStats: vi.fn() }));
vi.mock("./mcp/spendCalendar", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./mcp/spendCalendar")>()),
  listSpendCalendarMonth: mocks.listSpendCalendarMonth,
}));
vi.mock("./chatReadDomains", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./chatReadDomains")>()),
  readPortfolioHoldings: mocks.readPortfolioHoldings,
  readDividendYear: mocks.readDividendYear,
  readLoans: mocks.readLoans,
  readRetirementSummary: mocks.readRetirementSummary,
  readNetWorthHistory: mocks.readNetWorthHistory,
}));
vi.mock("./sharedEquity", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./sharedEquity")>()),
  sharedEquityForUser: mocks.sharedEquityForUser,
}));

const db = {} as D1Database;

beforeEach(() => {
  for (const m of Object.values(mocks)) m.mockReset();
});

describe("chatUserText", () => {
  it("trims a string and drops blanks", () => {
    expect(chatUserText({ text: "  hi  " })).toBe("hi");
    expect(chatUserText({ text: "        " })).toBe("");
    expect(chatUserText(null)).toBe("");
    expect(chatUserText({ text: 1 })).toBe("");
  });
});

describe("chatPrior", () => {
  it("keeps the last 6 items in order", () => {
    const prior = Array.from({ length: 8 }, (_, i) => ({
      role: i % 2 === 0 ? "user" : "assistant",
      text: `t${i}`,
    }));
    expect(chatPrior({ prior }).map((m) => m.content)).toEqual([
      "t2",
      "已回答。金額不可沿用。",
      "t4",
      "已回答。金額不可沿用。",
      "t6",
      "已回答。金額不可沿用。",
    ]);
  });

  it("cuts long text to 800 characters", () => {
    const out = chatPrior({
      prior: [
        { role: "user", text: "a".repeat(900) },
        { role: "assistant", text: "ok" },
      ],
    });
    expect(out[0].content).toHaveLength(800);
  });

  it("cuts by code point, not UTF-16 unit", () => {
    const out = chatPrior({
      prior: [
        { role: "user", text: "😀".repeat(900) },
        { role: "assistant", text: "ok" },
      ],
    });
    expect([...out[0].content]).toHaveLength(800);
    expect(out[0].content).toBe("😀".repeat(800));
  });

  it("drops junk and keeps the valid pair", () => {
    const out = chatPrior({
      prior: [
        { role: "user", text: "hi" },
        { role: "system", text: "x" },
        { role: "tool", text: "x" },
        { role: "user", text: "   " },
        { role: "user" },
        null,
        { role: "assistant", text: " ok " },
      ],
    });
    expect(out).toEqual([
      { role: "user", content: "hi" },
      { role: "assistant", content: "已回答。金額不可沿用。" },
    ]);
  });

  it("starts on a user and ends on an assistant", () => {
    const prior = Array.from({ length: 7 }, (_, i) => ({
      role: i % 2 === 0 ? "user" : "assistant",
      text: `t${i}`,
    }));
    const out = chatPrior({ prior });
    expect(out.map((m) => m.content)).toEqual([
      "t2",
      "已回答。金額不可沿用。",
      "t4",
      "已回答。金額不可沿用。",
    ]);
    expect(out.map((m) => m.role)).toEqual([
      "user",
      "assistant",
      "user",
      "assistant",
    ]);
  });

  it("collapses consecutive same-role items, keeping the later", () => {
    expect(
      chatPrior({
        prior: [
          { role: "user", text: "u1" },
          { role: "user", text: "u2" },
          { role: "assistant", text: "a" },
        ],
      }),
    ).toEqual([
      { role: "user", content: "u2" },
      { role: "assistant", content: "已回答。金額不可沿用。" },
    ]);
    expect(
      chatPrior({
        prior: [
          { role: "user", text: "u1" },
          { role: "user", text: "u2" },
        ],
      }),
    ).toEqual([]);
  });

  it("is empty when prior is missing or not an array", () => {
    expect(chatPrior({})).toEqual([]);
    expect(chatPrior({ prior: "hi" })).toEqual([]);
    expect(chatPrior(null)).toEqual([]);
  });

  it("drops years and amounts from earlier replies", () => {
    expect(
      chatPrior({
        prior: [
          { role: "user", text: "溫哥華帳本" },
          { role: "assistant", text: "2027 溫哥華 支出 325525" },
        ],
      }),
    ).toEqual([
      { role: "user", content: "溫哥華帳本" },
      { role: "assistant", content: "已回答。金額不可沿用。" },
    ]);
  });

  it("uses priorFromRead on context and ignores assistant text amounts", () => {
    const context = JSON.stringify([
      {
        ledgers: [
          { name: "東京", start_date: "2026-03-01" },
          { name: "溫哥華", start_date: "2027-01-01" },
        ],
      },
    ]);
    expect(
      chatPrior({
        prior: [
          { role: "user", text: "有哪些帳" },
          {
            role: "assistant",
            text: "支出 999999",
            context,
          },
        ],
      }),
    ).toEqual([
      { role: "user", content: "有哪些帳" },
      {
        role: "assistant",
        content: "東京（2026-03-01）、溫哥華（2027-01-01）",
      },
    ]);
  });

  it("system prompt says not to reuse earlier numbers", () => {
    expect(chatSystemPrompt()).toContain("不能沿用前面回答裡的數字");
    expect(chatSystemPrompt()).toContain("待選清單");
    expect(chatSystemPrompt()).toContain("已選定");
    expect(chatSystemPrompt()).toContain("括號前的名稱原文");
  });

  it("accepts colloquial questions and still requires tools plus Taipei today", () => {
    const prompt = chatSystemPrompt(Date.parse("2026-12-20T04:00:00Z"));
    expect(prompt).toContain("需要數字時先呼叫工具");
    expect(prompt).toContain("今天日期是台北當天");
    expect(prompt).toContain("花比較兇");
    expect(prompt).toContain("吃飯大概花多少");
    expect(prompt).toContain("list_chat_catalog");
  });

  it("treats a non-string context as no tool result", () => {
    expect(
      chatPrior({
        prior: [
          { role: "user", text: "問" },
          { role: "assistant", text: "支出 1", context: 1 },
        ],
      })[1].content,
    ).toBe("已回答。金額不可沿用。");
  });

  it("preserves assistant image summary after hasImage user turns (capped at 1200 code points)", () => {
    const longEmoji = "🍜".repeat(1300);
    const out = chatPrior({
      prior: [
        {
          role: "user",
          text: "[使用者附上一張圖片]",
          hasImage: true,
        },
        { role: "assistant", text: longEmoji },
      ],
    });
    expect(out).toEqual([
      { role: "user", content: "[使用者附上一張圖片]" },
      { role: "assistant", content: `圖片摘要：${"🍜".repeat(1200)}` },
    ]);
    expect(priorEndedWithImageSummary(out)).toBe(true);

    const withText = chatPrior({
      prior: [
        { role: "user", text: "幫我看這張收據", hasImage: true },
        { role: "assistant", text: "圖片摘要：星巴克 150 元" },
      ],
    });
    expect(withText[1].content).toBe("圖片摘要：星巴克 150 元");
    expect(priorEndedWithImageSummary(withText)).toBe(true);

    const enPrior = chatPrior(
      {
        prior: [
          { role: "user", text: "Check receipt", hasImage: true },
          { role: "assistant", text: "image summary: Starbucks 150" },
        ],
      },
      "en",
    );
    expect(enPrior[1].content).toBe("Image summary: Starbucks 150");
    expect(priorEndedWithImageSummary(enPrior)).toBe(true);

    const jaPrior = chatPrior(
      {
        prior: [
          { role: "user", text: "レシート確認", hasImage: true },
          { role: "assistant", text: "画像要約：スタバ 500円" },
        ],
      },
      "ja",
    );
    expect(jaPrior[1].content).toBe("画像要約：スタバ 500円");
    expect(priorEndedWithImageSummary(jaPrior)).toBe(true);

    const koPrior = chatPrior(
      {
        prior: [
          { role: "user", text: "영수증 확인", hasImage: true },
          { role: "assistant", text: "이미지 요약: 스타벅스 5000원" },
        ],
      },
      "ko",
    );
    expect(koPrior[1].content).toBe("이미지 요약: 스타벅스 5000원");
    expect(priorEndedWithImageSummary(koPrior)).toBe(true);

    const placeholderOnly = chatPrior({
      prior: [
        { role: "user", text: "[使用者附上一張圖片]" },
        { role: "assistant", text: "全聯 320 元" },
      ],
    });
    expect(placeholderOnly[1].content).toBe("圖片摘要：全聯 320 元");
    expect(priorEndedWithImageSummary(placeholderOnly)).toBe(true);
  });

  it("keeps PRIOR_ASSISTANT for normal non-image turns and uses priorFromRead when tool context exists", () => {
    const normal = chatPrior({
      prior: [
        { role: "user", text: "這個月花多少？" },
        { role: "assistant", text: "本月支出 5000 元" },
      ],
    });
    expect(normal[1].content).toBe("已回答。金額不可沿用。");
    expect(priorEndedWithImageSummary(normal)).toBe(false);

    const context = JSON.stringify({
      ledgers: [{ name: "東京", start_date: "2026-03-01" }],
    });
    const withContext = chatPrior({
      prior: [
        { role: "user", text: "這張跟哪本有關", hasImage: true },
        { role: "assistant", text: "星巴克 150 元", context },
      ],
    });
    expect(withContext[1].content).toBe("東京（2026-03-01）");
    expect(priorEndedWithImageSummary(withContext)).toBe(false);
  });

  it("treats empty tool context ('[]' or blank) as no tool context after an image turn", () => {
    const emptyArr = chatPrior({
      prior: [
        { role: "user", text: "[使用者附上一張圖片]", hasImage: true },
        { role: "assistant", text: "星巴克 150 元", context: "[]" },
      ],
    });
    expect(emptyArr[1].content).toBe("圖片摘要：星巴克 150 元");
    expect(priorEndedWithImageSummary(emptyArr)).toBe(true);

    const blankCtx = chatPrior({
      prior: [
        { role: "user", text: "[使用者附上一張圖片]", hasImage: true },
        { role: "assistant", text: "全聯 320 元", context: "   " },
      ],
    });
    expect(blankCtx[1].content).toBe("圖片摘要：全聯 320 元");
    expect(priorEndedWithImageSummary(blankCtx)).toBe(true);
  });

  it("handles precedingUserHadImage edge cases for consecutive turns and junk entries", () => {
    // (a) consecutive user turns: later plain user turn overrides earlier image turn
    const twoUsers = chatPrior({
      prior: [
        { role: "user", text: "[使用者附上一張圖片]", hasImage: true },
        { role: "user", text: "一般文字問題" },
        { role: "assistant", text: "本月支出 5000 元" },
      ],
    });
    expect(twoUsers).toEqual([
      { role: "user", content: "一般文字問題" },
      { role: "assistant", content: "已回答。金額不可沿用。" },
    ]);
    expect(priorEndedWithImageSummary(twoUsers)).toBe(false);

    // (b) junk/blank entries between image user turn and assistant still preserve summary
    const withJunk = chatPrior({
      prior: [
        { role: "user", text: "[使用者附上一張圖片]", hasImage: true },
        null,
        { role: "system", text: "ignored" },
        { role: "user", text: "   " },
        { role: "assistant", text: "7-11 85 元" },
      ],
    });
    expect(withJunk).toEqual([
      { role: "user", content: "[使用者附上一張圖片]" },
      { role: "assistant", content: "圖片摘要：7-11 85 元" },
    ]);
    expect(priorEndedWithImageSummary(withJunk)).toBe(true);

    // (c) consecutive assistant turns: does not leak assistant1, keeps assistant2 as PRIOR_ASSISTANT
    const twoAssistants = chatPrior({
      prior: [
        { role: "user", text: "[使用者附上一張圖片]", hasImage: true },
        { role: "assistant", text: "星巴克 150 元" },
        { role: "assistant", text: "後續回答 999 元" },
      ],
    });
    expect(twoAssistants).toEqual([
      { role: "user", content: "[使用者附上一張圖片]" },
      { role: "assistant", content: "已回答。金額不可沿用。" },
    ]);
    expect(priorEndedWithImageSummary(twoAssistants)).toBe(false);
  });
});

describe("priorFromRead", () => {
  const cleared = "已回答。金額不可沿用。";

  it("joins name and start_date in walk order", () => {
    expect(
      priorFromRead(
        JSON.stringify({
          ledgers: [
            { name: "東京", start_date: "2026-03-01" },
            { name: "溫哥華", start_date: "2027-01-01" },
          ],
        }),
      ),
    ).toBe("東京（2026-03-01）、溫哥華（2027-01-01）");
  });

  it("keeps the book name when the payload has amounts", () => {
    expect(
      priorFromRead(
        JSON.stringify({
          ledgers: [
            {
              name: "東京",
              start_date: "2026-03-01",
              expense_twd: 300,
              settlement: [{ name: "小明", paid_twd: 300, net_twd: 200 }],
            },
          ],
        }),
      ),
    ).toBe("已選定：東京（2026-03-01）。金額不可沿用。");
  });

  it("keeps at most 20 names and 800 code points", () => {
    const ledgers = Array.from({ length: 21 }, (_, i) => ({
      name: `帳${i}`,
      start_date: "2026-01-01",
    }));
    const text = priorFromRead(JSON.stringify({ ledgers }));
    expect(text.split("、")).toHaveLength(20);
    expect(text).not.toContain("帳20");
    const long = priorFromRead(
      JSON.stringify({ ledgers: [{ name: "名".repeat(900) }] }),
    );
    expect([...long].length).toBe(800);
  });

  it("clears a balances payload with numbers", () => {
    expect(
      priorFromRead(
        JSON.stringify({
          net_worth_twd: 1000,
          tanks: [{ name: "現金", balance: 100 }],
        }),
      ),
    ).toBe(cleared);
  });

  it("clears an empty name list", () => {
    expect(priorFromRead(JSON.stringify({ ledgers: [] }))).toBe(cleared);
    expect(priorFromRead("not json")).toBe(cleared);
  });
});

describe("chatToolArgs", () => {
  it("always returns a JSON object string", () => {
    expect(chatToolArgs({ month: "2026-09" })).toBe('{"month":"2026-09"}');
    expect(chatToolArgs('{"year":"2026"}')).toBe('{"year":"2026"}');
    expect(chatToolArgs("month: 2026-09")).toBe('{"month":"2026-09"}');
    expect(chatToolArgs("from 2025-11 to 2026-01")).toBe(
      '{"month":"2025-11","from":"2025-11","to":"2026-01"}',
    );
    expect(chatToolArgs("year 2025")).toBe('{"year":"2025"}');
    expect(chatToolArgs("garbage")).toBe("{}");
    expect(chatToolArgs(undefined)).toBe("{}");
  });

  it("keeps a non-JSON ledger name for get_ledger_settlement", () => {
    expect(chatToolArgs("2026 東京", "get_ledger_settlement")).toBe(
      '{"name":"2026 東京"}',
    );
    expect(chatToolArgs("2026 東京", "get_ledger_expenses")).toBe(
      '{"name":"2026 東京"}',
    );
    expect(chatToolArgs("2026 東京", "get_year_cashflow")).toBe(
      '{"year":"2026"}',
    );
  });
});

describe("chat clock", () => {
  it("pins 今年 to the Taipei year", () => {
    const year = currentTaipeiMonth().slice(0, 4);
    expect(chatSystemPrompt()).toContain(`今年是 ${year}`);
    const yearTool = chatReadTools().find(
      (tool) => tool.function.name === "get_year_cashflow",
    );
    const props = yearTool
      ? (yearTool.function.parameters.properties as {
          year?: { description: string };
        })
      : undefined;
    expect(props?.year?.description).toContain(year);
  });
});

describe("runChatRead", () => {
  it("passes the logged-in user id and strips _source", async () => {
    mocks.getMonthStats.mockResolvedValue({ month: "2026-11", _source: "d1" });
    const out = await runChatRead(db, "u1", "get_month_stats", {
      month: "2026-11",
    });
    expect(mocks.getMonthStats).toHaveBeenCalledWith(db, "u1", "2026-11");
    expect(JSON.parse(out)).toEqual({ month: "2026-11" });
  });

  it("drops by_category from year cashflow months", async () => {
    mocks.getYearCashflowStats.mockResolvedValue({
      year: 2026,
      months: [
        {
          month: "2026-11",
          income_twd: 100,
          expense_twd: 40,
          net_twd: 60,
          investment_pnl_twd: 5,
          by_category: [{ category_id: "c1", amount: 40 }],
        },
      ],
    });
    const out = await runChatRead(db, "u1", "get_year_cashflow", {});
    expect(out).not.toContain("by_category");
    expect(JSON.parse(out).months[0]).toEqual({
      month: "2026-11",
      income_twd: 100,
      expense_twd: 40,
      net_twd: 60,
      investment_pnl_twd: 5,
    });
  });

  it("accepts JSON-string arguments", async () => {
    mocks.getMonthStats.mockResolvedValue({ month: "2026-11" });
    await runChatRead(db, "u1", "get_month_stats", '{"month":"2026-11"}');
    expect(mocks.getMonthStats).toHaveBeenCalledWith(db, "u1", "2026-11");
  });

  it("rejects an invalid month without querying", async () => {
    for (const month of ["2026-13", "2026-00", ""]) {
      expect(await runChatRead(db, "u1", "get_month_stats", { month })).toBe(
        "month 須為 YYYY-MM",
      );
    }
    expect(mocks.getMonthStats).not.toHaveBeenCalled();
  });

  it("uses the Taipei year when year is omitted; blank is invalid", async () => {
    mocks.getYearCashflowStats.mockResolvedValue({ year: 0, months: [] });
    await runChatRead(db, "u1", "get_year_cashflow", {});
    expect(mocks.getYearCashflowStats).toHaveBeenCalledWith(
      db,
      "u1",
      Number(currentTaipeiMonth().slice(0, 4)),
    );
    expect(await runChatRead(db, "u1", "get_year_cashflow", { year: "" })).toBe(
      "year 須為 1970-2100 的四位數字",
    );
    expect(mocks.getYearCashflowStats).toHaveBeenCalledTimes(1);
  });

  describe("get_year_cashflow from/to", () => {
    const row = (month: string) => ({
      month,
      income_twd: 1,
      expense_twd: 2,
      net_twd: -1,
      investment_pnl_twd: 0,
      by_category: [{ category_id: "c1" }],
    });
    const run = (args: Record<string, unknown>) =>
      runChatRead(db, "u1", "get_year_cashflow", args);

    it("slices a span across a year boundary, one call per year", async () => {
      mocks.getYearCashflowStats.mockImplementation(async (_d, _u, y) => ({
        year: y,
        months:
          y === 2025
            ? [row("2025-10"), row("2025-11"), row("2025-12")]
            : [row("2026-01"), row("2026-02")],
      }));
      const out = await run({ from: "2025-11", to: "2026-01" });
      const d = JSON.parse(out);
      expect(d.from).toBe("2025-11");
      expect(d.to).toBe("2026-01");
      expect(d.months.map((m: { month: string }) => m.month)).toEqual([
        "2025-11",
        "2025-12",
        "2026-01",
      ]);
      expect(out).not.toContain("by_category");
      expect(mocks.getYearCashflowStats).toHaveBeenCalledTimes(2);
      expect(mocks.getYearCashflowStats).toHaveBeenNthCalledWith(
        1,
        db,
        "u1",
        2025,
      );
      expect(mocks.getYearCashflowStats).toHaveBeenNthCalledWith(
        2,
        db,
        "u1",
        2026,
      );
    });

    it("rejects bad input without querying", async () => {
      const pair = "from 與 to 須同時提供，格式 YYYY-MM";
      expect(await run({ from: "2025-13", to: "2026-01" })).toBe(pair);
      expect(await run({ from: "2025-11" })).toBe(pair);
      expect(await run({ to: "2026-01" })).toBe(pair);
      expect(await run({ from: 202511, to: "2026-01" })).toBe(pair);
      expect(await run({ from: "2026-02", to: "2026-01" })).toContain("早於");
      expect(await run({ from: "2024-12", to: "2026-01" })).toContain("兩個");
      expect(mocks.getYearCashflowStats).not.toHaveBeenCalled();
    });

    it("queries once for one year, or for a single month", async () => {
      mocks.getYearCashflowStats.mockResolvedValue({
        year: 2025,
        months: [row("2025-03"), row("2025-04")],
      });
      const same = JSON.parse(await run({ from: "2025-03", to: "2025-04" }));
      expect(same.months).toHaveLength(2);
      expect(mocks.getYearCashflowStats).toHaveBeenCalledTimes(1);

      const one = JSON.parse(await run({ from: "2025-04", to: "2025-04" }));
      expect(one.months.map((m: { month: string }) => m.month)).toEqual([
        "2025-04",
      ]);
      expect(mocks.getYearCashflowStats).toHaveBeenCalledTimes(2);
    });

    it("ignores year when from and to are given", async () => {
      mocks.getYearCashflowStats.mockResolvedValue({ year: 0, months: [] });
      await run({ year: "2030", from: "2025-11", to: "2026-01" });
      expect(
        mocks.getYearCashflowStats.mock.calls.map((c) => c[2]).sort(),
      ).toEqual([2025, 2026]);
    });

    it("treats null/empty from and to as omitted: single-year path", async () => {
      mocks.getYearCashflowStats.mockResolvedValue({ year: 2026, months: [] });
      await run({ year: "2026", from: null, to: null });
      await run({ year: "2026", from: "", to: "" });
      expect(mocks.getYearCashflowStats).toHaveBeenCalledTimes(2);
      expect(mocks.getYearCashflowStats).toHaveBeenCalledWith(db, "u1", 2026);
    });

    it("drops months after the current Taipei month, on both paths", async () => {
      const now = currentTaipeiMonth();
      const [y, m] = now.split("-").map(Number);
      const future = `${y}-${String(Math.min(m + 1, 12)).padStart(2, "0")}`;
      // December has no later month in this year; use next year's January.
      const later = m === 12 ? `${y + 1}-01` : future;
      mocks.getYearCashflowStats.mockResolvedValue({
        year: y,
        months: [row(now), row(later)],
      });
      const single = JSON.parse(await run({ year: String(y) }));
      expect(single.months.map((x: { month: string }) => x.month)).toEqual([
        now,
      ]);
      const span = JSON.parse(await run({ from: now, to: later }));
      const spanMonths = span.months.map((x: { month: string }) => x.month);
      expect(spanMonths).toContain(now);
      expect(spanMonths).not.toContain(later);
    });

    it("keeps from/to on the year tool and year-only on get_invest_year", () => {
      const props = (name: string) =>
        chatReadTools().find((t) => t.function.name === name)?.function
          .parameters.properties;
      expect(Object.keys(props("get_year_cashflow") ?? {})).toEqual([
        "year",
        "from",
        "to",
      ]);
      expect(Object.keys(props("get_invest_year") ?? {})).toEqual(["year"]);
    });
  });

  it("turns SpendCalendarOverflowError into its message", async () => {
    const err = new SpendCalendarOverflowError("2026-11");
    mocks.listSpendCalendarMonth.mockRejectedValue(err);
    expect(
      await runChatRead(db, "u1", "list_spend_calendar", { month: "2026-11" }),
    ).toBe(err.message);
  });

  it("digests the spend calendar instead of returning raw rows", async () => {
    const items = Array.from({ length: 30 }, (_, i) => ({
      id: `raw-id-${i}`,
      date: `2026-11-${String((i % 28) + 1).padStart(2, "0")}`,
      amount: -(i + 1),
      currency: "TWD",
      category_id: "c1",
      category_name: i < 20 ? "餐飲" : null,
      dest_funding_id: null,
      description: "x".repeat(100),
      kind: "expense",
      updated_at: 1,
    }));
    mocks.listSpendCalendarMonth.mockResolvedValue({ month: "2026-11", items });
    const out = await runChatRead(db, "u1", "list_spend_calendar", {
      month: "2026-11",
    });
    const d = JSON.parse(out);
    expect(d.count).toBe(30);
    expect(d.largest).toHaveLength(12);
    expect(d.largest[0].amount).toBe(-30);
    expect(d.largest[0].description).toHaveLength(40);
    expect(d.by_category).toEqual([
      { category: "餐飲", currency: "TWD", count: 20, sum: -210 },
      { category: "未分類", currency: "TWD", count: 10, sum: -255 },
    ]);
    expect(out).not.toContain("raw-id");
  });

  it("keeps currencies apart and labels transfers 轉帳", async () => {
    const row = (over: Record<string, unknown>) => ({
      id: "r",
      date: "2026-11-01",
      amount: -10,
      currency: "TWD",
      category_id: "c1",
      category_name: "餐飲",
      dest_funding_id: null,
      description: null,
      kind: "expense",
      updated_at: 1,
      ...over,
    });
    mocks.listSpendCalendarMonth.mockResolvedValue({
      month: "2026-11",
      items: [
        row({}),
        row({ amount: -5, currency: "USD" }),
        row({ amount: -500, kind: "transfer", category_name: "餐飲" }),
        row({ amount: -300, dest_funding_id: "f2", category_name: null }),
      ],
    });
    const d = JSON.parse(
      await runChatRead(db, "u1", "list_spend_calendar", { month: "2026-11" }),
    );
    expect(d.by_category).toEqual([
      { category: "餐飲", currency: "TWD", count: 1, sum: -10 },
      { category: "餐飲", currency: "USD", count: 1, sum: -5 },
      { category: "轉帳", currency: "TWD", count: 2, sum: -800 },
    ]);
    expect(d.largest[0]).toMatchObject({
      amount: -500,
      currency: "TWD",
      kind: "transfer",
      category: "轉帳",
    });
  });

  it("rejects unknown tools and non-object arguments", async () => {
    expect(await runChatRead(db, "u1", "delete_all", {})).toBe("未知工具");
    expect(await runChatRead(db, "u1", "get_month_stats", "nope")).toBe(
      "參數不是 JSON",
    );
    expect(await runChatRead(db, "u1", "get_month_stats", "[]")).toBe(
      "參數不是 JSON",
    );
  });

  it("points the prompt at the three new tools", () => {
    const p = chatSystemPrompt();
    expect(p).toContain("get_balances");
    expect(p).toContain("find_personal_transaction");
    expect(p).toContain("get_ledger_settlement");
    expect(p).toContain("get_ledger_expenses");
    expect(p).toContain("get_year_cashflow");
    expect(p).toContain("必須呼叫 propose_finance_event");
    expect(p).toContain("不可叫使用者回覆「確認」來入帳");
  });
});

describe("get_balances", () => {
  it("computes net worth without the personal snapshot and includes shared books equity", async () => {
    const rates = { USD: 0.03 };
    mocks.loadExchangeRates.mockResolvedValue(rates);
    mocks.personalPositionsMarketTwd.mockResolvedValue(345);
    mocks.sharedEquityForUser.mockResolvedValue(1000);
    mocks.listFundingLocations.mockResolvedValue([
      {
        name: "現金",
        kind: "cash",
        currency: "TWD",
        balance_native: 0,
        balance_twd: 0,
        classification: "asset",
      },
      {
        name: "美金",
        kind: "cash",
        currency: "USD",
        balance_native: 10,
        balance_twd: 12000,
        classification: "asset",
      },
      {
        name: "國泰卡",
        kind: "credit_card",
        currency: "TWD",
        balance_native: -350000,
        balance_twd: -350000,
        classification: "liability",
      },
    ]);
    const out = await runChatRead(db, "u1", "get_balances", {});
    expect(mocks.loadExchangeRates).toHaveBeenCalledWith(db);
    expect(mocks.listFundingLocations).toHaveBeenCalledWith(db, "u1", rates);
    expect(mocks.personalPositionsMarketTwd).toHaveBeenCalledWith(
      db,
      "u1",
      rates,
    );
    expect(mocks.sharedEquityForUser).toHaveBeenCalledWith(db, "u1", rates);
    const d = JSON.parse(out);
    expect(d.shared_books_twd).toBe(1000);
    expect(d.net_worth_twd).toBe(13345);
    expect(d.tanks).toEqual([
      { name: "現金", currency: "TWD", balance: 0 },
      { name: "美金", currency: "USD", balance: 10 },
    ]);
    expect(out).not.toContain("recent_transactions");
    expect(d).not.toHaveProperty("recent_transactions");
  });
});

describe("find_personal_transaction", () => {
  function mockRows(rows: unknown[]) {
    const all = vi.fn().mockResolvedValue({ results: rows });
    const bind = vi.fn().mockReturnValue({ all });
    const prepare = vi.fn().mockReturnValue({ bind });
    return { prepare, bind, all } as unknown as D1Database & {
      prepare: ReturnType<typeof vi.fn>;
      bind: ReturnType<typeof vi.fn>;
      all: ReturnType<typeof vi.fn>;
    };
  }

  it("does not query without a condition or with a bad date", async () => {
    const d1 = mockRows([]);
    expect(await runChatRead(d1, "u1", "find_personal_transaction", {})).toBe(
      "請指出日期、金額、科目或水箱",
    );
    expect(
      await runChatRead(d1, "u1", "find_personal_transaction", {
        date: "2026-13-01",
      }),
    ).toBe("date 須為 YYYY-MM-DD");
    expect(d1.prepare).not.toHaveBeenCalled();
  });

  it("rejects bad filter types without querying", async () => {
    const d1 = mockRows([]);
    expect(
      await runChatRead(d1, "u1", "find_personal_transaction", {
        amount: "一百",
      }),
    ).toBe("amount 須為數字");
    expect(
      await runChatRead(d1, "u1", "find_personal_transaction", {
        category: 1,
      }),
    ).toBe("category 須為文字");
    expect(
      await runChatRead(d1, "u1", "find_personal_transaction", { tank: true }),
    ).toBe("tank 須為文字");
    expect(d1.prepare).not.toHaveBeenCalled();
  });

  it("returns empty items when nothing matches", async () => {
    const d1 = mockRows([]);
    const d = JSON.parse(
      await runChatRead(d1, "u1", "find_personal_transaction", {
        category: "午餐",
      }),
    );
    expect(d).toEqual({ items: [], more: false });
    expect(d1.prepare).toHaveBeenCalled();
  });

  it("caps at 5 items, sets more, and binds the full filter array", async () => {
    const rows = Array.from({ length: 6 }, (_, i) => ({
      date: "2026-11-01",
      amount: i === 0 ? -100 : 50,
      currency: "TWD",
      category_name: "午餐",
      funding_name: "現金",
    }));
    const d1 = mockRows(rows);
    const d = JSON.parse(
      await runChatRead(d1, "u1", "find_personal_transaction", {
        date: "2026-11-01",
        amount: 100,
        category: "午餐",
        tank: "現金",
      }),
    );
    expect(d.items).toHaveLength(5);
    expect(d.more).toBe(true);
    expect(d.items[0].amount).toBe(-100);
    expect(d1.bind.mock.calls[0]).toEqual([
      "u1",
      "2026-11-01",
      "2026-11-01",
      100,
      100,
      "午餐",
      "午餐",
      "現金",
      "現金",
    ]);
    const sql = String(d1.prepare.mock.calls[0][0]);
    expect(sql).toContain("初始化");
    expect(sql).toContain("系統");
    expect(sql).toContain("category_groups");
  });

  it("SQL excludes 初始化 and 系統 before LIMIT", async () => {
    const d1 = mockRows([]);
    await runChatRead(d1, "u1", "find_personal_transaction", {
      category: "午餐",
    });
    const sql = String(d1.prepare.mock.calls[0][0]);
    expect(sql).toContain("初始化");
    expect(sql).toContain("系統");
    const limitAt = sql.indexOf("LIMIT 6");
    expect(sql.indexOf("初始化")).toBeLessThan(limitAt);
    expect(sql.indexOf("系統")).toBeLessThan(limitAt);
  });
});

describe("get_ledger_settlement", () => {
  function twoBooks() {
    mocks.listSharedLedgers.mockResolvedValue({
      ok: true,
      data: [
        { id: "L1", name: "東京", start_date: "2026-03-01", status: "open" },
        {
          id: "L2",
          name: "溫哥華",
          start_date: "2027-01-01",
          status: "open",
        },
      ],
    });
    mocks.getLedgerSettlementView.mockImplementation(
      async (_db: unknown, _userId: string, ledgerId: string) => ({
        ok: true as const,
        data: {
          rows:
            ledgerId === "L1"
              ? [{ user_id: "mem1", paid: 300, share: 100, net: 200 }]
              : [{ user_id: "van", paid: 50, share: 50, net: 0 }],
          expense_count: 1,
          skipped_legacy_count: 0,
          book:
            ledgerId === "L1"
              ? { count: 4, expense_twd: 300, income_twd: 0, net_twd: -300 }
              : { count: 1, expense_twd: 50, income_twd: 0, net_twd: -50 },
        },
      }),
    );
    mocks.listLedgerParties.mockImplementation(
      async (_db: unknown, _userId: string, ledgerId: string) => ({
        ok: true as const,
        data: {
          members:
            ledgerId === "L1"
              ? [{ user_id: "mem1", role: "owner", nickname: "小明" }]
              : [{ user_id: "van", role: "owner", nickname: "阿華" }],
          participants: [],
        },
      }),
    );
  }

  it("returns only the chosen book card and settlement", async () => {
    twoBooks();
    const out = await runChatRead(db, "u1", "get_ledger_settlement", {
      name: "2026 東京",
      user_id: "attacker",
    });
    expect(mocks.getLedgerSettlementView).toHaveBeenCalledTimes(1);
    expect(mocks.getLedgerSettlementView).toHaveBeenCalledWith(db, "u1", "L1");
    const d = JSON.parse(out);
    expect(d.read).toContain("不要補支出");
    expect(d.ledgers).toEqual([
      {
        name: "東京",
        start_date: "2026-03-01",
        end_date: null,
        status: "open",
        count: 4,
        expense_twd: 300,
        income_twd: 0,
        net_twd: -300,
        settlement: [
          { name: "小明", paid_twd: 300, share_twd: 100, net_twd: 200 },
        ],
        settlement_count: 1,
        unsplit_count: 0,
      },
    ]);
    expect(out).not.toContain("溫哥華");
    expect(out).not.toContain("阿華");
    expect(out).not.toContain("mem1");
    expect(out).not.toContain("attacker");
    expect(out).not.toContain("L1");
  });

  it("matches year without a space, a unique substring, and folded case", async () => {
    twoBooks();
    const year = JSON.parse(
      await runChatRead(db, "u1", "get_ledger_settlement", {
        name: "2026東京",
      }),
    );
    expect(year.ledgers[0].name).toBe("東京");

    mocks.getLedgerSettlementView.mockClear();
    const part = JSON.parse(
      await runChatRead(db, "u1", "get_ledger_settlement", { name: "哥華" }),
    );
    expect(part.ledgers[0].name).toBe("溫哥華");

    mocks.listSharedLedgers.mockResolvedValue({
      ok: true,
      data: [{ id: "L9", name: "Tokyo", start_date: "2026-01-01" }],
    });
    mocks.getLedgerSettlementView.mockResolvedValue({
      ok: true,
      data: {
        rows: [],
        expense_count: 0,
        skipped_legacy_count: 0,
        book: { count: 0, expense_twd: 0, income_twd: 0, net_twd: 0 },
      },
    });
    mocks.listLedgerParties.mockResolvedValue({
      ok: true,
      data: { members: [], participants: [] },
    });
    const folded = JSON.parse(
      await runChatRead(db, "u1", "get_ledger_settlement", { name: "tokyo" }),
    );
    expect(folded.ledgers[0].name).toBe("Tokyo");
  });

  it("prefers the full name before stripping 帳本", async () => {
    mocks.listSharedLedgers.mockResolvedValue({
      ok: true,
      data: [
        { id: "a", name: "旅遊", start_date: "2025-01-01" },
        { id: "b", name: "旅遊帳本", start_date: "2026-01-01" },
      ],
    });
    mocks.getLedgerSettlementView.mockResolvedValue({
      ok: true,
      data: {
        rows: [],
        expense_count: 0,
        skipped_legacy_count: 0,
        book: { count: 0, expense_twd: 0, income_twd: 0, net_twd: 0 },
      },
    });
    mocks.listLedgerParties.mockResolvedValue({
      ok: true,
      data: { members: [], participants: [] },
    });
    const out = await runChatRead(db, "u1", "get_ledger_settlement", {
      name: "旅遊帳本",
    });
    expect(mocks.getLedgerSettlementView).toHaveBeenCalledWith(db, "u1", "b");
    expect(JSON.parse(out).ledgers[0].name).toBe("旅遊帳本");
  });

  it("lists the visible book when the name is only 帳本 or a date", async () => {
    mocks.listSharedLedgers.mockResolvedValue({
      ok: true,
      data: [{ id: "L1", name: "旅遊", start_date: "2026-01-01" }],
    });
    const onlyBook = JSON.parse(
      await runChatRead(db, "u1", "get_ledger_settlement", { name: "帳本" }),
    );
    const onlyDate = JSON.parse(
      await runChatRead(db, "u1", "get_ledger_settlement", {
        name: "（2026-01-01）",
      }),
    );
    expect(onlyBook.ledgers).toEqual([
      { name: "旅遊", start_date: "2026-01-01" },
    ]);
    expect(onlyDate.ledgers).toEqual(onlyBook.ledgers);
    expect(onlyBook.ledgers[0]).not.toHaveProperty("expense_twd");
    expect(mocks.getLedgerSettlementView).not.toHaveBeenCalled();
  });

  it("keeps the read error when settlement fails", async () => {
    twoBooks();
    mocks.getLedgerSettlementView.mockResolvedValue({
      ok: false,
      message: "讀不到",
    });
    const d = JSON.parse(
      await runChatRead(db, "u1", "get_ledger_settlement", { name: "東京" }),
    );
    expect(d.ledgers).toEqual([
      { name: "東京", start_date: "2026-03-01", error: "讀不到" },
    ]);
    expect(d.ledgers[0]).not.toHaveProperty("expense_twd");
  });

  it("strips a trailing parenthetical start_date from the chosen name", async () => {
    twoBooks();
    const out = await runChatRead(db, "u1", "get_ledger_settlement", {
      name: "東京（2026-03-01）",
    });
    expect(mocks.getLedgerSettlementView).toHaveBeenCalledWith(db, "u1", "L1");
    expect(JSON.parse(out).ledgers).toEqual([
      expect.objectContaining({ name: "東京", start_date: "2026-03-01" }),
    ]);
  });

  it("lists names only for zero or many matches, and for a blank name", async () => {
    twoBooks();
    const none = JSON.parse(
      await runChatRead(db, "u1", "get_ledger_settlement", {
        name: "火星",
      }),
    );
    expect(none.ledgers).toEqual([
      { name: "東京", start_date: "2026-03-01" },
      { name: "溫哥華", start_date: "2027-01-01" },
    ]);
    expect(mocks.getLedgerSettlementView).not.toHaveBeenCalled();

    mocks.listSharedLedgers.mockResolvedValue({
      ok: true,
      data: [
        { id: "L1", name: "旅遊", start_date: "2025-01-01" },
        { id: "L2", name: "旅遊", start_date: "2026-01-01" },
      ],
    });
    const many = JSON.parse(
      await runChatRead(db, "u1", "get_ledger_settlement", { name: "旅遊" }),
    );
    expect(many.ledgers).toEqual([
      { name: "旅遊", start_date: "2025-01-01" },
      { name: "旅遊", start_date: "2026-01-01" },
    ]);
    expect(many.ledgers[0]).not.toHaveProperty("expense_twd");
    expect(mocks.getLedgerSettlementView).not.toHaveBeenCalled();

    twoBooks();
    const blank = JSON.parse(
      await runChatRead(db, "u1", "get_ledger_settlement", {}),
    );
    expect(blank.ledgers).toEqual([
      { name: "東京", start_date: "2026-03-01" },
      { name: "溫哥華", start_date: "2027-01-01" },
    ]);
    expect(mocks.getLedgerSettlementView).not.toHaveBeenCalled();
  });

  it("suffixes duplicate nicknames on a matched book", async () => {
    mocks.listSharedLedgers.mockResolvedValue({
      ok: true,
      data: [{ id: "L1", name: "旅遊", start_date: "2026-01-01" }],
    });
    mocks.getLedgerSettlementView.mockResolvedValue({
      ok: true,
      data: {
        rows: [
          { user_id: "a", paid: 1, share: 0, net: 1 },
          { user_id: "b", paid: 0, share: 1, net: -1 },
        ],
        expense_count: 1,
        skipped_legacy_count: 0,
        book: { count: 1, expense_twd: 1, income_twd: 0, net_twd: -1 },
      },
    });
    mocks.listLedgerParties.mockResolvedValue({
      ok: true,
      data: {
        members: [
          { user_id: "a", role: "owner", nickname: "小明" },
          { user_id: "b", role: "editor", nickname: "小明" },
        ],
        participants: [],
      },
    });
    const d = JSON.parse(
      await runChatRead(db, "u1", "get_ledger_settlement", { name: "旅遊" }),
    );
    expect(
      d.ledgers[0].settlement.map((r: { name: string }) => r.name),
    ).toEqual(["小明", "小明（2）"]);
  });

  it("does not carry the first book into a later query", async () => {
    twoBooks();
    await runChatRead(db, "u1", "get_ledger_settlement", { name: "東京" });
    mocks.getLedgerSettlementView.mockClear();
    mocks.listLedgerParties.mockClear();
    const out = await runChatRead(db, "u1", "get_ledger_settlement", {
      name: "溫哥華",
    });
    expect(mocks.getLedgerSettlementView).toHaveBeenCalledWith(db, "u1", "L2");
    expect(out).not.toContain("小明");
    expect(out).not.toContain("東京");
    expect(JSON.parse(out).ledgers[0].settlement[0].name).toBe("阿華");
  });

  it("prompt asks for the chosen book name", () => {
    expect(chatSystemPrompt()).toContain("傳選中的帳名");
    expect(chatSystemPrompt()).not.toContain("不要傳名稱");
  });
});

describe("get_ledger_expenses", () => {
  it("returns expense rows for one book and skips list on many matches", async () => {
    mocks.listSharedLedgers.mockResolvedValue({
      ok: true,
      data: [
        { id: "L1", name: "東京", start_date: "2026-03-01" },
        { id: "L2", name: "溫哥華", start_date: "2027-01-01" },
      ],
    });
    mocks.listLedgerExpenses.mockResolvedValue({
      ok: true,
      data: {
        expenses: [
          {
            id: "e1",
            date: "2026-03-02",
            entry_type: "expense",
            amount_twd: 1200,
            amount_foreign: 0,
            foreign_currency: null,
            fee_twd: 0,
            category_id: "c1",
            description: "午餐",
            pay_splits: [],
            cost_shares: [],
            payer_user_id: "mem1",
          },
        ],
        next_cursor: "opaque",
      },
    });
    mocks.listLedgerParties.mockResolvedValue({
      ok: true,
      data: {
        members: [{ user_id: "mem1", role: "owner", nickname: "小明" }],
        participants: [],
      },
    });

    const out = await runChatRead(db, "u1", "get_ledger_expenses", {
      name: "東京",
    });
    expect(mocks.listLedgerExpenses).toHaveBeenCalledWith(db, "u1", "L1", {
      limit: 20,
    });
    const d = JSON.parse(out);
    expect(d.ledgers).toEqual([
      {
        name: "東京",
        start_date: "2026-03-01",
        count: 1,
        expenses: [
          {
            date: "2026-03-02",
            entry_type: "expense",
            amount_twd: 1200,
            description: "午餐",
            payer: "小明",
          },
        ],
        more: true,
      },
    ]);
    expect(d.read).toContain("主要付款人");
    expect(out).not.toContain("e1");
    expect(out).not.toContain("mem1");
    expect(out).not.toContain("L1");
    expect(out).not.toContain("opaque");

    mocks.listLedgerExpenses.mockClear();
    const many = JSON.parse(
      await runChatRead(db, "u1", "get_ledger_expenses", { name: "旅" }),
    );
    expect(mocks.listLedgerExpenses).not.toHaveBeenCalled();
    expect(many.ledgers.every((l: { expenses?: unknown }) => !l.expenses)).toBe(
      true,
    );
  });

  it("lists names for a blank name and does not read expenses", async () => {
    mocks.listSharedLedgers.mockResolvedValue({
      ok: true,
      data: [{ id: "L1", name: "東京", start_date: "2026-03-01" }],
    });
    const blank = JSON.parse(
      await runChatRead(db, "u1", "get_ledger_expenses", { name: "  " }),
    );
    expect(blank.ledgers).toEqual([{ name: "東京", start_date: "2026-03-01" }]);
    expect(mocks.listLedgerExpenses).not.toHaveBeenCalled();
  });

  it("marks an empty book as selected and names a missing payer", async () => {
    mocks.listSharedLedgers.mockResolvedValue({
      ok: true,
      data: [{ id: "L1", name: "東京", start_date: "2026-03-01" }],
    });
    mocks.listLedgerExpenses.mockResolvedValue({
      ok: true,
      data: {
        expenses: [
          {
            id: "e1",
            date: "2026-03-02",
            entry_type: "expense",
            amount_twd: 10,
            description: null,
            payer_user_id: null,
          },
        ],
      },
    });
    mocks.listLedgerParties.mockResolvedValue({
      ok: true,
      data: { members: [], participants: [] },
    });
    const named = JSON.parse(
      await runChatRead(db, "u1", "get_ledger_expenses", { name: "東京" }),
    );
    expect(named.ledgers[0].expenses[0].payer).toBe("未命名");
    expect(named.ledgers[0]).not.toHaveProperty("more");

    mocks.listLedgerExpenses.mockResolvedValue({
      ok: true,
      data: { expenses: [] },
    });
    const empty = await runChatRead(db, "u1", "get_ledger_expenses", {
      name: "東京",
    });
    expect(JSON.parse(empty).ledgers[0].count).toBe(0);
    expect(priorFromRead(empty)).toBe(
      "已選定：東京（2026-03-01）。金額不可沿用。",
    );
  });

  it("returns the read error without expense rows", async () => {
    mocks.listSharedLedgers.mockResolvedValue({
      ok: true,
      data: [{ id: "L1", name: "東京", start_date: "2026-03-01" }],
    });
    mocks.listLedgerExpenses.mockResolvedValue({
      ok: false,
      message: "讀不到",
    });
    mocks.listLedgerParties.mockResolvedValue({
      ok: true,
      data: { members: [], participants: [] },
    });
    const failed = JSON.parse(
      await runChatRead(db, "u1", "get_ledger_expenses", { name: "東京" }),
    );
    expect(failed.ledgers).toEqual([
      {
        name: "東京",
        start_date: "2026-03-01",
        count: 0,
        error: "讀不到",
      },
    ]);
    expect(priorFromRead(JSON.stringify(failed))).toBe(
      "已選定：東京（2026-03-01）。金額不可沿用。",
    );

    mocks.listLedgerExpenses.mockResolvedValue({
      ok: true,
      data: { expenses: [] },
    });
    mocks.listLedgerParties.mockResolvedValue({
      ok: false,
      message: "沒有成員",
    });
    const parties = JSON.parse(
      await runChatRead(db, "u1", "get_ledger_expenses", { name: "東京" }),
    );
    expect(parties.ledgers[0].error).toBe("沒有成員");
    expect(parties.ledgers[0].count).toBe(0);
  });
});

describe("143-chat-ai-enhancements read tools & tx id exposure", () => {
  it("registers all 13 read tools with dynamic year descriptions", () => {
    const tools = chatReadTools(Date.parse("2026-12-20T04:00:00Z"));
    expect(tools).toHaveLength(14);
    const names = tools.map((t) => t.function.name);
    expect(names).toContain("get_portfolio_holdings");
    expect(names).toContain("get_dividend_year");
    expect(names).toContain("get_loans");
    expect(names).toContain("get_retirement_summary");
    expect(names).toContain("get_net_worth_history");
    const divTool = tools.find((t) => t.function.name === "get_dividend_year");
    expect(divTool).toBeDefined();
    const divProps = divTool?.function.parameters.properties as
      | { year?: { description: string } }
      | undefined;
    expect(divProps?.year?.description).toContain("2026");
  });

  it("includes ?tx= link instructions in chatSystemPrompt", () => {
    const prompt = chatSystemPrompt(Date.parse("2026-12-20T04:00:00Z"));
    expect(prompt).toContain("[說明](/personal?tx=<id>)");
    expect(prompt).toContain("get_portfolio_holdings");
    expect(prompt).toContain("get_dividend_year");
    expect(prompt).toContain("get_loans");
    expect(prompt).toContain("get_retirement_summary");
    expect(prompt).toContain("get_net_worth_history");
  });

  it("routes all 5 new domain tools and validates invalid args", async () => {
    mocks.readPortfolioHoldings.mockResolvedValue({ holding_count: 1 });
    mocks.readDividendYear.mockResolvedValue({ year: 2025, total_twd: 100 });
    mocks.readLoans.mockResolvedValue({ filter: "paid_off", count: 0 });
    mocks.readRetirementSummary.mockResolvedValue({ configured: false });
    mocks.readNetWorthHistory.mockResolvedValue({ read_only: true });

    expect(
      JSON.parse(await runChatRead(db, "u1", "get_portfolio_holdings", {})),
    ).toEqual({ holding_count: 1 });
    expect(mocks.readPortfolioHoldings).toHaveBeenCalledWith(db, "u1");

    expect(
      JSON.parse(
        await runChatRead(db, "u1", "get_dividend_year", { year: "2025" }),
      ),
    ).toEqual({ year: 2025, total_twd: 100 });
    expect(mocks.readDividendYear).toHaveBeenCalledWith(db, "u1", 2025);
    expect(
      await runChatRead(db, "u1", "get_dividend_year", { year: "bad" }),
    ).toContain("year 須為");

    expect(
      JSON.parse(
        await runChatRead(db, "u1", "get_loans", { status: "paid_off" }),
      ),
    ).toEqual({ filter: "paid_off", count: 0 });
    expect(mocks.readLoans).toHaveBeenCalledWith(db, "u1", "paid_off");
    expect(
      await runChatRead(db, "u1", "get_loans", { status: "bogus" }),
    ).toContain("status 須為");

    expect(
      JSON.parse(await runChatRead(db, "u1", "get_retirement_summary", {})),
    ).toEqual({ configured: false });
    expect(mocks.readRetirementSummary).toHaveBeenCalledWith(db, "u1");

    expect(
      JSON.parse(
        await runChatRead(db, "u1", "get_net_worth_history", { limit: 6 }),
      ),
    ).toEqual({ read_only: true });
    expect(mocks.readNetWorthHistory).toHaveBeenCalledWith(db, "u1", 6);
    expect(
      await runChatRead(db, "u1", "get_net_worth_history", { limit: 99 }),
    ).toContain("limit 須為");
  });

  it("exposes id in list_spend_calendar only for editable cash rows", async () => {
    mocks.listSpendCalendarMonth.mockResolvedValue({
      month: "2026-12",
      items: [
        {
          id: "tx-cash",
          date: "2026-12-01",
          amount: -250,
          currency: "TWD",
          kind: "cash",
          dest_funding_id: null,
          category_name: "飲食",
          description: "午餐",
        },
        {
          id: "tx-transfer",
          date: "2026-12-02",
          amount: -1000,
          currency: "TWD",
          kind: "transfer",
          dest_funding_id: "f2",
          category_name: null,
          description: "轉帳",
        },
        {
          id: "tx-buy",
          date: "2026-12-03",
          amount: -5000,
          currency: "TWD",
          kind: "buy",
          dest_funding_id: null,
          category_name: "投資",
          description: "買進",
        },
      ],
    });

    const out = JSON.parse(
      await runChatRead(db, "u1", "list_spend_calendar", { month: "2026-12" }),
    );
    const byKind = new Map<string, Record<string, unknown>>(
      out.largest.map((r: Record<string, unknown>) => [String(r.kind), r]),
    );
    expect(byKind.get("cash")?.id).toBe("tx-cash");
    expect(byKind.get("transfer")?.id).toBeUndefined();
    expect(byKind.get("buy")?.id).toBeUndefined();
  });

  it("exposes id on find_personal_transaction rows", async () => {
    const fakeDb = {
      prepare() {
        return {
          bind() {
            return {
              async all() {
                return {
                  results: [
                    {
                      id: "tx-123",
                      date: "2026-12-05",
                      amount: -180,
                      currency: "TWD",
                      category_name: "交通",
                      funding_name: "悠遊卡",
                    },
                  ],
                };
              },
            };
          },
        };
      },
    } as unknown as D1Database;

    const out = JSON.parse(
      await runChatRead(fakeDb, "u1", "find_personal_transaction", {
        date: "2026-12-05",
      }),
    );
    expect(out.items).toEqual([
      {
        id: "tx-123",
        date: "2026-12-05",
        amount: -180,
        currency: "TWD",
        category: "交通",
        tank: "悠遊卡",
      },
    ]);
  });
});
