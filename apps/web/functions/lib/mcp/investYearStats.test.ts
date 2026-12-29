import { describe, expect, it } from "vitest";
import {
  aggregateInvestYearStats,
  formatInvestInstrumentLabel,
} from "./investYearStats";

const rates = { USD: 30 };

function row(
  partial: Partial<Parameters<typeof aggregateInvestYearStats>[1][number]> & {
    date: string;
    amount: number;
  },
) {
  return {
    currency: "TWD",
    exchange_rate: null,
    kind: "buy",
    is_deleted: 0,
    position_id: "pos1",
    instrument_id: "inst1",
    instrument_symbol: "AAA",
    instrument_name: "Alpha",
    position_deleted: 0,
    instrument_deleted: 0,
    ...partial,
  };
}

describe("formatInvestInstrumentLabel", () => {
  it("joins symbol and name", () => {
    expect(formatInvestInstrumentLabel("VOO", "Vanguard")).toBe("VOO Vanguard");
  });
});

describe("aggregateInvestYearStats", () => {
  it("sums buy, sell proceeds, and net TWD by instrument and native totals by currency", () => {
    const out = aggregateInvestYearStats(
      2026,
      [
        row({ date: "2026-03-10", amount: -1000 }),
        row({ date: "2026-03-20", amount: -500 }),
        row({ date: "2026-03-25", amount: 400, kind: "sell" }),
        row({ date: "2026-04-01", amount: 200, kind: "sell" }),
      ],
      rates,
    );
    expect(out.instruments).toHaveLength(1);
    expect(out.instruments[0].month_spend_twd["2026-03"]).toBe(1500);
    expect(out.instruments[0].month_buy_twd["2026-03"]).toBe(1500);
    expect(out.instruments[0].month_sell_twd["2026-03"]).toBe(400);
    expect(out.instruments[0].month_net_twd["2026-03"]).toBe(1100);
    expect(out.instruments[0].month_sell_twd["2026-04"]).toBe(200);
    expect(out.instruments[0].month_net_twd["2026-04"]).toBe(-200);

    expect(out.totals_by_currency.TWD["2026-03"]).toBe(1500);
    expect(out.sell_totals_by_currency.TWD["2026-03"]).toBe(400);
    expect(out.net_totals_by_currency.TWD["2026-03"]).toBe(1100);
    expect(out.sell_totals_by_currency.TWD["2026-04"]).toBe(200);
    expect(out.net_totals_by_currency.TWD["2026-04"]).toBe(-200);
  });

  it("includes sell-only instruments so rotation / liquidation is visible", () => {
    const out = aggregateInvestYearStats(
      2026,
      [
        row({
          date: "2026-05-10",
          amount: 30000,
          kind: "sell",
          instrument_id: "inst_old",
          instrument_symbol: "0050",
          instrument_name: "元大台灣50",
        }),
        row({
          date: "2026-05-12",
          amount: -30000,
          kind: "buy",
          instrument_id: "inst_new",
          instrument_symbol: "2330",
          instrument_name: "台積電",
        }),
      ],
      rates,
    );
    expect(out.instruments).toHaveLength(2);
    const oldInst = out.instruments.find((i) => i.instrument_id === "inst_old");
    const newInst = out.instruments.find((i) => i.instrument_id === "inst_new");
    expect(oldInst?.month_sell_twd["2026-05"]).toBe(30000);
    expect(oldInst?.month_net_twd["2026-05"]).toBe(-30000);
    expect(newInst?.month_buy_twd["2026-05"]).toBe(30000);
    expect(newInst?.month_net_twd["2026-05"]).toBe(30000);
    expect(out.net_totals_by_currency.TWD["2026-05"]).toBe(0);
  });

  it("skips soft-deleted tx / position / instrument", () => {
    const out = aggregateInvestYearStats(
      2026,
      [
        row({ date: "2026-01-01", amount: -1, is_deleted: 1 }),
        row({
          date: "2026-01-02",
          amount: -2,
          position_deleted: 1,
        }),
        row({
          date: "2026-01-03",
          amount: -3,
          instrument_deleted: 1,
        }),
      ],
      rates,
    );
    expect(out.instruments).toHaveLength(0);
    expect(out.totals_by_currency.TWD).toBeUndefined();
  });

  it("converts foreign buys and sells with rates", () => {
    const out = aggregateInvestYearStats(
      2026,
      [
        row({
          date: "2026-02-01",
          amount: -10,
          currency: "USD",
        }),
        row({
          date: "2026-02-15",
          amount: 4,
          currency: "USD",
          kind: "sell",
        }),
      ],
      { USD: 1 / 30 },
    );
    expect(out.instruments[0].month_spend_twd["2026-02"]).toBeCloseTo(300, 5);
    expect(out.instruments[0].month_sell_twd["2026-02"]).toBeCloseTo(120, 5);
    expect(out.instruments[0].month_net_twd["2026-02"]).toBeCloseTo(180, 5);
    expect(out.totals_by_currency.USD["2026-02"]).toBe(10);
    expect(out.sell_totals_by_currency.USD["2026-02"]).toBe(4);
    expect(out.net_totals_by_currency.USD["2026-02"]).toBe(6);
  });

  it("returns empty for year with no invest rows", () => {
    expect(aggregateInvestYearStats(2026, [], rates)).toEqual({
      year: 2026,
      instruments: [],
      totals_by_currency: {},
      sell_totals_by_currency: {},
      net_totals_by_currency: {},
    });
  });

  it("getInvestYearStats scopes buy/sell rows by allowedFundingIds (incl. empty [])", async () => {
    const {
      startWorkersTestPlatform,
      resetWorkersTestDb,
      disposeWorkersTestPlatform,
    } = await import("../../test/harness");
    const { getInvestYearStats } = await import("./investYearStats");

    const env = await startWorkersTestPlatform();
    try {
      await resetWorkersTestDb(env);
      const now = 1_700_000_000_000;
      await env.DB.prepare(
        "INSERT INTO users (id, email, nickname, email_verified, created_at) VALUES ('u1', 'u1@t.example', 'U1', 1, ?)",
      )
        .bind(now)
        .run();
      await env.DB.prepare(
        "INSERT INTO instruments (user_id, id, symbol, name, currency, asset_class, last_price, last_price_at, updated_at, is_deleted) VALUES ('u1', 'i1', 'VOO', 'Vanguard', 'TWD', 'etf', 100, ?, ?, 0)",
      )
        .bind(now, now)
        .run();
      await env.DB.prepare(
        "INSERT INTO positions (user_id, id, instrument_id, quantity, cost_basis, updated_at, is_deleted) VALUES ('u1', 'p1', 'i1', 2, 2000, ?, 0)",
      )
        .bind(now)
        .run();
      await env.DB.prepare(
        `INSERT INTO transactions (user_id, id, date, amount, source_funding_id, currency, exchange_rate, updated_at, is_deleted, kind, position_id, quantity)
         VALUES ('u1', 't_a', '2026-03-01', -1000, 'f_allowed', 'TWD', 1, ?, 0, 'buy', 'p1', 1),
                ('u1', 't_b', '2026-03-02', -5000, 'f_blocked', 'TWD', 1, ?, 0, 'buy', 'p1', 1)`,
      )
        .bind(now, now)
        .run();

      const empty = await getInvestYearStats(env.DB, "u1", 2026, {}, []);
      expect(empty.instruments).toEqual([]);

      const scoped = await getInvestYearStats(env.DB, "u1", 2026, {}, [
        "f_allowed",
      ]);
      expect(scoped.totals_by_currency.TWD?.["2026-03"]).toBe(1000);
    } finally {
      await disposeWorkersTestPlatform();
    }
  });
});
