import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OidcIdentitiesManager } from "./OidcIdentitiesManager";

const fetchIdentities = vi.fn();
const fetchPendingOidcLink = vi.fn();
const confirmPendingOidcLink = vi.fn();
const cancelPendingOidcLink = vi.fn();
const unlinkIdentity = vi.fn();
const stepUpWithPassword = vi.fn();
const stepUpWithPasskey = vi.fn();

vi.mock("@/shared/auth/oidcApi", async () => {
  const actual = await vi.importActual<typeof import("@/shared/auth/oidcApi")>(
    "@/shared/auth/oidcApi",
  );
  return {
    ...actual,
    fetchIdentities: (...args: unknown[]) => fetchIdentities(...args),
    fetchPendingOidcLink: (...args: unknown[]) => fetchPendingOidcLink(...args),
    confirmPendingOidcLink: (...args: unknown[]) =>
      confirmPendingOidcLink(...args),
    cancelPendingOidcLink: (...args: unknown[]) =>
      cancelPendingOidcLink(...args),
    unlinkIdentity: (...args: unknown[]) => unlinkIdentity(...args),
    stepUpWithPassword: (...args: unknown[]) => stepUpWithPassword(...args),
    stepUpWithPasskey: (...args: unknown[]) => stepUpWithPasskey(...args),
  };
});

describe("OidcIdentitiesManager", () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    fetchIdentities.mockReset();
    fetchPendingOidcLink.mockReset();
    confirmPendingOidcLink.mockReset();
    cancelPendingOidcLink.mockReset();
    unlinkIdentity.mockReset();
    stepUpWithPassword.mockReset();
    stepUpWithPasskey.mockReset();
    fetchPendingOidcLink.mockResolvedValue(null);
  });

  it("opens StepUpModal when linking with stale step-up and unlocks on password verify", async () => {
    const user = userEvent.setup();
    fetchIdentities.mockResolvedValue({
      hasPassword: true,
      passkeyCount: 0,
      identities: [],
      configuredProviders: [{ id: "google", label: "Google" }],
      stepUpValid: false,
      stepUpExpiresAt: Date.now() - 1000,
    });
    stepUpWithPassword.mockResolvedValue({
      ok: true,
      stepUpExpiresAt: Date.now() + 600_000,
    });

    render(<OidcIdentitiesManager />);
    const linkBtn = await screen.findByTestId("oidc-link-google");
    await user.click(linkBtn);

    expect(await screen.findByTestId("step-up-modal")).toBeInTheDocument();
    await user.type(screen.getByLabelText(/輸入目前密碼/), "secret123");
    await user.click(screen.getByRole("button", { name: "使用密碼驗證" }));

    await waitFor(() => {
      expect(stepUpWithPassword).toHaveBeenCalledWith("secret123");
    });
    expect(screen.queryByTestId("step-up-modal")).not.toBeInTheDocument();
  });

  it("disables unlink when sole remaining sign-in method", async () => {
    fetchIdentities.mockResolvedValue({
      hasPassword: false,
      passkeyCount: 0,
      identities: [
        {
          id: "fid_1",
          provider: "google",
          providerLabel: "Google",
          issuer: "https://accounts.google.com",
          emailSnapshot: "solo@gmail.com",
          createdAt: Date.now(),
        },
      ],
      configuredProviders: [{ id: "google", label: "Google" }],
      stepUpValid: true,
      stepUpExpiresAt: Date.now() + 600_000,
    });

    render(<OidcIdentitiesManager />);
    const unlinkBtn = await screen.findByRole("button", { name: "解除連結" });
    expect(unlinkBtn).toBeDisabled();
    expect(screen.getByText(/目前僅剩此登入方式/)).toBeInTheDocument();
  });

  it("renders email-mismatch confirmation panel showing both addresses", async () => {
    const user = userEvent.setup();
    fetchIdentities.mockResolvedValue({
      hasPassword: true,
      passkeyCount: 0,
      identities: [],
      configuredProviders: [{ id: "google", label: "Google" }],
      stepUpValid: true,
      stepUpExpiresAt: Date.now() + 600_000,
    });
    fetchPendingOidcLink.mockResolvedValue({
      provider: "google",
      providerLabel: "Google",
      idpEmail: "alice-google@gmail.com",
      accountEmail: "alice@example.com",
      expiresAt: Date.now() + 600_000,
    });
    confirmPendingOidcLink.mockResolvedValue(undefined);

    render(<OidcIdentitiesManager />);
    const panel = await screen.findByTestId("oidc-email-mismatch-panel");
    expect(panel).toHaveTextContent("alice@example.com");
    expect(panel).toHaveTextContent("alice-google@gmail.com");

    await user.click(screen.getByRole("button", { name: "確認連結" }));
    await waitFor(() => {
      expect(confirmPendingOidcLink).toHaveBeenCalledTimes(1);
    });
  });
});
