import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PasskeyManager } from "./PasskeyManager";

const mockBrowserSupportsWebAuthn = vi.fn();
const mockStartRegistration = vi.fn();

vi.mock("@simplewebauthn/browser", () => ({
  browserSupportsWebAuthn: () => mockBrowserSupportsWebAuthn(),
  startRegistration: (...args: unknown[]) => mockStartRegistration(...args),
}));

const mockListPasskeys = vi.fn();
const mockRequestRegisterOptions = vi.fn();
const mockVerifyRegister = vi.fn();
const mockDeletePasskey = vi.fn();

vi.mock("@/shared/auth/passkeyApi", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/shared/auth/passkeyApi")>();
  return {
    ...actual,
    listPasskeys: (...args: unknown[]) => mockListPasskeys(...args),
    requestPasskeyRegisterOptions: (...args: unknown[]) =>
      mockRequestRegisterOptions(...args),
    verifyPasskeyRegister: (...args: unknown[]) => mockVerifyRegister(...args),
    deletePasskey: (...args: unknown[]) => mockDeletePasskey(...args),
  };
});

describe("PasskeyManager", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockBrowserSupportsWebAuthn.mockReturnValue(true);
    mockListPasskeys.mockResolvedValue([]);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("shows unsupported browser notice when WebAuthn is unavailable", async () => {
    mockBrowserSupportsWebAuthn.mockReturnValue(false);
    render(<PasskeyManager />);
    expect(
      await screen.findByText("此瀏覽器或環境不支援 Passkey。"),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "新增 Passkey" }),
    ).not.toBeInTheDocument();
  });

  it("renders registered passkeys with metadata, 尚未使用, and 已同步 badge", async () => {
    mockListPasskeys.mockResolvedValue([
      {
        id: "pk_1",
        name: "MacBook Touch ID",
        device_type: "multiDevice",
        backed_up: true,
        created_at: 1765880000000,
        last_used_at: null,
      },
      {
        id: "pk_2",
        name: "YubiKey 5C",
        device_type: "singleDevice",
        backed_up: false,
        created_at: 1765880000000,
        last_used_at: 1765890000000,
      },
    ]);

    render(<PasskeyManager />);
    expect(await screen.findByText("MacBook Touch ID")).toBeInTheDocument();
    expect(screen.getByText("已同步")).toBeInTheDocument();
    expect(screen.getByText("尚未使用")).toBeInTheDocument();
    expect(screen.getByText("YubiKey 5C")).toBeInTheDocument();
    expect(screen.getByText(/最後使用 /)).toBeInTheDocument();
  });

  it("registers a new Passkey with custom name and refreshes list", async () => {
    const user = userEvent.setup();
    const createdItem = {
      id: "pk_new",
      name: "Work Laptop",
      device_type: "multiDevice",
      backed_up: true,
      created_at: 1765880000000,
      last_used_at: null,
    };
    mockListPasskeys
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([createdItem]);
    mockRequestRegisterOptions.mockResolvedValue({
      challengeId: "wac_1",
      options: { challenge: "abc" },
    });
    mockStartRegistration.mockResolvedValue({ id: "cred_1" });
    mockVerifyRegister.mockResolvedValue(createdItem);

    render(<PasskeyManager />);
    await screen.findByText("尚未註冊任何 Passkey。");

    const input = screen.getByLabelText("裝置名稱（選填）");
    await user.type(input, "Work Laptop");
    await user.click(screen.getByRole("button", { name: "新增 Passkey" }));

    expect(await screen.findByRole("status")).toHaveTextContent(
      "已新增 Passkey「Work Laptop」。",
    );
    expect(mockVerifyRegister).toHaveBeenCalledWith(
      "wac_1",
      { id: "cred_1" },
      "Work Laptop",
    );
    expect(screen.getByText("Work Laptop")).toBeInTheDocument();
  });

  it("shows calm cancellation status on NotAllowedError", async () => {
    const user = userEvent.setup();
    mockRequestRegisterOptions.mockResolvedValue({
      challengeId: "wac_1",
      options: { challenge: "abc" },
    });
    const abortErr = new Error("User cancelled");
    abortErr.name = "NotAllowedError";
    mockStartRegistration.mockRejectedValue(abortErr);

    render(<PasskeyManager />);
    await screen.findByText("尚未註冊任何 Passkey。");

    await user.click(screen.getByRole("button", { name: "新增 Passkey" }));
    expect(await screen.findByRole("status")).toHaveTextContent(
      "已取消新增 Passkey",
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("deletes Passkey only after window.confirm approval", async () => {
    const user = userEvent.setup();
    const item = {
      id: "pk_del",
      name: "Old Phone",
      device_type: "multiDevice",
      backed_up: true,
      created_at: 1765880000000,
      last_used_at: null,
    };
    mockListPasskeys.mockResolvedValueOnce([item]).mockResolvedValueOnce([]);
    mockDeletePasskey.mockResolvedValue(undefined);
    const confirmSpy = vi.spyOn(window, "confirm");

    render(<PasskeyManager />);
    await screen.findByText("Old Phone");

    confirmSpy.mockReturnValueOnce(false);
    await user.click(screen.getByRole("button", { name: "刪除" }));
    expect(mockDeletePasskey).not.toHaveBeenCalled();

    confirmSpy.mockReturnValueOnce(true);
    await user.click(screen.getByRole("button", { name: "刪除" }));
    await waitFor(() => {
      expect(mockDeletePasskey).toHaveBeenCalledWith("pk_del");
    });
    expect(
      await screen.findByText("尚未註冊任何 Passkey。"),
    ).toBeInTheDocument();
  });
});
