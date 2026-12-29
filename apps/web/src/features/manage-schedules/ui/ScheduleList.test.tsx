import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ScheduleList } from "@/features/manage-schedules/ui/ScheduleList";
import { normalizeSchedule } from "@/shared/model/finance/scheduleNormalize";

describe("ScheduleList", () => {
  afterEach(() => {
    cleanup();
  });

  it("shows next occurrence and pause state for v2 rules", async () => {
    const user = userEvent.setup();
    const onTogglePause = vi.fn();
    const rule = normalizeSchedule({
      id: "s-v2",
      name: "手機費",
      kind: "cash",
      amount: -800,
      frequency: "monthly",
      dayOfMonth: 15,
      startDate: "2025-01-01",
      source_funding_id: "t1",
      category_id: "c1",
      rule_model: "v2",
      is_paused: 0,
      updated_at: 1,
      is_deleted: 0,
    });

    render(
      <ScheduleList
        schedules={[rule]}
        tanks={[
          {
            id: "t1",
            name: "活存",
            type: "cash",
            balance: 0,
            currency: "TWD",
            updated_at: 0,
            is_deleted: 0,
          },
        ]}
        tankTypes={[]}
        categories={[
          {
            id: "c1",
            group_id: "g",
            name: "手機",
            type: "expense",
            updated_at: 0,
            is_deleted: 0,
          },
        ]}
        instruments={[]}
        onDelete={vi.fn()}
        onTogglePause={onTogglePause}
      />,
    );

    expect(screen.getByText(/下期/)).toBeInTheDocument();
    expect(screen.queryByText("已暫停")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "暫停" }));
    expect(onTogglePause).toHaveBeenCalledWith(
      expect.objectContaining({ id: "s-v2" }),
    );
  });

  it("shows legacy rebuild actions", async () => {
    const user = userEvent.setup();
    const onRebuild = vi.fn();
    const rule = normalizeSchedule({
      id: "s-old",
      name: "舊規則",
      kind: "cash",
      amount: -1,
      frequency: "monthly",
      dayOfMonth: 1,
      startDate: "2024-01-01",
      source_funding_id: "t1",
      category_id: "c1",
      updated_at: 1,
      is_deleted: 0,
    });
    expect(rule.rule_model).toBe("legacy");

    render(
      <ScheduleList
        schedules={[rule]}
        tanks={[]}
        tankTypes={[]}
        categories={[]}
        instruments={[]}
        legacyMode
        onDelete={vi.fn()}
        onRebuild={onRebuild}
        onDismiss={vi.fn()}
      />,
    );

    expect(screen.getByTestId("legacy-schedule-s-old")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "重建為新規則" }));
    expect(onRebuild).toHaveBeenCalled();
  });
});
