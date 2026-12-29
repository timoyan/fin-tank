/** @vitest-environment jsdom */
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import MoreLayout from "@/widgets/more-workspace";

describe("MoreLayout mobile navigation", () => {
  it("exposes 退休 tab and triggers navigation callback", () => {
    const onTabChange = vi.fn();
    render(
      <MoreLayout activeTab="account" onTabChange={onTabChange}>
        <div>Body</div>
      </MoreLayout>,
    );

    const retirementTab = screen.getByRole("button", { name: "退休" });
    expect(retirementTab).toBeTruthy();
    fireEvent.click(retirementTab);
    expect(onTabChange).toHaveBeenCalledWith("retirement");
  });
});
