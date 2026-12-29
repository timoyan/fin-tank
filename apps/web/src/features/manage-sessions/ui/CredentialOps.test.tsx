import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AddPasswordSection } from "./AddPasswordSection";
import { EmailChangeSection } from "./EmailChangeSection";

const mockAddPassword = vi.fn();
const mockRequestEmailChange = vi.fn();
const mockFetchIdentities = vi.fn();

vi.mock("@/shared/auth/sessionOpsApi", () => ({
  addPassword: (pw: string) => mockAddPassword(pw),
  requestEmailChange: (email: string) => mockRequestEmailChange(email),
  isStepUpRequiredError: async (err: unknown) =>
    Boolean(
      err &&
        typeof err === "object" &&
        "code" in err &&
        (err as { code?: string }).code === "step_up_required",
    ),
}));

vi.mock("@/shared/auth/oidcApi", () => ({
  fetchIdentities: () => mockFetchIdentities(),
  oidcApiErrorMessage: async (err: unknown) =>
    err instanceof Error ? err.message : "操作失敗",
}));

vi.mock("@/shared/auth/StepUpModal", () => ({
  StepUpModal: ({
    isOpen,
    onVerified,
  }: {
    isOpen: boolean;
    onVerified: (expiresAt: number) => void;
  }) =>
    isOpen ? (
      <div data-testid="step-up-modal">
        <button type="button" onClick={() => onVerified(Date.now() + 600_000)}>
          完成驗證
        </button>
      </div>
    ) : null,
}));

describe("AddPasswordSection", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFetchIdentities.mockResolvedValue({
      hasPassword: false,
      passkeyCount: 0,
      identities: [
        {
          id: "id_1",
          provider: "google",
          providerLabel: "Google",
          issuer: "https://accounts.google.com",
          emailSnapshot: "a@example.com",
          createdAt: 1,
        },
      ],
      configuredProviders: [],
      stepUpValid: false,
      stepUpExpiresAt: 0,
    });
  });

  it("validates minimum length and matching confirmation", async () => {
    render(<AddPasswordSection />);
    fireEvent.change(screen.getByLabelText("新密碼（至少 8 字元）"), {
      target: { value: "short" },
    });
    fireEvent.change(screen.getByLabelText("確認新密碼"), {
      target: { value: "short" },
    });
    fireEvent.click(screen.getByRole("button", { name: "新增密碼" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("至少需 8");
    expect(mockAddPassword).not.toHaveBeenCalled();
  });

  it("opens StepUpModal on step_up_required and retries addPassword after verification", async () => {
    const onSuccess = vi.fn();
    mockAddPassword
      .mockRejectedValueOnce({ code: "step_up_required" })
      .mockResolvedValueOnce(undefined);

    render(<AddPasswordSection onSuccess={onSuccess} />);
    fireEvent.change(screen.getByLabelText("新密碼（至少 8 字元）"), {
      target: { value: "securepass123" },
    });
    fireEvent.change(screen.getByLabelText("確認新密碼"), {
      target: { value: "securepass123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "新增密碼" }));

    const verifyBtn = await screen.findByRole("button", { name: "完成驗證" });
    fireEvent.click(verifyBtn);

    await waitFor(() => {
      expect(mockAddPassword).toHaveBeenCalledTimes(2);
      expect(onSuccess).toHaveBeenCalledTimes(1);
    });
  });
});

describe("EmailChangeSection", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFetchIdentities.mockResolvedValue({
      hasPassword: true,
      passkeyCount: 0,
      identities: [],
      configuredProviders: [],
      stepUpValid: false,
      stepUpExpiresAt: 0,
    });
  });

  it("submits email change request and renders dev preview link when returned", async () => {
    mockRequestEmailChange.mockResolvedValue({
      ok: true,
      sent: true,
      preview_link: "https://example.com/?emailChangeToken=abc",
    });

    render(<EmailChangeSection currentEmail="old@example.com" />);
    fireEvent.change(screen.getByLabelText("新信箱地址"), {
      target: { value: "new@example.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: "寄送變更確認信" }));

    await waitFor(() => {
      expect(mockRequestEmailChange).toHaveBeenCalledWith("new@example.com");
      expect(screen.getByRole("status")).toHaveTextContent("已寄出驗證信");
      expect(screen.getByText(/開發預覽連結/)).toBeInTheDocument();
    });
  });
});
