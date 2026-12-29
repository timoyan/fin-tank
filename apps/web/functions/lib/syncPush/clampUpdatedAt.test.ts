import { describe, expect, it } from "vitest";
import { applySyncPushChanges } from "./applySyncPushChanges";
import {
  clampChangeUpdatedAt,
  clampClientUpdatedAt,
  SYNC_FUTURE_SKEW_MS,
} from "./clampUpdatedAt";

describe("clampClientUpdatedAt", () => {
  const now = 1_700_000_000_000;

  it("keeps a stamp inside the future skew", () => {
    expect(clampClientUpdatedAt(now + SYNC_FUTURE_SKEW_MS, now)).toBe(
      now + SYNC_FUTURE_SKEW_MS,
    );
  });

  it("rewrites a far-future stamp to server now", () => {
    expect(clampClientUpdatedAt(now + SYNC_FUTURE_SKEW_MS + 1, now)).toBe(now);
  });

  it("keeps an older offline stamp", () => {
    expect(clampClientUpdatedAt(now - 86_400_000, now)).toBe(now - 86_400_000);
  });

  it("replaces missing or non-positive stamps with now", () => {
    expect(clampClientUpdatedAt(undefined, now)).toBe(now);
    expect(clampClientUpdatedAt(0, now)).toBe(now);
    expect(clampClientUpdatedAt("nope", now)).toBe(now);
  });

  it("clamps only top-level change rows", () => {
    const changes = {
      ledgerExpenses: [{ id: "e1", updated_at: now + 86_400_000 }],
      note: "skip",
    };
    clampChangeUpdatedAt(changes, now);
    expect(changes.ledgerExpenses[0]?.updated_at).toBe(now);
  });

  it("stores server time when updated_at is missing or not a number", () => {
    const changes = {
      transactions: [
        { id: "missing" },
        { id: "text", updated_at: "yesterday" },
        { id: "kept", updated_at: now - 1000 },
      ],
    };
    clampChangeUpdatedAt(changes, now);
    expect(changes.transactions[0]?.updated_at).toBe(now);
    expect(changes.transactions[1]?.updated_at).toBe(now);
    expect(changes.transactions[2]?.updated_at).toBe(now - 1000);
  });
});

describe("applySyncPushChanges updated_at", () => {
  function statementDb(): D1Database {
    return {
      prepare() {
        return {
          bind() {
            return {};
          },
        };
      },
    } as unknown as D1Database;
  }

  it("keeps a row whose updated_at was missing and stamps server time", async () => {
    const changes: { transactions: Array<Record<string, unknown>> } = {
      transactions: [
        {
          id: "tx-missing",
          date: "2026-01-01",
          category_id: "c",
          amount: -1,
          source_funding_id: "f",
        },
      ],
    };
    const before = Date.now();
    const result = await applySyncPushChanges(statementDb(), "user_1", changes);
    const after = Date.now();
    const stamped = changes.transactions[0]?.updated_at as number;
    expect(result.skippedRows).toBe(0);
    expect(result.processedCount).toBe(1);
    expect(stamped).toBeGreaterThanOrEqual(before);
    expect(stamped).toBeLessThanOrEqual(after);
  });

  it("still skips a row that has no id", async () => {
    const result = await applySyncPushChanges(statementDb(), "user_1", {
      transactions: [{ updated_at: "yesterday" }],
    });
    expect(result.skippedRows).toBe(1);
    expect(result.processedCount).toBe(0);
  });
});
