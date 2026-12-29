import { describe, expect, it } from "vitest";
import { buildPersonalInvestBuySpendByMonth } from "@/features/month-report/lib/personalInvestMonthStats";
import { buildMonthsForYear } from "@/features/month-report/report.types";
import type {
  Instrument,
  Position,
  Transaction,
} from "@/shared/model/finance/types";

const rates = { TWD: 1, USD: 0.03 };

function inst(
  id: string,
  symbol: string,
  name = symbol,
  deleted = 0,
): Instrument {
  return {
    id,
    symbol,
    name,
    currency: "TWD",
    asset_class: "etf",
    last_price: 100,
    last_price_at: 0,
    updated_at: 0,
    is_deleted: deleted,
  };
}

function pos(id: string, instrument_id: string, deleted = 0): Position {
  return {
    id,
    instrument_id,
    quantity: 1,
    cost_basis: 0,
    updated_at: 0,
    is_deleted: deleted,
  };
}

function tx(
  partial: Partial<Transaction> &
    Pick<Transaction, "id" | "date" | "amount" | "kind">,
): Transaction {
  return {
    category_id: "c",
    source_funding_id: "f",
    dest_funding_id: null,
    description: null,
    currency: "TWD",
    exchange_rate: 1,
    updated_at: 0,
    is_deleted: 0,
    position_id: "pos1",
    ...partial,
  };
}

describe("buildPersonalInvestBuySpendByMonth", () => {
  const months2026 = buildMonthsForYear(2026);
  const months2025 = buildMonthsForYear(2025);

  it("sums buy spend, sell proceeds, and net flow in the same month", () => {
    const rows = buildPersonalInvestBuySpendByMonth({
      transactions: [
        tx({
          id: "b1",
          date: "2026-08-10",
          kind: "buy",
          amount: -5000,
          position_id: "pos1",
        }),
        tx({
          id: "b2",
          date: "2026-08-15",
          kind: "buy",
          amount: -1000,
          position_id: "pos1",
        }),
        tx({
          id: "s1",
          date: "2026-08-20",
          kind: "sell",
          amount: 2000,
          position_id: "pos1",
        }),
      ],
      positions: [pos("pos1", "inst1")],
      instruments: [inst("inst1", "0050", "元大台灣50")],
      rates,
      months: months2026,
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]?.monthSpend["2026.08"]).toBe(6000);
    expect(rows[0]?.monthSell?.["2026.08"]).toBe(2000);
    expect(rows[0]?.monthNet?.["2026.08"]).toBe(4000);
    expect(rows[0]?.label).toContain("0050");
  });

  it("includes sell-only instruments with negative monthNet", () => {
    const rows = buildPersonalInvestBuySpendByMonth({
      transactions: [
        tx({
          id: "s1",
          date: "2026-08-20",
          kind: "sell",
          amount: 2000,
          position_id: "pos1",
        }),
      ],
      positions: [pos("pos1", "inst1")],
      instruments: [inst("inst1", "0050")],
      rates,
      months: months2026,
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]?.monthSpend["2026.08"]).toBe(0);
    expect(rows[0]?.monthSell?.["2026.08"]).toBe(2000);
    expect(rows[0]?.monthNet?.["2026.08"]).toBe(-2000);
  });

  it("splits across months and ignores other year when months filtered", () => {
    const txs = [
      tx({
        id: "b26",
        date: "2026-03-01",
        kind: "buy",
        amount: -1000,
        position_id: "pos1",
      }),
      tx({
        id: "b25",
        date: "2025-03-01",
        kind: "buy",
        amount: -9000,
        position_id: "pos1",
      }),
    ];
    const base = {
      transactions: txs,
      positions: [pos("pos1", "inst1")],
      instruments: [inst("inst1", "2330")],
      rates,
    };
    const y26 = buildPersonalInvestBuySpendByMonth({
      ...base,
      months: months2026,
    });
    const y25 = buildPersonalInvestBuySpendByMonth({
      ...base,
      months: months2025,
    });
    expect(y26[0]?.monthSpend["2026.03"]).toBe(1000);
    expect(y26[0]?.monthSpend["2025.03"]).toBeUndefined();
    expect(y25[0]?.monthSpend["2025.03"]).toBe(9000);
    expect(
      Object.keys(y26[0]?.monthSpend || {}).every((k) => k.startsWith("2026")),
    ).toBe(true);
    expect(
      Object.keys(y25[0]?.monthSpend || {}).every((k) => k.startsWith("2025")),
    ).toBe(true);
  });

  it("excludes soft-deleted tx, instrument, and position", () => {
    const rows = buildPersonalInvestBuySpendByMonth({
      transactions: [
        tx({
          id: "del",
          date: "2026-01-01",
          kind: "buy",
          amount: -1,
          is_deleted: 1,
        }),
        tx({
          id: "ok-pos-gone",
          date: "2026-01-02",
          kind: "buy",
          amount: -2,
          position_id: "pos_del",
        }),
        tx({
          id: "ok-inst-gone",
          date: "2026-01-03",
          kind: "buy",
          amount: -3,
          position_id: "pos_dead_inst",
        }),
      ],
      positions: [pos("pos_del", "inst1", 1), pos("pos_dead_inst", "inst_del")],
      instruments: [inst("inst1", "A"), inst("inst_del", "B", "B", 1)],
      rates,
      months: months2026,
    });
    expect(rows).toHaveLength(0);
  });

  it("excludes dividend, fee, realized and missing position_id", () => {
    const rows = buildPersonalInvestBuySpendByMonth({
      transactions: [
        tx({
          id: "d",
          date: "2026-04-01",
          kind: "dividend",
          amount: 100,
        }),
        tx({ id: "f", date: "2026-04-01", kind: "fee", amount: -10 }),
        tx({
          id: "r",
          date: "2026-04-01",
          kind: "realized",
          amount: 50,
        }),
        tx({
          id: "np",
          date: "2026-04-01",
          kind: "buy",
          amount: -99,
          position_id: null,
        }),
      ],
      positions: [pos("pos1", "inst1")],
      instruments: [inst("inst1", "X")],
      rates,
      months: months2026,
    });
    expect(rows).toHaveLength(0);
  });

  it("converts non-TWD using rates and locked exchange_rate as positive spend", () => {
    const rows = buildPersonalInvestBuySpendByMonth({
      transactions: [
        tx({
          id: "usd",
          date: "2026-06-01",
          kind: "buy",
          amount: -10,
          currency: "USD",
          exchange_rate: 0.05,
          position_id: "pos1",
        }),
      ],
      positions: [pos("pos1", "inst1")],
      instruments: [inst("inst1", "VOO")],
      rates,
      months: months2026,
    });
    // abs(toTWD(-10, USD, locked 0.05)) = 200
    expect(rows[0]?.monthSpend["2026.06"]).toBe(200);
  });
});
