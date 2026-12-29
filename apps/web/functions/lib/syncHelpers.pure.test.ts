import { describe, expect, it } from "vitest";
/** @vitest-environment node */
import {
  asRole,
  decideLedgerCategoryWrite,
  decideLedgerExpenseWrite,
  decideLedgerUpdate,
  decidePortfolioChildWrite,
  resolveSharingPausedFields,
} from "./syncHelpers";

describe("syncHelpers", () => {
  it("asRole coerces unknown to viewer", () => {
    expect(asRole("owner")).toBe("owner");
    expect(asRole("nope")).toBe("viewer");
  });

  it("decideLedgerUpdate: viewer on open skips", () => {
    expect(
      decideLedgerUpdate({
        role: "viewer",
        existing: { status: "open", sharing_paused: 0 },
        isDeleted: false,
        closing: false,
      }),
    ).toEqual({ action: "skip" });
  });

  it("decideLedgerUpdate: editor cannot delete or close", () => {
    expect(
      decideLedgerUpdate({
        role: "editor",
        existing: { status: "open", sharing_paused: 0 },
        isDeleted: true,
        closing: false,
      }),
    ).toEqual({
      action: "reject",
      reason: "only owner can delete or close",
    });
    expect(
      decideLedgerUpdate({
        role: "editor",
        existing: { status: "open", sharing_paused: 0 },
        isDeleted: false,
        closing: true,
      }).action,
    ).toBe("reject");
  });

  it("decideLedgerUpdate: non-owner on closed rejects; owner allows reopen", () => {
    expect(
      decideLedgerUpdate({
        role: "editor",
        existing: { status: "closed", sharing_paused: 0 },
        isDeleted: false,
        closing: false,
      }),
    ).toEqual({ action: "reject", reason: "ledger closed" });
    expect(
      decideLedgerUpdate({
        role: "owner",
        existing: { status: "closed", sharing_paused: 0 },
        isDeleted: false,
        closing: false,
      }),
    ).toEqual({ action: "allow" });
  });

  it("decideLedgerUpdate: editor while paused rejects; owner allows", () => {
    expect(
      decideLedgerUpdate({
        role: "editor",
        existing: { status: "open", sharing_paused: 1 },
        isDeleted: false,
        closing: false,
      }),
    ).toEqual({ action: "reject", reason: "sharing paused" });
    expect(
      decideLedgerUpdate({
        role: "owner",
        existing: { status: "open", sharing_paused: 1 },
        isDeleted: false,
        closing: false,
      }),
    ).toEqual({ action: "allow" });
  });

  it("resolveSharingPausedFields: only owner applies client pause", () => {
    expect(
      resolveSharingPausedFields(
        "owner",
        { sharing_paused: 1, sharing_paused_at: 99 },
        { sharing_paused: 0, sharing_paused_at: null },
      ),
    ).toEqual({ sharingPaused: 1, sharingPausedAt: 99 });
    expect(
      resolveSharingPausedFields(
        "editor",
        { sharing_paused: 1, sharing_paused_at: 99 },
        { sharing_paused: 0, sharing_paused_at: 1 },
      ),
    ).toEqual({ sharingPaused: 0, sharingPausedAt: 1 });
  });

  it("decideLedgerCategoryWrite: owner-only and closed", () => {
    expect(
      decideLedgerCategoryWrite({
        role: "editor",
        ledger: { status: "open" },
      }),
    ).toEqual({
      action: "reject",
      reason: "only owner can write ledger categories",
    });
    expect(
      decideLedgerCategoryWrite({
        role: "owner",
        ledger: { status: "closed" },
      }),
    ).toEqual({ action: "reject", reason: "ledger closed" });
    expect(
      decideLedgerCategoryWrite({
        role: "owner",
        ledger: { status: "open" },
      }),
    ).toEqual({ action: "allow" });
  });

  it("decideLedgerExpenseWrite: viewer skip, non-member reject, paused/closed", () => {
    expect(
      decideLedgerExpenseWrite({
        role: null,
        ledger: { status: "open", sharing_paused: 0 },
      }),
    ).toEqual({ action: "reject", reason: "need editor or owner" });
    expect(
      decideLedgerExpenseWrite({
        role: "viewer",
        ledger: { status: "open", sharing_paused: 0 },
      }),
    ).toEqual({ action: "skip" });
    expect(
      decideLedgerExpenseWrite({
        role: "editor",
        ledger: { status: "open", sharing_paused: 1 },
      }),
    ).toEqual({ action: "reject", reason: "sharing paused" });
    expect(
      decideLedgerExpenseWrite({
        role: "editor",
        ledger: { status: "closed", sharing_paused: 0 },
      }),
    ).toEqual({ action: "reject", reason: "ledger closed" });
    expect(
      decideLedgerExpenseWrite({
        role: "editor",
        ledger: { status: "open", sharing_paused: 0 },
      }),
    ).toEqual({ action: "allow" });
  });

  it("viewer skips on closed or sharing_paused containers for ledger and portfolio writes", () => {
    expect(
      decideLedgerExpenseWrite({
        role: "viewer",
        ledger: { status: "closed", sharing_paused: 0 },
      }),
    ).toEqual({ action: "skip" });
    expect(
      decideLedgerExpenseWrite({
        role: "viewer",
        ledger: { status: "open", sharing_paused: 1 },
      }),
    ).toEqual({ action: "skip" });
    expect(
      decidePortfolioChildWrite({
        role: "viewer",
        book: { status: "closed", sharing_paused: 0 },
      }),
    ).toEqual({ action: "skip" });
    expect(
      decidePortfolioChildWrite({
        role: "viewer",
        book: { status: "open", sharing_paused: 1 },
      }),
    ).toEqual({ action: "skip" });
  });
});
