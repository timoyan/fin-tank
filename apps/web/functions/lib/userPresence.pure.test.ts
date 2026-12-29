import { describe, expect, it } from "vitest";
import { getUserPresenceStub } from "./userPresence";

describe("getUserPresenceStub", () => {
  it("returns null when binding missing", () => {
    expect(getUserPresenceStub(undefined, "user_1")).toBeNull();
    expect(
      getUserPresenceStub(
        {
          idFromName: () => ({}) as DurableObjectId,
          get: () => ({}) as DurableObjectStub,
        } as unknown as DurableObjectNamespace,
        "",
      ),
    ).toBeNull();
  });

  it("uses idFromName(userId)", () => {
    const id = { toString: () => "do-id" } as DurableObjectId;
    const stub = { name: "stub" } as unknown as DurableObjectStub;
    const calls: string[] = [];
    const ns = {
      idFromName(name: string) {
        calls.push(name);
        return id;
      },
      get(got: DurableObjectId) {
        expect(got).toBe(id);
        return stub;
      },
    } as unknown as DurableObjectNamespace;
    expect(getUserPresenceStub(ns, "user_abc")).toBe(stub);
    expect(calls).toEqual(["user_abc"]);
  });
});
