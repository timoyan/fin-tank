import { describe, expect, it } from "vitest";
/** @vitest-environment node */
import {
  canWriteLedgerWhenPaused,
  isLedgerClosed,
  isLedgerRole,
  isSharingPaused,
  normalizeInviteEmail,
  normalizeLedgerStatus,
  roleAtLeast,
} from "./ledgers";

describe("functions/lib/ledgers pure helpers", () => {
  it("roleAtLeast and isLedgerRole", () => {
    expect(isLedgerRole("owner")).toBe(true);
    expect(isLedgerRole("admin")).toBe(false);
    expect(roleAtLeast("owner", "editor")).toBe(true);
    expect(roleAtLeast("viewer", "editor")).toBe(false);
  });

  it("sharing paused write rules", () => {
    expect(isSharingPaused({ sharing_paused: 1 })).toBe(true);
    expect(canWriteLedgerWhenPaused("editor", { sharing_paused: 1 })).toBe(
      false,
    );
    expect(canWriteLedgerWhenPaused("owner", { sharing_paused: 1 })).toBe(true);
    expect(canWriteLedgerWhenPaused("editor", { sharing_paused: 0 })).toBe(
      true,
    );
  });

  it("normalizeLedgerStatus and isLedgerClosed", () => {
    expect(normalizeLedgerStatus("settled")).toBe("closed");
    expect(normalizeLedgerStatus("open")).toBe("open");
    expect(isLedgerClosed({ status: "settled" })).toBe(true);
    expect(isLedgerClosed({ status: "open" })).toBe(false);
  });

  it("normalizeInviteEmail", () => {
    expect(normalizeInviteEmail("  A@B.Com ")).toBe("a@b.com");
    expect(normalizeInviteEmail("")).toBeNull();
  });
});
