import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import MoreLayout from "@/widgets/more-workspace";

describe("MoreLayout", () => {
  afterEach(() => {
    cleanup();
  });

  it("renders 4 tabs: 帳號, 排程, 設定, 匯率 and marks active tab", () => {
    render(
      <MoreLayout activeTab="account" onTabChange={vi.fn()}>
        <div>帳號內容</div>
      </MoreLayout>,
    );

    expect(screen.getByRole("button", { name: "帳號" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("button", { name: "排程" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(screen.getByRole("button", { name: "設定" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(screen.getByRole("button", { name: "匯率" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(screen.getByText("帳號內容")).toBeInTheDocument();
  });

  it("calls onTabChange when a tab button is clicked", async () => {
    const user = userEvent.setup();
    const handleTabChange = vi.fn();

    render(
      <MoreLayout activeTab="account" onTabChange={handleTabChange}>
        <div>內容</div>
      </MoreLayout>,
    );

    await user.click(screen.getByRole("button", { name: "排程" }));
    expect(handleTabChange).toHaveBeenCalledWith("schedule");

    await user.click(screen.getByRole("button", { name: "設定" }));
    expect(handleTabChange).toHaveBeenCalledWith("settings");

    await user.click(screen.getByRole("button", { name: "匯率" }));
    expect(handleTabChange).toHaveBeenCalledWith("rates");
  });
});
