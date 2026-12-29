import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import TankSummary from "@/entities/tank/ui/TankSummary";
import { formatMoney } from "@/shared/lib/formatMoney";
import { useFinanceStore } from "@/shared/model/finance/financeStore";
import { DEFAULT_STATE } from "@/shared/model/finance/persistMerge";
import type { Transaction } from "@/shared/model/finance/types";
import { withQueryClient } from "@/test/withQueryClient";

const get = vi.fn();

vi.mock("@/shared/api/apiClient", () => ({
  api: {
    get: (...args: unknown[]) => get(...args),
  },
}));

function jsonChain<T>(data: T) {
  return { json: () => Promise.resolve(data) };
}

function incomeTx(
  partial: Pick<
    Transaction,
    "id" | "amount" | "source_funding_id" | "currency"
  >,
): Transaction {
  return {
    date: "2026-08-01",
    category_id: "cat1",
    dest_funding_id: null,
    description: null,
    exchange_rate: 1,
    updated_at: 1,
    is_deleted: 0,
    kind: "cash",
    ...partial,
  };
}

const baseBanks = [
  {
    id: "b1",
    name: "國泰世華",
    typical_statement_day: null,
    updated_at: 1,
    is_deleted: 0,
  },
  {
    id: "b2",
    name: "中國信託",
    typical_statement_day: null,
    updated_at: 1,
    is_deleted: 0,
  },
  {
    id: "b3",
    name: "空銀行",
    typical_statement_day: null,
    updated_at: 1,
    is_deleted: 0,
  },
];

/** Store balances match seed txs (materialized; UI no longer projects from ledger). */
const projectedFunding = [
  {
    id: "a1",
    name: "活存",
    kind: "bank_account" as const,
    bank_id: "b1",
    currency: "TWD",
    balance: 1500,
    card_last4: null,
    can_pay: 1,
    updated_at: 1,
    is_deleted: 0,
  },
  {
    id: "c1",
    name: "CUBE",
    kind: "credit_card" as const,
    bank_id: "b1",
    currency: "TWD",
    balance: 0,
    card_last4: "4321",
    can_pay: 1,
    updated_at: 1,
    is_deleted: 0,
  },
  {
    id: "a2",
    name: "外幣",
    kind: "bank_account" as const,
    bank_id: "b2",
    currency: "USD",
    balance: 10,
    card_last4: null,
    can_pay: 1,
    updated_at: 1,
    is_deleted: 0,
  },
  {
    id: "cash1",
    name: "身上現金",
    kind: "cash" as const,
    bank_id: null,
    currency: "TWD",
    balance: 200,
    card_last4: null,
    can_pay: 1,
    updated_at: 1,
    is_deleted: 0,
  },
];

