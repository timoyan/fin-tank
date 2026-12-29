import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import MonthCalendarGrid from "./MonthCalendarGrid";

describe("MonthCalendarGrid hover", () => {
  afterEach(() => {
    cleanup();
  });

  it("keeps only one floated day when entering another cell", () => {
    const onYearMonthChange = vi.fn();
    render(
      <MonthCalendarGrid
        yearMonth="2026-10"
        onYearMonthChange={onYearMonthChange}
        renderDayContent={(date, view) => (
          <span data-testid={`content-${date}-${view.revealFullText}`}>
            {date}
          </span>
        )}
      />,
    );

    const day1 = screen
      .getByTestId("content-2026-10-01-false")
      .closest("[data-month-cal-date]");
    const day2 = screen
      .getByTestId("content-2026-10-02-false")
      .closest("[data-month-cal-date]");
    expect(day1).toBeInstanceOf(HTMLElement);
    expect(day2).toBeInstanceOf(HTMLElement);
    if (!(day1 instanceof HTMLElement) || !(day2 instanceof HTMLElement)) {
      return;
    }

    fireEvent.mouseEnter(day1);
    expect(document.querySelectorAll("[data-month-cal-float]")).toHaveLength(1);
    expect(
      document.querySelector('[data-month-cal-float="2026-10-01"]'),
    ).toBeTruthy();

    fireEvent.mouseEnter(day2);
    const floats = document.querySelectorAll("[data-month-cal-float]");
    expect(floats).toHaveLength(1);
    expect(floats[0]?.getAttribute("data-month-cal-float")).toBe("2026-10-02");
  });
});
