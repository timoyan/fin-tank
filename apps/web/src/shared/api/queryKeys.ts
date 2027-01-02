/**
 * Shared TanStack Query keys for personal read domains (P0) and shared
 * ledger／portfolio reads (P3).
 *
 * The `shared` family is deliberately rooted at `["shared"]` rather than
 * nested under `["personal"]`, so a personal-only sync settle provably cannot
 * invalidate shared lists.
 */
export const queryKeys = {
  personal: {
    all: ["personal"] as const,
    transactions: {
      all: ["personal", "transactions"] as const,
      list: (p: {
        from?: string;
        to?: string;
        categoryId?: string | null;
        fundingId?: string | null;
        positionId?: string | null;
        excludeBuySell?: boolean;
      }) => ["personal", "transactions", "list", p] as const,
    },
    stats: {
      all: ["personal", "stats"] as const,
      year: (year: number) => ["personal", "stats", "year", year] as const,
      investYear: (year: number) =>
        ["personal", "stats", "invest-year", year] as const,
      dividendYear: (year: number) =>
        ["personal", "stats", "dividend-year", year] as const,
      calendar: (month: string) =>
        ["personal", "stats", "calendar", month] as const,
      recent: ["personal", "stats", "recent"] as const,
      netWorth: ["personal", "stats", "net-worth"] as const,
      netWorthHistory: ["personal", "stats", "net-worth-history"] as const,
    },
    catalog: {
      all: ["personal", "catalog"] as const,
      banks: ["personal", "catalog", "banks"] as const,
      funding: ["personal", "catalog", "funding"] as const,
      categories: ["personal", "catalog", "categories"] as const,
      ledgerCategoryTemplates: [
        "personal",
        "catalog",
        "ledger-category-templates",
      ] as const,
      tankTypes: ["personal", "catalog", "tank-types"] as const,
      instruments: ["personal", "catalog", "instruments"] as const,
      positions: ["personal", "catalog", "positions"] as const,
      loans: ["personal", "catalog", "loans"] as const,
      schedules: ["personal", "catalog", "schedules"] as const,
      bankBillPayments: ["personal", "catalog", "bank-bill-payments"] as const,
      retirement: ["personal", "catalog", "retirement"] as const,
    },
  },
  shared: {
    all: ["shared"] as const,
    ledgers: {
      all: ["shared", "ledgers"] as const,
      list: ["shared", "ledgers", "list"] as const,
      /** `useInfiniteQuery` holds every fetched page under this one key. */
      expenses: (ledgerId: string) =>
        ["shared", "ledgers", "expenses", ledgerId] as const,
      /**
       * List／dashboard first-page preview. Separate from `expenses` so a
       * `useQueries` observer cannot overwrite InfiniteData with a nested shape.
       */
      expensesPreview: (ledgerId: string) =>
        ["shared", "ledgers", "expenses", ledgerId, "preview"] as const,
      categories: (ledgerId: string) =>
        ["shared", "ledgers", "categories", ledgerId] as const,
      members: (ledgerId: string) =>
        ["shared", "ledgers", "members", ledgerId] as const,
      participants: (ledgerId: string) =>
        ["shared", "ledgers", "participants", ledgerId] as const,
    },
    portfolio: {
      all: ["shared", "portfolio"] as const,
      books: ["shared", "portfolio", "books"] as const,
      capitalEvents: (bookId: string) =>
        ["shared", "portfolio", "capital-events", bookId] as const,
      holdings: (bookId: string) =>
        ["shared", "portfolio", "holdings", bookId] as const,
      members: (bookId: string) =>
        ["shared", "portfolio", "members", bookId] as const,
      participants: (bookId: string) =>
        ["shared", "portfolio", "participants", bookId] as const,
    },
  },
};
