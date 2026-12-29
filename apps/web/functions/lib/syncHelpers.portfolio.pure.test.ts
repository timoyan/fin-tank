import { describe, expect, it } from "vitest";
import {
  asPortfolioRole,
  decidePortfolioBookUpdate,
  decidePortfolioChildWrite,
} from "./syncHelpers";

describe("portfolio syncHelpers", () => {
  it("asPortfolioRole defaults to viewer", () => {
    expect(asPortfolioRole("editor")).toBe("editor");
    expect(asPortfolioRole("nope")).toBe("viewer");
  });

  it("rejects non-owner close/delete", () => {
    expect(
      decidePortfolioBookUpdate({
        role: "editor",
        existing: { status: "open", sharing_paused: 0 },
        isDeleted: false,
        closing: true,
      }),
    ).toEqual({ action: "reject", reason: "only owner can delete or close" });
  });

  it("rejects child write when paused for editor", () => {
    expect(
      decidePortfolioChildWrite({
        role: "editor",
        book: { status: "open", sharing_paused: 1 },
      }),
    ).toEqual({ action: "reject", reason: "sharing paused" });
  });

  it("rejects child write when book is closed", () => {
    expect(
      decidePortfolioChildWrite({
        role: "editor",
        book: { status: "closed", sharing_paused: 0 },
      }),
    ).toEqual({ action: "reject", reason: "portfolio book closed" });
  });

  it("allows owner child write when paused", () => {
    expect(
      decidePortfolioChildWrite({
        role: "owner",
        book: { status: "open", sharing_paused: 1 },
      }),
    ).toEqual({ action: "allow" });
  });
});
