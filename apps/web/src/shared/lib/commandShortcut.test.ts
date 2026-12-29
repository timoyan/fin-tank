import { describe, expect, it } from "vitest";
import { getCommandShortcutLabel } from "./commandShortcut";

describe("getCommandShortcutLabel", () => {
  it("returns ⌘K on macOS/iOS and Ctrl K elsewhere", () => {
    expect(getCommandShortcutLabel({ platform: "MacIntel" })).toBe("⌘K");
    expect(
      getCommandShortcutLabel({ userAgent: "Mozilla/5.0 Macintosh" }),
    ).toBe("⌘K");
    expect(getCommandShortcutLabel({ platform: "Win32" })).toBe("Ctrl K");
    expect(getCommandShortcutLabel({ platform: "Linux x86_64" })).toBe(
      "Ctrl K",
    );
  });
});
