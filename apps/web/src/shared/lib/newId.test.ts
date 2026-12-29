import { describe, expect, it } from "vitest";
import { newId } from "@/shared/lib/newId";

describe("newId", () => {
  it("prefixes and uses time36_rand shape", () => {
    const id = newId("bank");
    expect(id.startsWith("bank_")).toBe(true);
    const parts = id.split("_");
    expect(parts.length).toBeGreaterThanOrEqual(3);
    expect(parts[0]).toBe("bank");
    expect(parts[1].length).toBeGreaterThan(0);
    expect(parts[2].length).toBeGreaterThan(0);
  });

  it("produces distinct ids", () => {
    expect(newId("x")).not.toBe(newId("x"));
  });
});
