import { describe, expect, it } from "vitest";
import {
  replayCancelPositionBuy,
  replayPositionTrade,
} from "@/shared/model/finance/positionReplay";
import type { Transaction } from "@/shared/model/finance/types";

function tx(partial: Partial<Transaction> = {}): Transaction {
  return {
    id: "tx1",
    date: "2026-01-01",
    category_id: "system-buy",
    amount: -1000,
    source_funding_id: "tank1",
    dest_funding_id: null,
    description: null,
    currency: "TWD",
    exchange_rate: 1,
    updated_at: 1,
    is_deleted: 0,
    kind: "buy",
    position_id: "pos1",
    quantity: 10,
    ...partial,
  };
}

describe("replayPositionTrade", () => {
  it("successfully edits a buy's amount/quantity/date/水箱", () => {
    const rows = [
      tx({ id: "buy1", date: "2026-01-01", quantity: 10, amount: -1000 }),
    ];
    const result = replayPositionTrade(rows, {
      txId: "buy1",
      date: "2026-01-02",
      quantity: 20,
      amount: 2000,
      cashTankId: "tank2",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("expected ok");
    expect(result.quantity).toBe(20);
    expect(result.cost_basis).toBe(2000);
    expect(result.editedTx.date).toBe("2026-01-02");
    expect(result.editedTx.quantity).toBe(20);
    // buy 內部轉負號
    expect(result.editedTx.amount).toBe(-2000);
    expect(result.editedTx.source_funding_id).toBe("tank2");
    expect(result.realizedAmount).toBeUndefined();
  });

  it("successfully edits a sell and recomputes realized amount", () => {
    const rows = [
      tx({ id: "buy1", date: "2026-01-01", quantity: 10, amount: -1000 }),
      tx({
        id: "sell1",
        kind: "sell",
        date: "2026-01-05",
        quantity: 4,
        amount: 500,
        category_id: "system-sell",
      }),
    ];
    // original: costReleased = 1000*4/10=400, realized = 500-400=100
    // edit proceeds to 600: realized = 600-400=200
    const result = replayPositionTrade(rows, {
      txId: "sell1",
      amount: 600,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("expected ok");
    expect(result.editedTx.amount).toBe(600);
    expect(result.quantity).toBe(6);
    expect(result.cost_basis).toBe(600);
    expect(result.realizedAmount).toBe(200);
  });

  it("keeps stable tie-break by id for same-date rows", () => {
    const rows = [
      tx({ id: "buy-b", date: "2026-01-01", quantity: 5, amount: -500 }),
      tx({ id: "buy-a", date: "2026-01-01", quantity: 10, amount: -1000 }),
      tx({
        id: "sell1",
        kind: "sell",
        date: "2026-01-01",
        quantity: 3,
        amount: 400,
        category_id: "system-sell",
      }),
    ];
    // sort (date asc, id asc): buy-a, buy-b, sell1 -> after buy-a+buy-b: qty=15 cost=1500
    // sell 3: costReleased = 1500*3/15=300, qty=12, cost=1200, realized=400-300=100
    const result = replayPositionTrade(rows, {
      txId: "sell1",
      amount: 400,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("expected ok");
    expect(result.quantity).toBe(12);
    expect(result.cost_basis).toBe(1200);
    expect(result.realizedAmount).toBe(100);
  });

  it("rejects an edit that would cause oversell, without mutating inputs", () => {
    const original = [
      tx({ id: "buy1", date: "2026-01-01", quantity: 10, amount: -1000 }),
      tx({
        id: "sell1",
        kind: "sell",
        date: "2026-01-05",
        quantity: 4,
        amount: 500,
        category_id: "system-sell",
      }),
    ];
    const snapshot = JSON.parse(JSON.stringify(original));
    const result = replayPositionTrade(original, {
      txId: "sell1",
      quantity: 999,
    });
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("expected rejection");
    expect(result.error).toBeTruthy();
    expect(original).toEqual(snapshot);
  });

  it("rejects unknown txId", () => {
    const rows = [tx({ id: "buy1" })];
    const result = replayPositionTrade(rows, { txId: "missing" });
    expect(result.ok).toBe(false);
  });

  it("rejects soft-deleted txId", () => {
    const rows = [tx({ id: "buy1", is_deleted: 1 })];
    const result = replayPositionTrade(rows, { txId: "buy1" });
    expect(result.ok).toBe(false);
  });

  it("rejects editing dividend/fee/realized kinds", () => {
    const rows = [
      tx({ id: "div1", kind: "dividend", quantity: null, amount: 200 }),
      tx({ id: "fee1", kind: "fee", quantity: null, amount: -50 }),
      tx({ id: "realized1", kind: "realized", quantity: 4, amount: 100 }),
    ];
    expect(replayPositionTrade(rows, { txId: "div1" }).ok).toBe(false);
    expect(replayPositionTrade(rows, { txId: "fee1" }).ok).toBe(false);
    expect(replayPositionTrade(rows, { txId: "realized1" }).ok).toBe(false);
  });

  it("ignores unexpected extra fields (kind/position_id/instrument_id) bypassed via runtime patch", () => {
    const rows = [
      tx({ id: "buy1", date: "2026-01-01", quantity: 10, amount: -1000 }),
    ];
    const patchWithExtras = {
      txId: "buy1",
      amount: 1200,
      // extra fields not part of EditPositionTradeInput, bypassing TS via `as any`
      kind: "sell",
      position_id: "pos-other",
      instrument_id: "inst-other",
    } as unknown as Parameters<typeof replayPositionTrade>[1];
    const result = replayPositionTrade(rows, patchWithExtras);
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("expected ok");
    // still treated as the original buy kind/position, amount sign follows buy convention
    expect(result.editedTx.kind).toBe("buy");
    expect(result.editedTx.position_id).toBe("pos1");
    expect(result.editedTx.amount).toBe(-1200);
  });

  it("rejects editing drip-* buy rows independently", () => {
    const rows = [
      tx({ id: "buy1", date: "2026-01-01", quantity: 10, amount: -1000 }),
      tx({ id: "drip-pos1-2", date: "2026-01-10", quantity: 2, amount: -200 }),
    ];
    const result = replayPositionTrade(rows, {
      txId: "drip-pos1-2",
      quantity: 3,
    });
    expect(result).toEqual({
      ok: false,
      error: "配息再投資明細不支援單獨編輯，請刪除配息後重新記錄",
    });
  });
});

describe("replayCancelPositionBuy", () => {
  it("drops the buy and recomputes a later sell's realized pnl", () => {
    const rows = [
      tx({ id: "buy1", date: "2026-01-01", quantity: 10, amount: -1000 }),
      tx({ id: "buy2", date: "2026-01-02", quantity: 10, amount: -2000 }),
      tx({
        id: "sell1",
        kind: "sell",
        date: "2026-01-03",
        quantity: 10,
        amount: 1800,
        category_id: "system-sell",
      }),
    ];
    const snapshot = JSON.parse(JSON.stringify(rows));
    const result = replayCancelPositionBuy(rows, "buy2");
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("expected ok");
    expect(result.quantity).toBe(0);
    expect(result.cost_basis).toBe(0);
    expect(result.sellRealized).toEqual([
      { sellId: "sell1", realizedAmount: 800 },
    ]);
    expect(rows).toEqual(snapshot);
  });

  it("rejects a cancel that would oversell and does not mutate inputs", () => {
    const rows = [
      tx({ id: "buy1", date: "2026-01-01", quantity: 10, amount: -1000 }),
      tx({
        id: "sell1",
        kind: "sell",
        date: "2026-01-05",
        quantity: 10,
        amount: 1200,
        category_id: "system-sell",
      }),
    ];
    const snapshot = JSON.parse(JSON.stringify(rows));
    const result = replayCancelPositionBuy(rows, "buy1");
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("expected rejection");
    expect(result.error).toContain("賣超");
    expect(rows).toEqual(snapshot);
  });

  it("rejects sells, dividends, and missing rows", () => {
    const rows = [
      tx({ id: "buy1" }),
      tx({
        id: "sell1",
        kind: "sell",
        quantity: 1,
        amount: 100,
        category_id: "system-sell",
      }),
      tx({ id: "div1", kind: "dividend", quantity: null, amount: 20 }),
    ];
    expect(replayCancelPositionBuy(rows, "sell1").ok).toBe(false);
    expect(replayCancelPositionBuy(rows, "div1").ok).toBe(false);
    expect(replayCancelPositionBuy(rows, "missing").ok).toBe(false);
    expect(
      replayCancelPositionBuy([tx({ id: "buy1", is_deleted: 1 })], "buy1").ok,
    ).toBe(false);
  });
});
