import { describe, expect, it } from "vitest";
import {
  groupSpendCalendarTxs,
  isSpendCalendarTx,
} from "@/features/month-report/lib/spendCalendar";
import type { Transaction } from "@/shared/model/finance/types";

function tx(
  partial: Partial<Transaction> &
    Pick<Transaction, "id" | "date" | "amount" | "category_id">,
): Transaction {
  return {
    source_funding_id: "f",
    dest_funding_id: null,
    description: null,
    currency: "TWD",
    exchange_rate: 1,
    kind: "cash",
    updated_at: 0,
    is_deleted: 0,
    position_id: null,
    ...partial,
  };
}

describe("isSpendCalendarTx", () => {
  const excluded = new Set(["sys"]);

  it("keeps normal cash and transfers", () => {
    expect(
      isSpendCalendarTx(
        tx({ id: "1", date: "2026-08-01", amount: -10, category_id: "c" }),
        excluded,
      ),
    ).toBe(true);
    expect(
      isSpendCalendarTx(
        tx({
          id: "2",
          date: "2026-08-01",
          amount: -10,
          category_id: "c",
          dest_funding_id: "other",
        }),
        excluded,
      ),
    ).toBe(true);
  });

  it("excludes deleted, buy, sell, and system categories", () => {
    expect(
      isSpendCalendarTx(
        tx({
          id: "1",
          date: "2026-08-01",
          amount: -10,
          category_id: "c",
          is_deleted: 1,
        }),
        excluded,
      ),
    ).toBe(false);
    expect(
      isSpendCalendarTx(
        tx({
          id: "2",
          date: "2026-08-01",
          amount: -10,
          category_id: "c",
          kind: "buy",
        }),
        excluded,
      ),
    ).toBe(false);
    expect(
      isSpendCalendarTx(
        tx({
          id: "3",
          date: "2026-08-01",
          amount: 10,
          category_id: "c",
          kind: "sell",
        }),
        excluded,
      ),
    ).toBe(false);
    expect(
      isSpendCalendarTx(
        tx({ id: "4", date: "2026-08-01", amount: -10, category_id: "sys" }),
        excluded,
      ),
    ).toBe(false);
  });
});

describe("groupSpendCalendarTxs", () => {
  it("buckets by date within month and sorts by updated_at desc", () => {
    const map = groupSpendCalendarTxs(
      [
        tx({
          id: "a",
          date: "2026-08-10",
          amount: -1,
          category_id: "c",
          updated_at: 1,
        }),
        tx({
          id: "b",
          date: "2026-08-10",
          amount: -2,
          category_id: "c",
          updated_at: 9,
        }),
        tx({
          id: "c",
          date: "2026-07-10",
          amount: -3,
          category_id: "c",
          updated_at: 9,
        }),
      ],
      new Set(),
      "2026-08",
    );
    expect(map.get("2026-08-10")?.map((t) => t.id)).toEqual(["b", "a"]);
    expect(map.has("2026-07-10")).toBe(false);
  });
});
