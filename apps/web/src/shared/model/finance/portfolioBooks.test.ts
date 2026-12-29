import { describe, expect, it } from "vitest";
import {
  computePeriodPnlFromMark,
  getBookCapitalMonthViewsByParty,
  getBookPartyCapitalViews,
  getBookPartyCapitalYearViews,
  getMySharedBooksEquityTwd,
  listActiveSharedBooksForDashboard,
  normalizePortfolioAssetClass,
  portfolioAssetClassLabel,
  roundPct2,
  sumPartyEquity,
} from "@/shared/model/finance/portfolioBooks";
import type {
  PortfolioBook,
  PortfolioCapitalEvent,
  PortfolioMember,
} from "@/shared/model/finance/types";

describe("getBookPartyCapitalViews", () => {
  const members = [
    {
      book_id: "b1",
      user_id: "u1",
      role: "owner" as const,
      nickname: "Timo",
      updated_at: 1,
    },
  ];
  const guests = [
    {
      book_id: "b1",
      id: "g1",
      display_name: "Ellie",
      linked_user_id: null,
      updated_at: 1,
      is_deleted: 0,
    },
  ];

  it("sums contribute withdraw and pnl", () => {
    const views = getBookPartyCapitalViews(
      members,
      guests,
      [
        {
          id: "1",
          book_id: "b1",
          kind: "contribute",
          member_user_id: "u1",
          participant_id: null,
          amount: 100,
          currency: "TWD",
          note: null,
          created_by: null,
          date: "2025-01-01",
          updated_at: 1,
          is_deleted: 0,
        },
        {
          id: "2",
          book_id: "b1",
          kind: "contribute",
          member_user_id: null,
          participant_id: "g1",
          amount: 50,
          currency: "TWD",
          note: null,
          created_by: null,
          date: "2025-01-01",
          updated_at: 1,
          is_deleted: 0,
        },
        {
          id: "3",
          book_id: "b1",
          kind: "pnl",
          member_user_id: "u1",
          participant_id: null,
          amount: 10,
          currency: "TWD",
          note: null,
          created_by: null,
          date: "2025-01-02",
          updated_at: 2,
          is_deleted: 0,
        },
        {
          id: "4",
          book_id: "b1",
          kind: "withdraw",
          member_user_id: null,
          participant_id: "g1",
          amount: 20,
          currency: "TWD",
          note: null,
          created_by: null,
          date: "2025-01-03",
          updated_at: 3,
          is_deleted: 0,
        },
      ],
      "b1",
    );
    const timo = views.find((v) => v.partyKey === "m:u1");
    const ellie = views.find((v) => v.partyKey === "p:g1");
    expect(timo?.capital).toBe(100);
    expect(timo?.pnl).toBe(10);
    expect(timo?.equity).toBe(110);
    expect(timo?.returnPct).toBe(10);
    expect(ellie?.capital).toBe(30);
    expect(ellie?.pnl).toBe(0);
    expect(ellie?.equity).toBe(30);
    expect(ellie?.returnPct).toBe(0);
  });

  it("realistic US equity sheet returns (not integer %)", () => {
    const views = getBookPartyCapitalViews(
      [
        {
          book_id: "b1",
          user_id: "u1",
          role: "owner",
          nickname: "Timo",
          updated_at: 1,
        },
      ],
      [
        {
          book_id: "b1",
          id: "g1",
          display_name: "Ellie",
          linked_user_id: null,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      [
        {
          id: "1",
          book_id: "b1",
          kind: "contribute",
          member_user_id: "u1",
          participant_id: null,
          amount: 72109.8,
          currency: "USD",
          note: null,
          created_by: null,
          date: "2025-01-01",
          updated_at: 1,
          is_deleted: 0,
        },
        {
          id: "2",
          book_id: "b1",
          kind: "contribute",
          member_user_id: null,
          participant_id: "g1",
          amount: 82855.88,
          currency: "USD",
          note: null,
          created_by: null,
          date: "2025-01-01",
          updated_at: 1,
          is_deleted: 0,
        },
        {
          id: "3",
          book_id: "b1",
          kind: "pnl",
          member_user_id: "u1",
          participant_id: null,
          amount: 6199.99,
          currency: "USD",
          note: null,
          created_by: null,
          date: "2025-12-05",
          updated_at: 2,
          is_deleted: 0,
        },
        {
          id: "4",
          book_id: "b1",
          kind: "pnl",
          member_user_id: null,
          participant_id: "g1",
          amount: 3471.87,
          currency: "USD",
          note: null,
          created_by: null,
          date: "2025-12-05",
          updated_at: 2,
          is_deleted: 0,
        },
      ],
      "b1",
    );
    expect(views.find((v) => v.partyKey === "m:u1")?.returnPct).toBe(8.6);
    expect(views.find((v) => v.partyKey === "p:g1")?.returnPct).toBe(4.19);
  });

  it("returnPct null when capital is 0", () => {
    const views = getBookPartyCapitalViews(
      members,
      [],
      [
        {
          id: "1",
          book_id: "b1",
          kind: "pnl",
          member_user_id: "u1",
          participant_id: null,
          amount: 5,
          currency: "TWD",
          note: null,
          created_by: null,
          date: "2025-01-01",
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      "b1",
    );
    expect(views[0].capital).toBe(0);
    expect(views[0].returnPct).toBeNull();
  });
});

describe("getBookPartyCapitalYearViews", () => {
  const members = [
    {
      book_id: "b1",
      user_id: "u1",
      role: "owner" as const,
      nickname: "Timo",
      updated_at: 1,
    },
  ];

  function capEv(
    over: Partial<{
      id: string;
      kind: "contribute" | "withdraw" | "pnl";
      amount: number;
      date: string;
    }>,
  ) {
    return {
      id: over.id || "e",
      book_id: "b1",
      kind: over.kind || "contribute",
      member_user_id: "u1",
      participant_id: null,
      amount: over.amount ?? 0,
      currency: "TWD" as const,
      note: null,
      created_by: null,
      date: over.date || "2025-01-01",
      updated_at: 1,
      is_deleted: 0,
    };
  }

  it("rolls prior equity into next year opening; return uses opening+contribute", () => {
    const views = getBookPartyCapitalYearViews(
      members,
      [],
      [
        capEv({ id: "1", kind: "contribute", amount: 100, date: "2025-03-01" }),
        capEv({ id: "2", kind: "pnl", amount: 15, date: "2025-06-01" }),
        capEv({ id: "3", kind: "withdraw", amount: 5, date: "2025-08-01" }),
        capEv({ id: "4", kind: "contribute", amount: 20, date: "2026-02-01" }),
        capEv({ id: "5", kind: "pnl", amount: 12, date: "2026-09-01" }),
      ],
      "b1",
      { throughYear: 2026 },
    );
    const years = views.find((v) => v.partyKey === "m:u1")?.years || [];
    expect(years.map((y) => y.year)).toEqual([2025, 2026]);

    const y25 = years[0];
    // opening 0 + contribute 100 - withdraw 5 = capital 95; invested 100; pnl 15; equity 110
    expect(y25.opening).toBe(0);
    expect(y25.contribute).toBe(100);
    expect(y25.withdraw).toBe(5);
    expect(y25.capital).toBe(95);
    expect(y25.invested).toBe(100);
    expect(y25.pnl).toBe(15);
    expect(y25.equity).toBe(110);
    expect(y25.returnPct).toBe(15);

    const y26 = years[1];
    // opening 110 + contribute 20 = capital 130; invested 130; pnl 12; equity 142
    expect(y26.opening).toBe(110);
    expect(y26.contribute).toBe(20);
    expect(y26.withdraw).toBe(0);
    expect(y26.capital).toBe(130);
    expect(y26.invested).toBe(130);
    expect(y26.pnl).toBe(12);
    expect(y26.equity).toBe(142);
    expect(y26.returnPct).toBe(roundPct2((12 / 130) * 100));
  });

  it("withdraw does not shrink return denominator", () => {
    const views = getBookPartyCapitalYearViews(
      members,
      [],
      [
        capEv({ id: "1", kind: "contribute", amount: 100, date: "2025-01-01" }),
        capEv({ id: "2", kind: "contribute", amount: 20, date: "2025-02-01" }),
        capEv({ id: "3", kind: "withdraw", amount: 5, date: "2025-03-01" }),
        capEv({ id: "4", kind: "pnl", amount: 15, date: "2025-04-01" }),
      ],
      "b1",
      { throughYear: 2025 },
    );
    const y = views[0].years[0];
    expect(y.capital).toBe(115);
    expect(y.invested).toBe(120);
    expect(y.returnPct).toBe(12.5);
    expect(y.equity).toBe(130);
  });

  it("fills empty intervening years and returnPct null when invested is 0", () => {
    const views = getBookPartyCapitalYearViews(
      members,
      [],
      [capEv({ id: "1", kind: "pnl", amount: 5, date: "2025-01-01" })],
      "b1",
      { throughYear: 2026 },
    );
    const years = views[0].years;
    expect(years).toHaveLength(2);
    expect(years[0].invested).toBe(0);
    expect(years[0].returnPct).toBeNull();
    expect(years[0].equity).toBe(5);
    expect(years[1].opening).toBe(5);
    expect(years[1].contribute).toBe(0);
    expect(years[1].pnl).toBe(0);
    expect(years[1].equity).toBe(5);
  });
});

describe("roundPct2", () => {
  it("rounds returnPct to 2 decimals", () => {
    expect(roundPct2((6199.99 / 72109.8) * 100)).toBe(8.6);
    expect(roundPct2((3471.87 / 82855.88) * 100)).toBe(4.19);
  });
});

describe("computePeriodPnlFromMark", () => {
  it("period pnl = totalCost + availableCash - partyEquitySum", () => {
    expect(sumPartyEquity([{ equity: 100 }, { equity: 200.5 }])).toBe(300.5);
    expect(
      computePeriodPnlFromMark({
        totalCost: 1000,
        availableCash: 50,
        partyEquitySum: 900,
      }),
    ).toBe(150);
    expect(
      computePeriodPnlFromMark({
        totalCost: 800,
        availableCash: 0,
        partyEquitySum: 900,
      }),
    ).toBe(-100);
    expect(
      computePeriodPnlFromMark({
        totalCost: Number.NaN,
        availableCash: 1,
        partyEquitySum: 1,
      }),
    ).toBeNull();
  });
});

describe("normalizePortfolioAssetClass", () => {
  it("accepts stock etf fund and defaults others", () => {
    expect(normalizePortfolioAssetClass("stock")).toBe("stock");
    expect(normalizePortfolioAssetClass("etf")).toBe("etf");
    expect(normalizePortfolioAssetClass("fund")).toBe("fund");
    expect(normalizePortfolioAssetClass(undefined)).toBe("stock");
    expect(normalizePortfolioAssetClass("bond")).toBe("stock");
  });

  it("labels asset classes", () => {
    expect(portfolioAssetClassLabel("etf")).toBe("ETF");
    expect(portfolioAssetClassLabel("fund")).toBe("基金");
    expect(portfolioAssetClassLabel("stock")).toBe("股票");
  });
});

describe("getMySharedBooksEquityTwd", () => {
  const books = [
    {
      id: "b1",
      name: "A",
      currency: "TWD" as const,
      status: "open" as const,
      owner_user_id: "u1",
      sharing_paused: 0 as const,
      sharing_paused_at: null,
      updated_at: 1,
      is_deleted: 0,
    },
    {
      id: "b2",
      name: "B",
      currency: "USD" as const,
      status: "open" as const,
      owner_user_id: "u1",
      sharing_paused: 0 as const,
      sharing_paused_at: null,
      updated_at: 1,
      is_deleted: 0,
    },
    {
      id: "b_gone",
      name: "Gone",
      currency: "TWD" as const,
      status: "open" as const,
      owner_user_id: "u1",
      sharing_paused: 0 as const,
      sharing_paused_at: null,
      updated_at: 1,
      is_deleted: 1,
    },
    {
      id: "b_closed",
      name: "Closed",
      currency: "TWD" as const,
      status: "closed" as const,
      owner_user_id: "u1",
      sharing_paused: 0 as const,
      sharing_paused_at: null,
      updated_at: 1,
      is_deleted: 0,
    },
  ];
  const members = [
    {
      book_id: "b1",
      user_id: "u1",
      role: "owner" as const,
      nickname: "Me",
      updated_at: 1,
    },
    {
      book_id: "b1",
      user_id: "u2",
      role: "editor" as const,
      nickname: "Other",
      updated_at: 1,
    },
    {
      book_id: "b2",
      user_id: "u1",
      role: "owner" as const,
      nickname: "Me",
      updated_at: 1,
    },
    {
      book_id: "b_gone",
      user_id: "u1",
      role: "owner" as const,
      nickname: "Me",
      updated_at: 1,
    },
    {
      book_id: "b_closed",
      user_id: "u1",
      role: "owner" as const,
      nickname: "Me",
      updated_at: 1,
    },
  ];
  const guests = [
    {
      book_id: "b1",
      id: "g1",
      display_name: "Guest",
      linked_user_id: null,
      updated_at: 1,
      is_deleted: 0,
    },
  ];
  const events = [
    {
      id: "1",
      book_id: "b1",
      kind: "contribute" as const,
      member_user_id: "u1",
      participant_id: null,
      amount: 100,
      currency: "TWD" as const,
      note: null,
      created_by: null,
      date: "2026-01-01",
      updated_at: 1,
      is_deleted: 0,
    },
    {
      id: "2",
      book_id: "b1",
      kind: "contribute" as const,
      member_user_id: "u2",
      participant_id: null,
      amount: 999,
      currency: "TWD" as const,
      note: null,
      created_by: null,
      date: "2026-01-01",
      updated_at: 1,
      is_deleted: 0,
    },
    {
      id: "3",
      book_id: "b1",
      kind: "contribute" as const,
      member_user_id: null,
      participant_id: "g1",
      amount: 50,
      currency: "TWD" as const,
      note: null,
      created_by: null,
      date: "2026-01-01",
      updated_at: 1,
      is_deleted: 0,
    },
    {
      id: "4",
      book_id: "b2",
      kind: "contribute" as const,
      member_user_id: "u1",
      participant_id: null,
      amount: 10,
      currency: "USD" as const,
      note: null,
      created_by: null,
      date: "2026-01-01",
      updated_at: 1,
      is_deleted: 0,
    },
    {
      id: "5",
      book_id: "b_gone",
      kind: "contribute" as const,
      member_user_id: "u1",
      participant_id: null,
      amount: 5000,
      currency: "TWD" as const,
      note: null,
      created_by: null,
      date: "2026-01-01",
      updated_at: 1,
      is_deleted: 0,
    },
    {
      id: "6",
      book_id: "b_closed",
      kind: "contribute" as const,
      member_user_id: "u1",
      participant_id: null,
      amount: 99_000_000,
      currency: "TWD" as const,
      note: null,
      created_by: null,
      date: "2026-01-01",
      updated_at: 1,
      is_deleted: 0,
    },
  ];

  it("sums only my member equity across open non-deleted books in TWD", () => {
    // b1: 100 TWD; b2: 10 USD / 0.03125 = 320 TWD; deleted + closed ignored
    expect(
      getMySharedBooksEquityTwd(books, members, guests, events, "u1", {
        USD: 0.03125,
      }),
    ).toBe(420);
  });

  it("excludes closed books from net-worth equity", () => {
    expect(
      getMySharedBooksEquityTwd(
        books.filter((b) => b.id === "b_closed"),
        members,
        guests,
        events,
        "u1",
        { TWD: 1 },
      ),
    ).toBe(0);
  });

  it("returns 0 without userId and ignores guest-only capital", () => {
    expect(
      getMySharedBooksEquityTwd(books, members, guests, events, null, {
        USD: 0.03125,
      }),
    ).toBe(0);
    expect(
      getMySharedBooksEquityTwd(books, members, guests, events, "nobody", {
        USD: 0.03125,
      }),
    ).toBe(0);
  });
});

describe("listActiveSharedBooksForDashboard", () => {
  const book = (
    over: Partial<PortfolioBook> & { id: string; name: string },
  ): PortfolioBook => ({
    currency: "TWD",
    status: "open",
    owner_user_id: "u1",
    sharing_paused: 0,
    sharing_paused_at: null,
    updated_at: 1,
    is_deleted: 0,
    ...over,
  });

  it("lists member books with party holdings and totals, keeps paused and zero equity, excludes closed/deleted/non-member", () => {
    const books = [
      book({ id: "b_new", name: "新", updated_at: 100, sharing_paused: 1 }),
      book({ id: "b_zero", name: "零", updated_at: 50 }),
      book({ id: "b_closed", name: "關", status: "closed", updated_at: 200 }),
      book({ id: "b_del", name: "刪", is_deleted: 1, updated_at: 300 }),
      book({ id: "b_other", name: "別人", updated_at: 400 }),
      book({
        id: "b_usd",
        name: "美金",
        currency: "USD",
        updated_at: 10,
      }),
    ];
    const members: PortfolioMember[] = [
      {
        book_id: "b_new",
        user_id: "u1",
        role: "owner",
        nickname: "我",
        updated_at: 1,
      },
      {
        book_id: "b_new",
        user_id: "u2",
        role: "editor",
        nickname: "夥伴",
        updated_at: 1,
      },
      { book_id: "b_zero", user_id: "u1", role: "editor", updated_at: 1 },
      { book_id: "b_closed", user_id: "u1", role: "owner", updated_at: 1 },
      { book_id: "b_del", user_id: "u1", role: "owner", updated_at: 1 },
      { book_id: "b_other", user_id: "u2", role: "owner", updated_at: 1 },
      { book_id: "b_usd", user_id: "u1", role: "owner", updated_at: 1 },
    ];
    const events: PortfolioCapitalEvent[] = [
      {
        id: "e1",
        book_id: "b_new",
        kind: "contribute",
        member_user_id: "u1",
        participant_id: null,
        amount: 250,
        currency: "TWD",
        note: null,
        created_by: "u1",
        date: "2026-01-01",
        updated_at: 1,
        is_deleted: 0,
      },
      {
        id: "e1b",
        book_id: "b_new",
        kind: "contribute",
        member_user_id: "u2",
        participant_id: null,
        amount: 100,
        currency: "TWD",
        note: null,
        created_by: "u1",
        date: "2026-01-01",
        updated_at: 1,
        is_deleted: 0,
      },
      {
        id: "e2",
        book_id: "b_usd",
        kind: "contribute",
        member_user_id: "u1",
        participant_id: null,
        amount: 10,
        currency: "USD",
        note: null,
        created_by: "u1",
        date: "2026-01-01",
        updated_at: 1,
        is_deleted: 0,
      },
    ];
    const rows = listActiveSharedBooksForDashboard({
      books,
      members,
      participants: [],
      capitalEvents: events,
      userId: "u1",
      rates: { USD: 0.03125 },
    });
    expect(rows.map((r) => r.id)).toEqual(["b_new", "b_zero", "b_usd"]);

    expect(rows[0].currency).toBe("TWD");
    expect(rows[0].parties.map((p) => p.label)).toEqual(
      expect.arrayContaining(["我", "夥伴"]),
    );
    expect(rows[0].totalEquity).toBe(350);
    expect(rows[0].totalEquityTwd).toBe(350);
    expect(rows[0].parties.every((p) => p.equityTwd === p.equity)).toBe(true);

    expect(rows[1].parties).toHaveLength(1);
    expect(rows[1].totalEquity).toBe(0);
    expect(rows[1].totalEquityTwd).toBe(0);

    expect(rows[2].currency).toBe("USD");
    expect(rows[2].parties[0].equity).toBe(10);
    expect(rows[2].parties[0].equityTwd).toBe(320);
    expect(rows[2].totalEquity).toBe(10);
    expect(rows[2].totalEquityTwd).toBe(320);
  });

  it("sets equityTwd null when USD rate missing", () => {
    const books = [
      book({ id: "b_usd", name: "美金", currency: "USD", updated_at: 1 }),
    ];
    const members: PortfolioMember[] = [
      { book_id: "b_usd", user_id: "u1", role: "owner", updated_at: 1 },
    ];
    const events: PortfolioCapitalEvent[] = [
      {
        id: "e2",
        book_id: "b_usd",
        kind: "contribute",
        member_user_id: "u1",
        participant_id: null,
        amount: 10,
        currency: "USD",
        note: null,
        created_by: "u1",
        date: "2026-01-01",
        updated_at: 1,
        is_deleted: 0,
      },
    ];
    const rows = listActiveSharedBooksForDashboard({
      books,
      members,
      participants: [],
      capitalEvents: events,
      userId: "u1",
      rates: {},
    });
    expect(rows).toHaveLength(1);
    expect(rows[0].parties[0].equity).toBe(10);
    expect(rows[0].parties[0].equityTwd).toBeNull();
    expect(rows[0].totalEquityTwd).toBeNull();
  });

  it("respects limit 5", () => {
    const books = Array.from({ length: 7 }, (_, i) =>
      book({
        id: `b${i}`,
        name: `B${i}`,
        updated_at: i + 1,
      }),
    );
    const members: PortfolioMember[] = books.map((b) => ({
      book_id: b.id,
      user_id: "u1",
      role: "owner" as const,
      updated_at: 1,
    }));
    const rows = listActiveSharedBooksForDashboard({
      books,
      members,
      participants: [],
      capitalEvents: [],
      userId: "u1",
      rates: {},
      limit: 5,
    });
    expect(rows).toHaveLength(5);
    expect(rows[0].id).toBe("b6");
  });

  it("when membersReady, empty members does not trust books scope (eviction)", () => {
    const books = [book({ id: "b1", name: "Gone", updated_at: 2 })];
    const rows = listActiveSharedBooksForDashboard({
      books,
      members: [],
      participants: [],
      capitalEvents: [],
      userId: "u1",
      rates: {},
      membersReady: true,
    });
    expect(rows).toHaveLength(0);
  });
});

describe("getBookCapitalMonthViewsByParty", () => {
  const members = [
    {
      book_id: "b1",
      user_id: "u1",
      role: "owner" as const,
      nickname: "Timo",
      updated_at: 1,
    },
  ];

  function capEv(
    over: Partial<{
      id: string;
      kind: "contribute" | "withdraw" | "pnl";
      amount: number;
      date: string;
      member_user_id: string | null;
      participant_id: string | null;
    }>,
  ): PortfolioCapitalEvent {
    return {
      id: over.id || "e",
      book_id: "b1",
      kind: over.kind || "contribute",
      member_user_id:
        over.member_user_id !== undefined ? over.member_user_id : "u1",
      participant_id:
        over.participant_id !== undefined ? over.participant_id : null,
      amount: over.amount ?? 0,
      currency: "TWD" as const,
      note: null,
      created_by: null,
      date: over.date || "2025-01-01",
      updated_at: 1,
      is_deleted: 0,
    };
  }

  it("handles basic multi-party grouping and sorting", () => {
    const res = getBookCapitalMonthViewsByParty(
      members,
      [],
      [
        capEv({
          id: "1",
          member_user_id: "u2",
          date: "2025-03-05",
          amount: 200,
        }),
        capEv({
          id: "2",
          member_user_id: "u1",
          date: "2025-01-10",
          amount: 100,
        }),
        capEv({
          id: "3",
          member_user_id: "u1",
          date: "2025-01-15",
          kind: "pnl",
          amount: 10,
        }),
        capEv({
          id: "4",
          member_user_id: "u2",
          date: "2025-03-20",
          kind: "withdraw",
          amount: 50,
        }),
      ],
      "b1",
    );
    expect(res.partyKeys).toEqual(["m:u1", "m:u2"]);
    expect(res.rows).toHaveLength(3); // 01, 02, 03 -> reversed: 03, 02, 01

    // March
    expect(res.rows[0].month).toBe("2025-03");
    expect(res.rows[0].parties.get("m:u1")).toEqual({
      pnl: 0,
      netCw: 0,
      equity: 110,
    });
    expect(res.rows[0].parties.get("m:u2")).toEqual({
      pnl: 0,
      netCw: 150,
      equity: 150,
    });

    // Feb
    expect(res.rows[1].month).toBe("2025-02");
    expect(res.rows[1].parties.get("m:u1")).toEqual({
      pnl: 0,
      netCw: 0,
      equity: 110,
    });
    expect(res.rows[1].parties.get("m:u2")).toEqual({
      pnl: 0,
      netCw: 0,
      equity: undefined,
    });

    // Jan
    expect(res.rows[2].month).toBe("2025-01");
    expect(res.rows[2].parties.get("m:u1")).toEqual({
      pnl: 10,
      netCw: 100,
      equity: 110,
    });
    expect(res.rows[2].parties.get("m:u2")).toEqual({
      pnl: 0,
      netCw: 0,
      equity: undefined,
    });
  });

  it("empty events return empty result", () => {
    const res = getBookCapitalMonthViewsByParty(members, [], [], "b1");
    expect(res.partyKeys).toEqual([]);
    expect(res.rows).toEqual([]);
  });

  it("handles a single party with empty middle month", () => {
    const res = getBookCapitalMonthViewsByParty(
      members,
      [],
      [
        capEv({ id: "1", date: "2025-01-01", amount: 100 }),
        capEv({ id: "2", date: "2025-03-01", amount: 50 }),
      ],
      "b1",
    );
    expect(res.rows).toHaveLength(3); // 03, 02, 01
    expect(res.rows[1].month).toBe("2025-02");
    expect(res.rows[1].parties.get("m:u1")).toEqual({
      pnl: 0,
      netCw: 0,
      equity: 100,
    });
  });
});
