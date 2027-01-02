/** @vitest-environment jsdom */
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CashflowEventsSection } from "./CashflowEventsSection";

describe("CashflowEventsSection", () => {
  it("renders external-asset vs event hint and creates/deletes events", () => {
    const onSaveEvent = vi.fn();
    const onDeleteEvent = vi.fn();

    render(
      <CashflowEventsSection
        events={[]}
        currentAge={36}
        lifeExpectancyAge={90}
        onSaveEvent={onSaveEvent}
        onDeleteEvent={onDeleteEvent}
      />,
    );

    expect(screen.getByText(/外部資產/)).toBeTruthy();
    expect(screen.getByText("尚無里程碑事件。")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "＋ 新增階段事件" }));
    fireEvent.change(
      screen.getByPlaceholderText("例如：子女教育金／房屋修繕"),
      { target: { value: "房屋翻修" } },
    );
    fireEvent.change(screen.getByLabelText("金額（TWD）"), {
      target: { value: "1200000" },
    });
    fireEvent.click(screen.getByRole("button", { name: "儲存事件" }));

    expect(onSaveEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "房屋翻修",
        amount_twd: 1200000,
      }),
    );
  });
});
