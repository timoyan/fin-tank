import { describe, expect, it } from "vitest";
/** @vitest-environment node */
import {
  canManageInvites,
  canWriteSharedContainer,
  canWriteWhenSharingPaused,
  isSharedContainerClosed,
  isSharingPaused,
} from "./writeAccess";

describe("canWriteSharedContainer", () => {
  const open = { status: "open", sharing_paused: 0 };
  const paused = { status: "open", sharing_paused: 1 };
  const closed = { status: "closed", sharing_paused: 0 };
  const settled = { status: "settled", sharing_paused: 0 };

  it("closed or settled: nobody writes, including owner", () => {
    expect(canWriteSharedContainer("owner", closed)).toBe(false);
    expect(canWriteSharedContainer("editor", closed)).toBe(false);
    expect(canWriteSharedContainer("viewer", closed)).toBe(false);
    expect(canWriteSharedContainer("owner", settled)).toBe(false);
  });

  it("paused: only owner writes", () => {
    expect(canWriteSharedContainer("owner", paused)).toBe(true);
    expect(canWriteSharedContainer("editor", paused)).toBe(false);
    expect(canWriteSharedContainer("viewer", paused)).toBe(false);
  });

  it("open unpaused: owner and editor write; viewer never", () => {
    expect(canWriteSharedContainer("owner", open)).toBe(true);
    expect(canWriteSharedContainer("editor", open)).toBe(true);
    expect(canWriteSharedContainer("viewer", open)).toBe(false);
  });
});

describe("pause / close helpers", () => {
  it("isSharingPaused and isSharedContainerClosed", () => {
    expect(isSharingPaused({ sharing_paused: 1 })).toBe(true);
    expect(isSharingPaused({ sharing_paused: 0 })).toBe(false);
    expect(isSharedContainerClosed({ status: "closed" })).toBe(true);
    expect(isSharedContainerClosed({ status: "settled" })).toBe(true);
    expect(isSharedContainerClosed({ status: "open" })).toBe(false);
  });

  it("canWriteWhenSharingPaused ignores closed and viewer when not paused", () => {
    expect(canWriteWhenSharingPaused("editor", { sharing_paused: 1 })).toBe(
      false,
    );
    expect(canWriteWhenSharingPaused("owner", { sharing_paused: 1 })).toBe(
      true,
    );
    expect(canWriteWhenSharingPaused("viewer", { sharing_paused: 0 })).toBe(
      true,
    );
  });
});

describe("canManageInvites", () => {
  it("owner only", () => {
    expect(canManageInvites("owner")).toBe(true);
    expect(canManageInvites("editor")).toBe(false);
    expect(canManageInvites("viewer")).toBe(false);
  });
});
