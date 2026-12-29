import { describe, expect, it } from "vitest";
import { PARTIAL_LOAD_BUSY_OPACITY, partialLoadBusyStyle } from "./partialLoad";

describe("partialLoadBusyStyle", () => {
  it("dims when busy and merges layout extras for flex scroll parents", () => {
    expect(partialLoadBusyStyle(false)).toEqual({
      transition: "opacity 0.15s ease",
    });
    expect(partialLoadBusyStyle(true).opacity).toBe(PARTIAL_LOAD_BUSY_OPACITY);
    expect(
      partialLoadBusyStyle(false, {
        display: "flex",
        flex: 1,
        minHeight: 0,
      }),
    ).toMatchObject({
      display: "flex",
      flex: 1,
      minHeight: 0,
      transition: "opacity 0.15s ease",
    });
  });
});