describe("TankSummary bank|other sections", () => {
  beforeEach(() => {
    get.mockReset();
    get.mockImplementation((path: unknown) => {
      const p = String(path);
      if (p.includes("stats/net-worth")) {
        return jsonChain({
          tanks: 1700,
          portfolio: 0,
          shared_books: 0,
          total: 1700,
        });
      }
      return jsonChain({});
    });
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      banks: baseBanks,
      fundingLocations: projectedFunding,
      transactions: [
        incomeTx({
          id: "t1",
          amount: 1500,
          source_funding_id: "a1",
          currency: "TWD",
        }),
        incomeTx({
          id: "t2",
          amount: 200,
          source_funding_id: "cash1",
          currency: "TWD",
        }),
        incomeTx({
          id: "t3",
          amount: 10,
          source_funding_id: "a2",
          currency: "USD",
        }),
      ],
      rates: { rates: { USD: 30 }, updated_at: 1 },
    });
  });

  afterEach(() => {
    cleanup();
  });

  it("renders bank sections, empty bank, other, type labels, and projected balances", () => {
    render(withQueryClient(<TankSummary />));
    expect(screen.getByRole("heading", { name: "國泰世華" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "中國信託" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "空銀行" })).toBeTruthy();
    expect(screen.getByText("尚無帳號")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "其他" })).toBeTruthy();
    expect(screen.getByText("活存")).toBeTruthy();
    expect(screen.getByText("CUBE")).toBeTruthy();
    expect(screen.getByText("身上現金")).toBeTruthy();

    expect(screen.getAllByText("帳號").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("信用卡")).toBeTruthy();
    expect(screen.getByRole("button", { name: /CUBE/ })).toHaveStyle({
      width: "fit-content",
    });
    expect(
      screen.getByRole("button", { name: /CUBE/ }).parentElement,
    ).toHaveStyle({ alignItems: "stretch" });
    expect(screen.getByRole("button", { name: /活存/ })).toHaveStyle({
      width: "fit-content",
    });
    expect(screen.getByRole("button", { name: /身上現金/ })).toHaveStyle({
      width: "fit-content",
    });
    expect(screen.queryByText("僅作支付選擇")).toBeNull();
    // 類型標籤僅銀行區塊；勿把「身上現金」名稱誤判成「現金」標籤
    expect(screen.queryByText("現金", { exact: true })).toBeNull();
    expect(screen.queryByText("自訂", { exact: true })).toBeNull();

    expect(
      screen.getAllByText(formatMoney(1500, "TWD")).length,
    ).toBeGreaterThanOrEqual(1);
    expect(
      screen.getAllByText(formatMoney(200, "TWD")).length,
    ).toBeGreaterThanOrEqual(1);
    expect(
      screen.getAllByText(formatMoney(10, "USD")).length,
    ).toBeGreaterThanOrEqual(1);
    // 信用卡列無主金額數字列（僅名稱＋「信用卡」標籤）
    expect(
      screen.getByText("CUBE").closest(".glass-panel-light")?.textContent,
    ).not.toMatch(/NT\$\s*[\d,]+/);
  });

  it("hides amounts then restores projected balances", () => {
    render(withQueryClient(<TankSummary />));
    expect(
      screen.getAllByText(formatMoney(1500, "TWD")).length,
    ).toBeGreaterThanOrEqual(1);
    fireEvent.click(screen.getByRole("button", { name: "隱藏金額與卡號" }));
    expect(screen.queryByText(formatMoney(1500, "TWD"))).toBeNull();
    expect(screen.getAllByText(/•••••/).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: "顯示金額與卡號" }));
    expect(
      screen.getAllByText(formatMoney(1500, "TWD")).length,
    ).toBeGreaterThanOrEqual(1);
    expect(
      screen.getAllByText(formatMoney(200, "TWD")).length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("hides 其他 when no cash/other locations", () => {
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      banks: [
        {
          id: "b1",
          name: "國泰世華",
          typical_statement_day: null,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      fundingLocations: [
        {
          id: "a1",
          name: "活存",
          kind: "bank_account",
          bank_id: "b1",
          currency: "TWD",
          balance: 0,
          card_last4: null,
          can_pay: 1,
          updated_at: 1,
          is_deleted: 0,
        },
      ],
      transactions: [
        incomeTx({
          id: "t1",
          amount: 1000,
          source_funding_id: "a1",
          currency: "TWD",
        }),
      ],
    });
    render(withQueryClient(<TankSummary />));
    expect(screen.queryByRole("heading", { name: "其他" })).toBeNull();
  });

  it("keeps header/net-worth outside bank scroll region (FR-007/FR-008)", () => {
    render(withQueryClient(<TankSummary />));
    const fixed = screen.getByTestId("tank-summary-fixed");
    const scroll = screen.getByTestId("tank-summary-scroll");
    expect(fixed).toContainElement(screen.getByText("財務水箱"));
    expect(fixed).toContainElement(screen.getByText(/淨資產總計/));
    expect(scroll).not.toContainElement(screen.getByText("財務水箱"));
    expect(scroll).toContainElement(
      screen.getByRole("heading", { name: "國泰世華" }),
    );
  });
});

