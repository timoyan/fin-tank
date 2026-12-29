import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ResetPasswordPage from "./ResetPasswordPage";

const resetPasswordRequest = vi.fn();
const authErrorMessage = vi.fn();

vi.mock("@/shared/auth/authApi", () => ({
  resetPasswordRequest: (...args: unknown[]) => resetPasswordRequest(...args),
  authErrorMessage: (...args: unknown[]) => authErrorMessage(...args),
}));

function renderPage(search: string) {
  return render(
    <MemoryRouter initialEntries={[`/reset-password${search}`]}>
      <Routes>
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/" element={<div>login-home</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("ResetPasswordPage", () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    resetPasswordRequest.mockReset();
    authErrorMessage.mockReset();
  });

  it("shows invalid link when token is missing", () => {
    renderPage("");
    expect(screen.getByRole("alert")).toHaveTextContent(
      "連結無效或已過期，請重新申請",
    );
  });

  it("submits new password when token is present", async () => {
    const user = userEvent.setup();
    resetPasswordRequest.mockResolvedValue(undefined);
    renderPage("?token=abc");
    await user.type(
      screen.getByLabelText(/新密碼（至少 8 碼）/),
      "password456",
    );
    await user.type(screen.getByLabelText("確認新密碼"), "password456");
    await user.click(screen.getByRole("button", { name: "設定新密碼" }));
    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent("密碼已更新");
    });
    expect(resetPasswordRequest).toHaveBeenCalledWith("abc", "password456");
  });
});
