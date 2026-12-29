import { describe, expect, it, vi } from "vitest";
import type { LedgerNotifyEnv } from "./ledgerNotify";
import { notifyLedgersDirty, uniqueLedgerIds } from "./ledgerNotify";

describe("uniqueLedgerIds", () => {
  it("dedupes and drops empties", () => {
    expect(uniqueLedgerIds(["a", "a", "", "b"])).toEqual(["a", "b"]);
    expect(uniqueLedgerIds([])).toEqual([]);
  });
});

describe("notifyLedgersDirty", () => {
  it("no-ops without USER_PRESENCE", async () => {
    const env = {
      DB: {
        prepare: () => {
          throw new Error("should not query");
        },
      },
    } as unknown as LedgerNotifyEnv;
    await expect(notifyLedgersDirty(env, ["L1"])).resolves.toBeUndefined();
  });

  it("fans out one notify per member user with batched ledger ids", async () => {
    const fetches: { userId: string; body: unknown }[] = [];
    const db = {
      prepare(_sql: string) {
        return {
          bind(ledgerId: string) {
            return {
              async all() {
                if (ledgerId === "L1") {
                  return { results: [{ user_id: "u1" }, { user_id: "u2" }] };
                }
                if (ledgerId === "L2") {
                  return { results: [{ user_id: "u2" }] };
                }
                return { results: [] };
              },
            };
          },
        };
      },
    };
    const stubs = new Map<string, { fetch: ReturnType<typeof vi.fn> }>();
    const ns = {
      idFromName(name: string) {
        return { name } as unknown as DurableObjectId;
      },
      get(id: DurableObjectId) {
        const userId = (id as unknown as { name: string }).name;
        let stub = stubs.get(userId);
        if (!stub) {
          stub = {
            fetch: vi.fn(async (_url: string, init?: RequestInit) => {
              fetches.push({
                userId,
                body: JSON.parse(String(init?.body || "{}")),
              });
              return new Response(JSON.stringify({ ok: true }), {
                status: 200,
              });
            }),
          };
          stubs.set(userId, stub);
        }
        return stub as unknown as DurableObjectStub;
      },
    } as unknown as DurableObjectNamespace;

    const env: LedgerNotifyEnv = {
      DB: db as unknown as D1Database,
      USER_PRESENCE: ns,
    };
    await notifyLedgersDirty(env, ["L1", "L2"], 42);

    expect(fetches).toHaveLength(2);
    const byUser = Object.fromEntries(fetches.map((f) => [f.userId, f.body]));
    expect(byUser.u1).toEqual({
      type: "ledger_dirty",
      ledgerIds: ["L1"],
      at: 42,
    });
    const u2 = byUser.u2 as {
      type: string;
      at: number;
      ledgerIds: string[];
    };
    expect(u2.type).toBe("ledger_dirty");
    expect(u2.at).toBe(42);
    expect(new Set(u2.ledgerIds)).toEqual(new Set(["L1", "L2"]));
  });
});
