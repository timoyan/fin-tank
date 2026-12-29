import { describe, expect, it, vi } from "vitest";
import type { PersonalNotifyEnv } from "./personalNotify";
import { notifyPersonalDirty } from "./personalNotify";

describe("notifyPersonalDirty", () => {
  it("no-ops without USER_PRESENCE", async () => {
    await expect(
      notifyPersonalDirty({}, "u1", ["funding"]),
    ).resolves.toBeUndefined();
  });

  it("no-ops on empty domains or user", async () => {
    const env = {
      USER_PRESENCE: {
        idFromName: () => {
          throw new Error("should not");
        },
        get: () => {
          throw new Error("should not");
        },
      },
    } as unknown as PersonalNotifyEnv;
    await expect(
      notifyPersonalDirty(env, "", ["funding"]),
    ).resolves.toBeUndefined();
    await expect(notifyPersonalDirty(env, "u1", [])).resolves.toBeUndefined();
  });

  it("POSTs personal_dirty to the user stub", async () => {
    const fetch = vi.fn(async (_url: string, _init?: RequestInit) => {
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    });
    const ns = {
      idFromName(name: string) {
        return { name } as unknown as DurableObjectId;
      },
      get(id: DurableObjectId) {
        expect((id as unknown as { name: string }).name).toBe("u1");
        return { fetch } as unknown as DurableObjectStub;
      },
    } as unknown as DurableObjectNamespace;

    await notifyPersonalDirty(
      { USER_PRESENCE: ns },
      "u1",
      ["transactions", "stats"],
      99,
    );

    expect(fetch).toHaveBeenCalled();
    const body = JSON.parse(String(fetch.mock.calls[0][1]?.body || "{}"));
    expect(body).toEqual({
      type: "personal_dirty",
      domains: ["transactions", "stats"],
      at: 99,
    });
  });

  it("swallows stub fetch errors", async () => {
    const ns = {
      idFromName: () => ({}) as DurableObjectId,
      get: () =>
        ({
          fetch: vi.fn().mockRejectedValue(new Error("down")),
        }) as unknown as DurableObjectStub,
    } as unknown as DurableObjectNamespace;

    await expect(
      notifyPersonalDirty({ USER_PRESENCE: ns }, "u1", ["funding"]),
    ).resolves.toBeUndefined();
  });
});
