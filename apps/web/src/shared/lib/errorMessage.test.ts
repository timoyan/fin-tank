import { describe, expect, it } from "vitest";
import { errorMessage } from "@/shared/lib/errorMessage";

describe("errorMessage", () => {
  it("returns Error.message when present", () => {
    expect(errorMessage(new Error("boom"), "fallback")).toBe("boom");
  });

  it("returns fallback for empty Error.message", () => {
    expect(errorMessage(new Error(""), "fallback")).toBe("fallback");
  });

  it("returns fallback for non-Error", () => {
    expect(errorMessage("x", "fallback")).toBe("fallback");
    expect(errorMessage(null, "fallback")).toBe("fallback");
  });
});
