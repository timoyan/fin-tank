import { describe, expect, it } from "vitest";
import { computeReceiptScale } from "@/features/manage-ledgers";
import {
  MAX_RECEIPTS_PER_EXPENSE,
  normalizeLedgerReceipts,
  receiptGetPath,
  receiptUrlFromReceipts,
  serializeReceiptsJson,
} from "@/shared/ledger/receiptHelpers";

describe("computeReceiptScale", () => {
  it("leaves small images unchanged", () => {
    expect(computeReceiptScale(800, 600)).toEqual({
      width: 800,
      height: 600,
      scale: 1,
    });
  });

  it("scales longest edge to 1600", () => {
    const r = computeReceiptScale(3200, 2400);
    expect(r.width).toBe(1600);
    expect(r.height).toBe(1200);
    expect(r.scale).toBeCloseTo(0.5);
  });

  it("scales portrait by height", () => {
    const r = computeReceiptScale(1200, 4000, 1600);
    expect(r.height).toBe(1600);
    expect(r.width).toBe(480);
  });
});

describe("normalizeLedgerReceipts", () => {
  it("parses receipts array", () => {
    const r = normalizeLedgerReceipts({
      receipts: [
        { id: "rcp_a", content_type: "image/webp", updated_at: 1 },
        { id: "", content_type: "image/jpeg", updated_at: 2 },
      ],
    });
    expect(r).toEqual([
      { id: "rcp_a", content_type: "image/webp", updated_at: 1 },
    ]);
  });

  it("parses receipts_json string", () => {
    const r = normalizeLedgerReceipts({
      receipts_json: JSON.stringify([
        { id: "rcp_b", content_type: "image/png", updated_at: 9 },
      ]),
    });
    expect(r[0]?.id).toBe("rcp_b");
  });

  it("falls back to legacy receipt_url", () => {
    const r = normalizeLedgerReceipts({
      receipt_url: "/api/ledgers/L1/expenses/E1/receipts/rcp_legacy",
      updated_at: 42,
    });
    expect(r).toEqual([
      { id: "rcp_legacy", content_type: "image/jpeg", updated_at: 42 },
    ]);
  });

  it("parses receipt-image path from receipt_url", () => {
    const r = normalizeLedgerReceipts({
      receipt_url: "/api/receipt-image/L1/E1/rcp_new",
      updated_at: 7,
    });
    expect(r).toEqual([
      { id: "rcp_new", content_type: "image/jpeg", updated_at: 7 },
    ]);
  });

  it("uses synthetic legacy id when url has no receipt segment", () => {
    const r = normalizeLedgerReceipts({
      receipt_url: "https://example.com/old.jpg",
      updated_at: 1,
    });
    expect(r[0]?.id).toBe("legacy");
  });

  it("caps at MAX_RECEIPTS_PER_EXPENSE", () => {
    const many = Array.from({ length: 12 }, (_, i) => ({
      id: `rcp_${i}`,
      content_type: "image/jpeg",
      updated_at: i,
    }));
    expect(normalizeLedgerReceipts({ receipts: many })).toHaveLength(
      MAX_RECEIPTS_PER_EXPENSE,
    );
  });
});

describe("receiptUrlFromReceipts / serialize", () => {
  it("builds first-receipt GET path", () => {
    expect(receiptGetPath("led1", "exp1", "rcp_x")).toBe(
      "/api/receipt-image/led1/exp1/rcp_x",
    );
    expect(
      receiptUrlFromReceipts("led1", "exp1", [
        { id: "rcp_x", content_type: "image/webp", updated_at: 1 },
      ]),
    ).toBe(receiptGetPath("led1", "exp1", "rcp_x"));
  });

  it("returns null for empty", () => {
    expect(receiptUrlFromReceipts("a", "b", [])).toBeNull();
    expect(serializeReceiptsJson([])).toBeNull();
  });

  it("serializes json", () => {
    const json = serializeReceiptsJson([
      { id: "rcp_1", content_type: "image/jpeg", updated_at: 3 },
    ]);
    expect(json).toBeTruthy();
    expect(JSON.parse(json as string)).toEqual([
      { id: "rcp_1", content_type: "image/jpeg", updated_at: 3 },
    ]);
  });
});
