import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DateField } from "./DateField";
import { DialogShell } from "./DialogShell";
import {
  buildPickerDayGrid,
  getLocalTodayYmd,
  parseYmdParts,
} from "./datePickerUtils";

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

describe("DateField", () => {
  afterEach(() => {
    cleanup();
    window.matchMedia = originalMatchMedia;
  });

  it("renders native date input on touch devices (pointer: coarse)", () => {
    mockPointerFine(false);
    const onChange = vi.fn();
    render(
      <DateField value="2026-06-15" onChange={onChange} aria-label="日期" />,
    );
    const input = screen.getByLabelText("日期") as HTMLInputElement;
    expect(input.type).toBe("date");
    fireEvent.change(input, { target: { value: "2026-06-20" } });
    expect(onChange).toHaveBeenCalledWith("2026-06-20");
  });

  it("opens custom calendar popover on desktop and selects a day", async () => {
    mockPointerFine(true);
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <DateField value="2026-06-15" onChange={onChange} aria-label="日期" />,
    );

    const trigger = screen.getByRole("button", { name: "開啟日曆" });
    await user.click(trigger);

    const day20 = await screen.findByRole("button", { name: "2026-06-20" });
    await user.click(day20);
    expect(onChange).toHaveBeenCalledWith("2026-06-20");
  });

  it("propagates synchronous text input changes on desktop", () => {
    mockPointerFine(true);
    const onChange = vi.fn();
    render(
      <DateField value="2026-06-15" onChange={onChange} aria-label="日期" />,
    );

    const input = screen.getByLabelText("日期");
    expect(input).toHaveAttribute("pattern", "\\d{4}-\\d{2}-\\d{2}");
    fireEvent.change(input, { target: { value: "2026-06-22" } });
    expect(onChange).toHaveBeenCalledWith("2026-06-22");
  });

  it("supports 今天 and optional 清除 actions in desktop popover", async () => {
    mockPointerFine(true);
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <DateField value="2026-06-15" onChange={onChange} aria-label="日期" />,
    );

    await user.click(screen.getByRole("button", { name: "開啟日曆" }));
    await user.click(await screen.findByRole("button", { name: "今天" }));
    expect(onChange).toHaveBeenCalledWith(getLocalTodayYmd());

    await user.click(screen.getByRole("button", { name: "開啟日曆" }));
    await user.click(await screen.findByRole("button", { name: "清除" }));
    expect(onChange).toHaveBeenCalledWith("");
  });

  it("disables input and trigger when disabled", () => {
    mockPointerFine(true);
    render(
      <DateField
        value="2026-06-15"
        onChange={vi.fn()}
        disabled
        aria-label="日期"
      />,
    );
    expect(screen.getByLabelText("日期")).toBeDisabled();
    expect(screen.getByRole("button", { name: "開啟日曆" })).toBeDisabled();
  });

  it("disables days outside min and max range", async () => {
    mockPointerFine(true);
    const user = userEvent.setup();
    render(
      <DateField
        value="2026-06-15"
        min="2026-06-10"
        max="2026-06-20"
        onChange={vi.fn()}
        aria-label="日期"
      />,
    );

    await user.click(screen.getByRole("button", { name: "開啟日曆" }));
    expect(
      await screen.findByRole("button", { name: "2026-06-09" }),
    ).toBeDisabled();
    expect(screen.getByRole("button", { name: "2026-06-15" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "2026-06-21" })).toBeDisabled();
  });

  it("switches across day, month, and year views", async () => {
    mockPointerFine(true);
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <DateField value="2026-06-15" onChange={onChange} aria-label="日期" />,
    );

    await user.click(screen.getByRole("button", { name: "開啟日曆" }));
    await user.click(await screen.findByRole("button", { name: "2026年6月" }));
    await user.click(await screen.findByRole("button", { name: "2026年" }));
    await user.click(await screen.findByRole("button", { name: "2025年" }));
    await user.click(await screen.findByRole("button", { name: "2025年3月" }));
    await user.click(await screen.findByRole("button", { name: "2025-03-10" }));
    expect(onChange).toHaveBeenCalledWith("2025-03-10");
  });

  it("dismisses popover on outside click", async () => {
    mockPointerFine(true);
    const user = userEvent.setup();
    render(
      <div>
        <button type="button">外部按鈕</button>
        <DateField value="2026-06-15" onChange={vi.fn()} aria-label="日期" />
      </div>,
    );

    await user.click(screen.getByRole("button", { name: "開啟日曆" }));
    expect(
      await screen.findByRole("button", { name: "2026-06-20" }),
    ).toBeInTheDocument();

    fireEvent.mouseDown(screen.getByRole("button", { name: "外部按鈕" }));
    expect(
      screen.queryByRole("button", { name: "2026-06-20" }),
    ).not.toBeInTheDocument();
  });

  it("closes only the popover on Escape inside DialogShell without closing the dialog", async () => {
    mockPointerFine(true);
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(
      <DialogShell ariaLabel="測試對話框" onClose={onClose}>
        <DateField value="2026-06-15" onChange={vi.fn()} aria-label="日期" />
      </DialogShell>,
    );

    await user.click(screen.getByRole("button", { name: "開啟日曆" }));
    expect(
      await screen.findByRole("button", { name: "2026-06-20" }),
    ).toBeInTheDocument();

    await user.keyboard("{Escape}");
    expect(
      screen.queryByRole("button", { name: "2026-06-20" }),
    ).not.toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    expect(
      screen.getByRole("dialog", { name: "測試對話框" }),
    ).toBeInTheDocument();
  });
});

describe("datePickerUtils edge cases", () => {
  it("validates leap-year dates accurately", () => {
    expect(parseYmdParts("2024-02-29")).toEqual({
      year: 2024,
      month: 2,
      day: 29,
    });
    expect(parseYmdParts("2025-02-29")).toBeNull();
  });

  it("builds Dec/Jan grid boundaries with real adjacent month dates", () => {
    const decGrid = buildPickerDayGrid(2026, 12);
    expect(decGrid).toHaveLength(6);
    expect(decGrid[0][0]).toEqual({
      ymd: "2026-11-29",
      day: 29,
      outside: true,
    });
    expect(decGrid[5][6]).toEqual({
      ymd: "2027-01-09",
      day: 9,
      outside: true,
    });

    const janGrid = buildPickerDayGrid(2027, 1);
    expect(janGrid).toHaveLength(6);
    expect(janGrid[0][0]).toEqual({
      ymd: "2026-12-27",
      day: 27,
      outside: true,
    });
    expect(janGrid[5][6]).toEqual({
      ymd: "2027-02-06",
      day: 6,
      outside: true,
    });
  });
});
