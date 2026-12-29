import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PasswordSecurityTab } from "./PasswordSecurityTab";

const mockFetchIdentities = vi.fn();
const mockAddPassword = vi.fn();
const mockChangePasswordRequest = vi.fn();

vi.mock("@/shared/model/appContext", () => ({
  useApp: () => ({
    user: { id: "u1", email: "alice@example.com" },
  }),
}));

vi.mock("@/shared/auth/oidcApi", () => ({
  fetchIdentities: (...args: unknown[]) => mockFetchIdentities(...args),
  fetchPendingOidcLink: vi.fn().mockResolvedValue(null),
  oidcApiErrorMessage: vi.fn().mockResolvedValue("操作失敗"),
  oidcCallbackErrorMessage: vi.fn().mockReturnValue("錯誤"),
  oidcStartUrl: vi.fn().mockReturnValue("/api/auth/oidc/google/start"),
}));

vi.mock("@/shared/auth/sessionOpsApi", () => ({
  addPassword: (...args: unknown[]) => mockAddPassword(...args),
  fetchActiveSessions: vi.fn().mockResolvedValue([]),
  fetchAuditEvents: vi.fn().mockResolvedValue([]),
  isStepUpRequiredError: vi.fn().mockResolvedValue(false),
  requestEmailChange: vi.fn(),
  revokeOtherSessions: vi.fn(),
  revokeSession: vi.fn(),
}));

vi.mock("@/shared/auth/passkeyApi", () => ({
  deletePasskey: vi.fn(),
  isPasskeyCancellationError: vi.fn().mockReturnValue(false),
  listPasskeys: vi.fn().mockResolvedValue([]),
  passkeyErrorMessage: vi.fn().mockResolvedValue("失敗"),
  requestPasskeyRegisterOptions: vi.fn(),
  verifyPasskeyRegister: vi.fn(),
}));

vi.mock("@/shared/auth/authApi", () => ({
  authErrorMessage: vi.fn().mockResolvedValue("失敗"),
  changePasswordRequest: (...args: unknown[]) =>
    mockChangePasswordRequest(...args),
}));

describe("PasswordSecurityTab", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFetchIdentities.mockResolvedValue({
      hasPassword: true,
      passkeyCount: 0,
      identities: [],
      configuredProviders: [],
      stepUpValid: true,
      stepUpExpiresAt: Date.now() + 60_000,
    });
  });

  afterEach(() => {
    cleanup();
  });

  it("renders two-column grid with credential forms collapsed by default", async () => {
    render(<PasswordSecurityTab />);

    expect(screen.getByTestId("password-security-grid")).toBeInTheDocument();
    expect(screen.getByTestId("credentials-summary-card")).toBeInTheDocument();
    expect(screen.getByText("alice@example.com")).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText("已設定密碼")).toBeInTheDocument();
    });

    expect(screen.queryByTestId("email-change-section")).toBeNull();
    expect(screen.queryByTestId("change-password-form")).toBeNull();
    expect(screen.queryByTestId("add-password-section")).toBeNull();

    expect(screen.getByTestId("oidc-identities-manager")).toBeInTheDocument();
    expect(screen.getByTestId("passkey-manager")).toBeInTheDocument();
    expect(screen.getByTestId("sessions-manager")).toBeInTheDocument();
    expect(screen.getByTestId("security-audit-log")).toBeInTheDocument();
  });

  it("expands and cancels email and password forms mutually exclusively", async () => {
    const user = userEvent.setup();
    render(<PasswordSecurityTab />);

    await waitFor(() => {
      expect(screen.getByTestId("toggle-password-form-btn")).toBeEnabled();
    });

    const emailBtn = screen.getByTestId("toggle-email-change-btn");
    const passwordBtn = screen.getByTestId("toggle-password-form-btn");

    await user.click(emailBtn);
    expect(emailBtn).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByTestId("email-change-section")).toBeInTheDocument();
    expect(screen.queryByTestId("change-password-form")).toBeNull();

    await user.click(passwordBtn);
    expect(passwordBtn).toHaveAttribute("aria-expanded", "true");
    expect(emailBtn).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByTestId("email-change-section")).toBeNull();
    expect(screen.getByTestId("change-password-form")).toBeInTheDocument();

    await user.click(
      within(screen.getByTestId("change-password-form")).getByRole("button", {
        name: "取消",
      }),
    );
    expect(screen.queryByTestId("change-password-form")).toBeNull();
    expect(passwordBtn).toHaveAttribute("aria-expanded", "false");
  });

  it("shows add-password flow for passwordless account and updates status after success", async () => {
    const user = userEvent.setup();
    mockFetchIdentities.mockResolvedValue({
      hasPassword: false,
      passkeyCount: 0,
      identities: [],
      configuredProviders: [],
      stepUpValid: true,
      stepUpExpiresAt: Date.now() + 60_000,
    });
    mockAddPassword.mockResolvedValue(undefined);

    render(<PasswordSecurityTab />);

    await waitFor(() => {
      expect(screen.getByText("尚未設定密碼")).toBeInTheDocument();
    });

    const passwordBtn = screen.getByTestId("toggle-password-form-btn");
    expect(passwordBtn).toHaveTextContent("設定密碼");

    await user.click(passwordBtn);
    const addSection = screen.getByTestId("add-password-section");
    expect(addSection).toBeInTheDocument();

    await user.type(
      within(addSection).getByLabelText("新密碼（至少 8 字元）"),
      "StrongPass123",
    );
    await user.type(
      within(addSection).getByLabelText("確認新密碼"),
      "StrongPass123",
    );
    await user.click(
      within(addSection).getByRole("button", { name: "新增密碼" }),
    );

    await waitFor(() => {
      expect(mockAddPassword).toHaveBeenCalledWith("StrongPass123");
      expect(screen.getByText("已設定密碼")).toBeInTheDocument();
    });

    expect(screen.queryByTestId("add-password-section")).toBeNull();
    expect(screen.getByTestId("toggle-password-form-btn")).toHaveTextContent(
      "變更密碼",
    );
    expect(screen.getByRole("status")).toHaveTextContent("已成功新增密碼");
  });

  it("collapses change-password form and shows notice after success", async () => {
    const user = userEvent.setup();
    mockChangePasswordRequest.mockResolvedValue(undefined);

    render(<PasswordSecurityTab />);

    await waitFor(() => {
      expect(screen.getByTestId("toggle-password-form-btn")).toBeEnabled();
    });

    await user.click(screen.getByTestId("toggle-password-form-btn"));
    const form = screen.getByTestId("change-password-form");

    await user.type(within(form).getByLabelText("目前密碼"), "OldPass123");
    await user.type(
      within(form).getByLabelText("新密碼（至少 8 碼）"),
      "NewPass123",
    );
    await user.type(within(form).getByLabelText("確認新密碼"), "NewPass123");
    await user.click(within(form).getByRole("button", { name: "更新密碼" }));

    await waitFor(() => {
      expect(mockChangePasswordRequest).toHaveBeenCalledWith(
        "OldPass123",
        "NewPass123",
      );
      expect(screen.queryByTestId("change-password-form")).toBeNull();
    });

    expect(screen.getByTestId("toggle-password-form-btn")).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(screen.getByRole("status")).toHaveTextContent("密碼已更新。");
  });
});