describe("TankSummary catalog read path (100)", () => {
  function mockCatalog(
    banks: unknown[],
    fundingLocations: unknown[],
    options: { banksFails?: boolean } = {},
  ) {
    get.mockImplementation((path: unknown) => {
      const p = String(path);
      if (p === "banks") {
        if (options.banksFails) {
          return { json: () => Promise.reject(new Error("boom")) };
        }
        return jsonChain({ banks });
      }
      if (p === "funding") return jsonChain({ fundingLocations });
      if (p.includes("stats/net-worth")) {
        return jsonChain({
          tanks: 0,
          portfolio: 0,
          shared_books: 0,
          total: 0,
        });
      }
      return jsonChain({});
    });
  }

  beforeEach(() => {
    get.mockReset();
    useFinanceStore.getState().importState({
      ...DEFAULT_STATE,
      banks: baseBanks,
      fundingLocations: projectedFunding,
      transactions: [],
      rates: { rates: { USD: 30 }, updated_at: 1 },
    });
  });

  afterEach(() => {
    cleanup();
  });

  it("issues no catalog request while logged out", () => {
    mockCatalog([], []);
    render(withQueryClient(<TankSummary />));
    const paths = get.mock.calls.map((call) => String(call[0]));
    expect(paths).not.toContain("banks");
    expect(paths).not.toContain("funding");
  });

  it("renders server-only rows once the catalog loads", async () => {
    mockCatalog(
      [
        {
          id: "b9",
          name: "台新銀行",
          typical_statement_day: null,
          updated_at: 10,
          is_deleted: 0,
        },
      ],
      [
        {
          id: "a9",
          name: "數位帳戶",
          kind: "bank_account",
          bank_id: "b9",
          currency: "TWD",
          balance: 4321,
          card_last4: null,
          can_pay: 1,
          updated_at: 10,
          is_deleted: 0,
        },
      ],
    );

    render(withQueryClient(<TankSummary userId="u1" />));

    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "台新銀行" })).toBeTruthy(),
    );
    expect(screen.getByText("數位帳戶")).toBeTruthy();
    expect(
      screen.getAllByText(formatMoney(4321, "TWD")).length,
    ).toBeGreaterThanOrEqual(1);
    // Store-only rows survive the overlay.
    expect(screen.getByRole("heading", { name: "國泰世華" })).toBeTruthy();
  });

  it("applies the LWW overlay: newer server row wins, newer local row stays", async () => {
    mockCatalog(
      [
        {
          id: "b1",
          name: "國泰世華（伺服器）",
          typical_statement_day: null,
          updated_at: 99,
          is_deleted: 0,
        },
        {
          id: "b2",
          name: "中國信託（過時）",
          typical_statement_day: null,
          updated_at: 0,
          is_deleted: 0,
        },
      ],
      [],
    );

    render(withQueryClient(<TankSummary userId="u1" />));

    await waitFor(() =>
      expect(
        screen.getByRole("heading", { name: "國泰世華（伺服器）" }),
      ).toBeTruthy(),
    );
    expect(screen.getByRole("heading", { name: "中國信託" })).toBeTruthy();
    expect(
      screen.queryByRole("heading", { name: "中國信託（過時）" }),
    ).toBeNull();
  });

  it("keeps store rows visible when a catalog read fails", async () => {
    mockCatalog([], [], { banksFails: true });

    render(withQueryClient(<TankSummary userId="u1" />));

    await waitFor(() =>
      expect(get.mock.calls.some((call) => String(call[0]) === "banks")).toBe(
        true,
      ),
    );
    expect(screen.getByRole("heading", { name: "國泰世華" })).toBeTruthy();
    expect(screen.getByText("活存")).toBeTruthy();
  });
});
