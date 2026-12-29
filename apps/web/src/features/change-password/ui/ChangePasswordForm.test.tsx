import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ChangePasswordForm } from "./ChangePasswordForm";

const changePasswordRequest = vi.fn();
const authErrorMessage = vi.fn();

vi.mock("@/shared/auth/authApi", () => ({
  changePasswordRequest: (...args: unknown[]) => changePasswordRequest(...args),
  authErrorMessage: (...args: unknown[]) => authErrorMessage(...args),
}));

describe("ChangePasswordForm", () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    changePasswordRequest.mockReset();
    authErrorMessage.mockReset();
  });

  it("rejects mismatched confirm without calling API", async () => {
    const user = userEvent.setup();
    render(<ChangePasswordForm />);
    await user.type(screen.getByLabelText("目前密碼"), "password123");
    await user.type(
      screen.getByLabelText(/新密碼（至少 8 碼）/),
      "password456",
    );
    await user.type(screen.getByLabelText("確認新密碼"), "password789");
    await user.click(screen.getByRole("button", { name: "更新密碼" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "兩次新密碼不一致",
    );
    expect(changePasswordRequest).not.toHaveBeenCalled();
  });

  it("shows success after changePasswordRequest", async () => {
    const user = userEvent.setup();
    changePasswordRequest.mockResolvedValue(undefined);
    render(<ChangePasswordForm />);
    await user.type(screen.getByLabelText("目前密碼"), "password123");
    await user.type(
      screen.getByLabelText(/新密碼（至少 8 碼）/),
      "password456",
    );
    await user.type(screen.getByLabelText("確認新密碼"), "password456");
    await user.click(screen.getByRole("button", { name: "更新密碼" }));
    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent("密碼已更新。");
    });
    expect(changePasswordRequest).toHaveBeenCalledWith(
      "password123",
      "password456",
    );
  });
});
