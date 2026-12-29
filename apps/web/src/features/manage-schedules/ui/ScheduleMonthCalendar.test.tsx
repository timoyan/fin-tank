import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import ScheduleMonthCalendar from "@/features/manage-schedules/ui/ScheduleMonthCalendar";
import { normalizeSchedule } from "@/shared/model/finance/scheduleNormalize";

describe("ScheduleMonthCalendar", () => {
  it("calls onSelectSchedule when a schedule chip is clicked", async () => {
    const onSelectSchedule = vi.fn();
    const rule = normalizeSchedule({
      id: "s-cal",
      name: "月曆項",
      kind: "cash",
      amount: -100,
      frequency: "monthly",
      dayOfMonth: 10,
      startDate: "2026-01-01",
      source_funding_id: "t1",
      category_id: "c1",
      rule_model: "v2",
      is_paused: 0,
      updated_at: 1,
      is_deleted: 0,
    });

    render(
      <ScheduleMonthCalendar
        schedules={[rule]}
        onSelectSchedule={onSelectSchedule}
      />,
    );

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /月曆項/ }));

    expect(onSelectSchedule).toHaveBeenCalledWith("s-cal");
  });
});
