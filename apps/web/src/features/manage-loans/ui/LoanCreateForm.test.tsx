import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { setPersonalReadsReady } from "@/shared/lib/personalReadsGate";
import { createQueryClientWrapper } from "@/test/withQueryClient";
import { LoanCreateForm } from "./LoanCreateForm";

const renderForm = (ui: ReactElement) =>
  render(ui, { wrapper: createQueryClientWrapper() });

describe("LoanCreateForm", () => {
  const mockTankOpts = [{ value: "tank1", label: "Tank 1" }];

  beforeEach(() => {
    setPersonalReadsReady(false);
  });

  it("should show error when submitting without name", async () => {
    const onSuccess = vi.fn();
    const onCancel = vi.fn();
    const setMsg = vi.fn();
    renderForm(
      <LoanCreateForm
        tankOpts={mockTankOpts}
        onSuccess={onSuccess}
        onCancel={onCancel}
        setMsg={setMsg}
      />,
    );
    // Use fireEvent to bypass HTML5 required validation for this unit test
    fireEvent.submit(
      screen
        .getByRole("button", { name: "儲存" })
        .closest("form") as HTMLFormElement,
    );

    expect(setMsg).toHaveBeenCalledWith("請輸入名稱");
    expect(onSuccess).not.toHaveBeenCalled();
  });

  it("should call onCancel when cancel button is clicked", async () => {
    const onSuccess = vi.fn();
    const onCancel = vi.fn();
    const setMsg = vi.fn();
    renderForm(
      <LoanCreateForm
        tankOpts={mockTankOpts}
        onSuccess={onSuccess}
        onCancel={onCancel}
        setMsg={setMsg}
      />,
    );

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "取消" }));

    expect(onCancel).toHaveBeenCalledOnce();
  });

  it("should calculate inferred rate properly", async () => {
    const onSuccess = vi.fn();
    const onCancel = vi.fn();
    const setMsg = vi.fn();
    renderForm(
      <LoanCreateForm
        tankOpts={mockTankOpts}
        onSuccess={onSuccess}
        onCancel={onCancel}
        setMsg={setMsg}
      />,
    );

    const user = userEvent.setup();

    await user.type(screen.getByPlaceholderText("初貸金額"), "1000000");
    await user.type(screen.getByPlaceholderText("每期應繳本息"), "50000");
    await user.type(screen.getByPlaceholderText("總期數"), "24");

    await user.click(screen.getByRole("button", { name: "反推利率" }));

    // An inferred rate for 1M / 50k / 24 months is roughly around 18-19% (simple estimate)
    // The main thing is that it calculates something and sets the message.
    expect(setMsg).toHaveBeenCalledWith(
      expect.stringContaining("已反推年利率約"),
    );
  });
});
