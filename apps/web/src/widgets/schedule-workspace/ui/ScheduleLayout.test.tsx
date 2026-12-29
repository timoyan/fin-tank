import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import ScheduleLayout from "./ScheduleLayout";

const mockUseApp = vi.fn();

vi.mock("@/shared/model/appContext", () => ({
  useApp: () => mockUseApp(),
}));

vi.mock("@/features/manage-schedules", () => ({
  ScheduleRulesPanel: ({
    selectedId,
    hideTitle,
  }: {
    selectedId?: string | null;
    hideTitle?: boolean;
  }) => (
    <div data-testid="schedule-rules-panel">
      規則列表 (selected: {selectedId ?? "none"}, hideTitle: {String(hideTitle)}
      )
    </div>
  ),
  ScheduleWorkspace: ({
    creating,
    selectedId,
    showBack,
    onClose,
  }: {
    creating?: boolean;
    selectedId?: string | null;
    showBack?: boolean;
    onClose?: () => void;
  }) => (
    <div data-testid="schedule-workspace">
      排程工作區 (creating: {String(creating)}, selected: {selectedId ?? "none"}
      , showBack: {String(showBack)})
      <button type="button" onClick={() => onClose?.()}>
        返回列表
      </button>
    </div>
  ),
}));

describe("ScheduleLayout", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("desktop renders add button at the top right outside the panel", async () => {
    mockUseApp.mockReturnValue({ isMobile: false });
    const user = userEvent.setup();

    render(<ScheduleLayout />);

    const addBtn = screen.getByRole("button", { name: "＋ 新增排程" });
    expect(addBtn).toBeInTheDocument();
    expect(screen.getByTestId("schedule-rules-panel")).toBeInTheDocument();
    expect(screen.getByTestId("schedule-workspace")).toBeInTheDocument();

    await user.click(addBtn);

    expect(screen.getByTestId("schedule-workspace")).toHaveTextContent(
      "creating: true",
    );
  });

  it("mobile list view renders add button at top right and switches to create form on click", async () => {
    mockUseApp.mockReturnValue({ isMobile: true });
    const user = userEvent.setup();

    render(<ScheduleLayout />);

    const addBtn = screen.getByRole("button", { name: "＋ 新增排程" });
    expect(addBtn).toBeInTheDocument();
    expect(screen.getByTestId("schedule-rules-panel")).toBeInTheDocument();
    expect(screen.queryByTestId("schedule-workspace")).not.toBeInTheDocument();

    await user.click(addBtn);

    // Detail / create view appears
    expect(screen.getByTestId("schedule-workspace")).toBeInTheDocument();
    expect(screen.getByTestId("schedule-workspace")).toHaveTextContent(
      "creating: true",
    );
    expect(
      screen.queryByRole("button", { name: "＋ 新增排程" }),
    ).not.toBeInTheDocument();

    // Clicking back returns to list with add button
    await user.click(screen.getByRole("button", { name: "返回列表" }));
    expect(
      screen.getByRole("button", { name: "＋ 新增排程" }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("schedule-rules-panel")).toBeInTheDocument();
  });

  it("embedInMore prop passes hideTitle=true to ScheduleRulesPanel", () => {
    mockUseApp.mockReturnValue({ isMobile: true });

    render(<ScheduleLayout embedInMore />);

    expect(screen.getByTestId("schedule-rules-panel")).toHaveTextContent(
      "hideTitle: true",
    );
  });
});
