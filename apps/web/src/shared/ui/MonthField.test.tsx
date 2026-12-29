import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getLocalCurrentYm } from "./datePickerUtils";
import { MonthField } from "./MonthField";

const originalMatchMedia = window.matchMedia;

function mockPointerFine(matches: boolean) {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: query === "(pointer: fine)" ? matches : false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
}

describe("MonthField", () => {
  afterEach(() => {
    cleanup();
    window.matchMedia = originalMatchMedia;
  });

  it("renders native month input on touch devices (pointer: coarse)", () => {
    mockPointerFine(false);
    const onChange = vi.fn();
    render(
      <MonthField value="2026-06" onChange={onChange} aria-label="月份" />,
    );
    const input = screen.getByLabelText("月份") as HTMLInputElement;
    expect(input.type).toBe("month");
    fireEvent.change(input, { target: { value: "2026-08" } });
    expect(onChange).toHaveBeenCalledWith("2026-08");
  });

  it("opens month-view popover on desktop and selects a month", async () => {
    mockPointerFine(true);
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <MonthField value="2026-06" onChange={onChange} aria-label="月份" />,
    );

    expect(screen.getByLabelText("月份")).toHaveAttribute(
      "pattern",
      "\\d{4}-\\d{2}",
    );
    await user.click(screen.getByRole("button", { name: "開啟月份選擇器" }));

    const augBtn = await screen.findByRole("button", { name: "2026年8月" });
    await user.click(augBtn);
    expect(onChange).toHaveBeenCalledWith("2026-08");
  });

  it("disables future months beyond max prop", async () => {
    mockPointerFine(true);
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <MonthField
        value="2026-06"
        max="2026-08"
        onChange={onChange}
        aria-label="月份"
      />,
    );

    await user.click(screen.getByRole("button", { name: "開啟月份選擇器" }));
    const sepBtn = await screen.findByRole("button", { name: "2026年9月" });
    expect(sepBtn).toHaveAttribute("data-disabled");
    expect(sepBtn).toBeDisabled();
  });

  it("switches to year view and selects a month in another year", async () => {
    mockPointerFine(true);
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <MonthField value="2026-06" onChange={onChange} aria-label="月份" />,
    );

    await user.click(screen.getByRole("button", { name: "開啟月份選擇器" }));
    await user.click(await screen.findByRole("button", { name: "2026年" }));
    await user.click(await screen.findByRole("button", { name: "2025年" }));
    await user.click(await screen.findByRole("button", { name: "2025年11月" }));
    expect(onChange).toHaveBeenCalledWith("2025-11");
  });

  it("supports 本月 and optional 清除 actions in desktop popover", async () => {
    mockPointerFine(true);
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <MonthField value="2026-06" onChange={onChange} aria-label="月份" />,
    );

    await user.click(screen.getByRole("button", { name: "開啟月份選擇器" }));
    await user.click(await screen.findByRole("button", { name: "本月" }));
    expect(onChange).toHaveBeenCalledWith(getLocalCurrentYm());

    await user.click(screen.getByRole("button", { name: "開啟月份選擇器" }));
    await user.click(await screen.findByRole("button", { name: "清除" }));
    expect(onChange).toHaveBeenCalledWith("");
  });
});
