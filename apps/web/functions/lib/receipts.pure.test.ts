import { describe, expect, it } from "vitest";
import {
  ALLOWED_RECEIPT_TYPES,
  MAX_RECEIPT_BYTES,
  MAX_RECEIPTS_PER_EXPENSE,
  normalizeContentType,
  receiptGetPath,
  receiptObjectKey,
  receiptPrefix,
} from "./receipts";

describe("receipts helpers", () => {
  it("builds R2 keys and prefixes", () => {
    expect(receiptObjectKey("L", "E", "R")).toBe("L/E/R");
    expect(receiptPrefix("L", "E")).toBe("L/E/");
  });

  it("builds receipt-image GET path", () => {
    expect(receiptGetPath("L", "E", "R")).toBe("/api/receipt-image/L/E/R");
  });

  it("normalizes content types", () => {
    expect(normalizeContentType("image/webp; charset=binary")).toBe(
      "image/webp",
    );
    expect(normalizeContentType("image/gif")).toBe("");
    expect(ALLOWED_RECEIPT_TYPES.has("image/jpeg")).toBe(true);
  });

  it("exports caps", () => {
    expect(MAX_RECEIPTS_PER_EXPENSE).toBe(8);
    expect(MAX_RECEIPT_BYTES).toBe(5 * 1024 * 1024);
  });
});
