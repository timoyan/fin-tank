import { render, screen } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { describe, expect, it, vi } from "vitest";
import { OidcLoginButtons } from "@/features/manage-oidc/ui/OidcLoginButtons";
import { PasskeyLoginButton } from "@/features/manage-passkeys/ui/PasskeyLoginButton";
import { i18n, setLocale } from "@/shared/i18n";

vi.mock("@simplewebauthn/browser", () => ({
  browserSupportsWebAuthn: () => true,
  startAuthentication: vi.fn(),
}));

describe("Auth buttons i18n (OidcLoginButtons & PasskeyLoginButton)", () => {
  it("renders OidcLoginButtons in zh-TW and en", async () => {
    await setLocale("zh-TW");
    const { rerender } = render(
      <I18nextProvider i18n={i18n}>
        <OidcLoginButtons providers={[{ id: "google", label: "Google" }]} />
      </I18nextProvider>,
    );
    expect(
      screen.getByRole("button", { name: "使用 Google 登入" }),
    ).toBeInTheDocument();

    await setLocale("en");
    rerender(
      <I18nextProvider i18n={i18n}>
        <OidcLoginButtons providers={[{ id: "google", label: "Google" }]} />
      </I18nextProvider>,
    );
    expect(
      screen.getByRole("button", { name: "Sign in with Google" }),
    ).toBeInTheDocument();
  });

  it("renders PasskeyLoginButton in zh-TW and en", async () => {
    await setLocale("zh-TW");
    const { rerender } = render(
      <I18nextProvider i18n={i18n}>
        <PasskeyLoginButton onAuthenticated={vi.fn()} />
      </I18nextProvider>,
    );
    expect(screen.getByText("或")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "使用 Passkey 登入" }),
    ).toBeInTheDocument();

    await setLocale("en");
    rerender(
      <I18nextProvider i18n={i18n}>
        <PasskeyLoginButton onAuthenticated={vi.fn()} />
      </I18nextProvider>,
    );
    expect(screen.getByText("or")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Sign in with Passkey" }),
    ).toBeInTheDocument();
  });
});
