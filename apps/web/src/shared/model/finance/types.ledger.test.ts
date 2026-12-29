import { describe, expect, it } from "vitest";
import {
  isLedgerStatusClosed,
  seedDefaultLedgerCategories,
} from "@/shared/model/finance/types";

describe("types ledger helpers", () => {
  it("isLedgerStatusClosed treats closed and legacy settled", () => {
    expect(isLedgerStatusClosed("closed")).toBe(true);
    expect(isLedgerStatusClosed("settled")).toBe(true);
    expect(isLedgerStatusClosed("open")).toBe(false);
    expect(isLedgerStatusClosed(undefined)).toBe(false);
  });

  it("seedDefaultLedgerCategories creates per-ledger defaults", () => {
    const now = 1_700_000_000_000;
    const cats = seedDefaultLedgerCategories("led_x", now);
    expect(cats.length).toBeGreaterThan(0);
    expect(cats.every((c) => c.ledger_id === "led_x")).toBe(true);
    expect(cats.every((c) => c.updated_at === now && c.is_deleted === 0)).toBe(
      true,
    );
    expect(new Set(cats.map((c) => c.id)).size).toBe(cats.length);
    expect(cats.some((c) => c.name === "餐飲")).toBe(true);
  });
});
