import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  forceResyncCooldownStorageKey,
  recordForceResyncSuccess,
} from "@/features/force-local-resync/lib/forceResyncCooldown";
import {
  FORCE_RESYNC_CONFIRM_MESSAGE,
  ForceLocalResyncSection,
} from "./ForceLocalResyncSection";

const useAppMock = vi.fn();

vi.mock("@/shared/model/appContext", () => ({
  useApp: () => useAppMock(),
}));

describe("ForceLocalResyncSection", () => {
  afterEach(() => {
    cleanup();
    localStorage.removeItem(forceResyncCooldownStorageKey("u1"));
  });

  beforeEach(() => {
    localStorage.removeItem(forceResyncCooldownStorageKey("u1"));
    useAppMock.mockReturnValue({
      user: { id: "u1", email: "a@b.com", nickname: "N" },
      isOnline: true,
    });
  });

  it("confirms with unsynced-loss warning then runs resync", async () => {
    const user = userEvent.setup();
    const confirmFn = vi.fn(() => true);
    const runResync = vi.fn().mockResolvedValue({ ok: true });

    render(
      <ForceLocalResyncSection
        confirmFn={confirmFn}
        runResync={runResync}
        now={1_000_000}
      />,
    );

    await user.click(
      screen.getByRole("button", { name: "清除本機並重新下載" }),
    );

    expect(confirmFn).toHaveBeenCalledWith(FORCE_RESYNC_CONFIRM_MESSAGE);
    expect(FORCE_RESYNC_CONFIRM_MESSAGE).toMatch(/尚未同步到雲端/);
    expect(FORCE_RESYNC_CONFIRM_MESSAGE).toMatch(/遺失/);

    await waitFor(() => {
      expect(runResync).toHaveBeenCalledWith(
        expect.objectContaining({ userId: "u1", online: true }),
      );
    });
    expect(await screen.findByRole("status")).toHaveTextContent(/完成/);
  });

  it("does not call resync when confirm cancelled", async () => {
    const user = userEvent.setup();
    const runResync = vi.fn();
    render(
      <ForceLocalResyncSection confirmFn={() => false} runResync={runResync} />,
    );
    await user.click(
      screen.getByRole("button", { name: "清除本機並重新下載" }),
    );
    expect(runResync).not.toHaveBeenCalled();
  });

  it("shows offline hint and does not call resync when offline", () => {
    useAppMock.mockReturnValue({
      user: { id: "u1", email: "a@b.com", nickname: "N" },
      isOnline: false,
    });
    const runResync = vi.fn();
    render(<ForceLocalResyncSection online={false} runResync={runResync} />);
    expect(screen.getByText(/需連線才能自遠端重新下載/)).toBeDefined();
    expect(
      screen.getByRole("button", { name: "清除本機並重新下載" }),
    ).toBeDisabled();
    expect(runResync).not.toHaveBeenCalled();
  });

  it("disables during cooldown with hint", () => {
    const t0 = Date.now();
    recordForceResyncSuccess("u1", t0);

    render(<ForceLocalResyncSection now={t0 + 1000} />);

    expect(
      screen.getByRole("button", { name: "清除本機並重新下載" }),
    ).toBeDisabled();
    expect(screen.getByText(/冷卻中/)).toBeDefined();
  });

  it("shows failure alert when resync fails", async () => {
    const user = userEvent.setup();
    const runResync = vi.fn().mockResolvedValue({
      ok: false,
      reason: "sync_failed",
      message: "同步失敗，請稍後再試（尚未進入冷卻）",
    });
    render(
      <ForceLocalResyncSection confirmFn={() => true} runResync={runResync} />,
    );
    await user.click(
      screen.getByRole("button", { name: "清除本機並重新下載" }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(/尚未進入冷卻/);
  });
});
