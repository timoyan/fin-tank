import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SecurityAuditLog } from "./SecurityAuditLog";

const mockFetchAuditEvents = vi.fn();

vi.mock("@/shared/auth/sessionOpsApi", () => ({
  fetchAuditEvents: () => mockFetchAuditEvents(),
}));

describe("SecurityAuditLog", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders recent audit events with localized labels and outcome badges", async () => {
    mockFetchAuditEvents.mockResolvedValue([
      {
        id: "aud_1",
        event_type: "sign_in_password",
        outcome: "success",
        device_summary: "Desktop Chrome",
        metadata: {},
        created_at: Date.UTC(2026, 11, 26, 8, 0, 0),
      },
      {
        id: "aud_2",
        event_type: "step_up_password",
        outcome: "failure",
        device_summary: "iPhone Safari",
        metadata: { reason: "invalid_password" },
        created_at: Date.UTC(2026, 11, 26, 7, 50, 0),
      },
    ]);

    render(<SecurityAuditLog />);
    await waitFor(() => {
      expect(screen.getByText("密碼登入")).toBeInTheDocument();
    });
    expect(screen.getByText("成功")).toBeInTheDocument();
    expect(screen.getByText("密碼重新驗證")).toBeInTheDocument();
    expect(screen.getByText("失敗")).toBeInTheDocument();
    expect(screen.getByText(/Desktop Chrome/)).toBeInTheDocument();
    expect(screen.getByText(/invalid_password/)).toBeInTheDocument();
  });

  it("renders empty state when no events exist", async () => {
    mockFetchAuditEvents.mockResolvedValue([]);
    render(<SecurityAuditLog />);
    expect(await screen.findByText("尚無安全活動紀錄。")).toBeInTheDocument();
  });
});
