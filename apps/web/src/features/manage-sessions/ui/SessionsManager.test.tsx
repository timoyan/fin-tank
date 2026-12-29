import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SessionsManager } from "./SessionsManager";

const mockFetchActiveSessions = vi.fn();
const mockRevokeSession = vi.fn();
const mockRevokeOtherSessions = vi.fn();

vi.mock("@/shared/auth/sessionOpsApi", () => ({
  fetchActiveSessions: () => mockFetchActiveSessions(),
  revokeSession: (id: string) => mockRevokeSession(id),
  revokeOtherSessions: () => mockRevokeOtherSessions(),
}));

const BASE_TIME = Date.UTC(2026, 11, 26, 8, 0, 0);

describe("SessionsManager", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFetchActiveSessions.mockResolvedValue([
      {
        id: "sess_current",
        device_summary: "MacBook Safari",
        created_at: BASE_TIME,
        last_seen_at: BASE_TIME + 60_000,
        authenticated_at: BASE_TIME,
        idle_expires_at: BASE_TIME + 86_400_000,
        expires_at: BASE_TIME + 2_592_000_000,
        is_current: true,
      },
      {
        id: "sess_other",
        device_summary: "iPhone Chrome",
        created_at: BASE_TIME - 3_600_000,
        last_seen_at: BASE_TIME - 60_000,
        authenticated_at: BASE_TIME - 3_600_000,
        idle_expires_at: BASE_TIME + 86_400_000,
        expires_at: BASE_TIME + 2_592_000_000,
        is_current: false,
      },
    ]);
    mockRevokeSession.mockResolvedValue(undefined);
    mockRevokeOtherSessions.mockResolvedValue({ ok: true, revoked_count: 1 });
  });

  it("renders active sessions with current device badge and no revoke button for current", async () => {
    render(<SessionsManager />);
    await waitFor(() => {
      expect(screen.getByText("MacBook Safari")).toBeInTheDocument();
    });
    expect(screen.getByText("目前裝置")).toBeInTheDocument();
    expect(screen.getByText("iPhone Chrome")).toBeInTheDocument();
    expect(
      screen.queryByTestId("revoke-session-sess_current"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("revoke-session-sess_other")).toBeInTheDocument();
  });

  it("revokes an individual other session", async () => {
    render(<SessionsManager />);
    const btn = await screen.findByTestId("revoke-session-sess_other");
    fireEvent.click(btn);
    await waitFor(() => {
      expect(mockRevokeSession).toHaveBeenCalledWith("sess_other");
      expect(screen.queryByText("iPhone Chrome")).not.toBeInTheDocument();
    });
  });

  it("revokes all other sessions", async () => {
    render(<SessionsManager />);
    const btn = await screen.findByTestId("revoke-other-sessions-btn");
    fireEvent.click(btn);
    await waitFor(() => {
      expect(mockRevokeOtherSessions).toHaveBeenCalledTimes(1);
      expect(screen.queryByText("iPhone Chrome")).not.toBeInTheDocument();
    });
  });
});
