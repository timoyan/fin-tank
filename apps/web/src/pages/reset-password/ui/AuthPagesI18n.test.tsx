import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import ResetPasswordPage from "@/pages/reset-password/ui/ResetPasswordPage";
import VerifyEmailPage from "@/pages/verify-email/ui/VerifyEmailPage";
import { setLocale } from "@/shared/i18n";

describe("ResetPasswordPage and VerifyEmailPage i18n", () => {
  it("renders ResetPasswordPage in English and Traditional Chinese", async () => {
    await setLocale("en");
    const { rerender } = render(
      <MemoryRouter initialEntries={["/reset-password"]}>
        <ResetPasswordPage />
      </MemoryRouter>,
    );
    expect(
      screen.getByRole("heading", { name: "Reset password" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "This link is invalid or has expired",
    );

    await setLocale("zh-TW");
    rerender(
      <MemoryRouter initialEntries={["/reset-password"]}>
        <ResetPasswordPage />
      </MemoryRouter>,
    );
    expect(
      screen.getByRole("heading", { name: "重設密碼" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("連結無效或已過期");
  });

  it("renders VerifyEmailPage in English and Traditional Chinese", async () => {
    await setLocale("en");
    const { rerender } = render(
      <MemoryRouter initialEntries={["/verify-email"]}>
        <VerifyEmailPage />
      </MemoryRouter>,
    );
    expect(
      screen.getByRole("heading", { name: "Email verification" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Invalid or expired verification code",
    );

    await setLocale("zh-TW");
    rerender(
      <MemoryRouter initialEntries={["/verify-email"]}>
        <VerifyEmailPage />
      </MemoryRouter>,
    );
    expect(
      screen.getByRole("heading", { name: "信箱驗證" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("無效的驗證碼或已過期");
  });
});
