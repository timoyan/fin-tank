// @vitest-environment jsdom
import { act, render as rtlRender, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { describe, expect, it, vi } from "vitest";
import { i18n } from "@/shared/i18n";
import { createQueryClientWrapper } from "@/test/withQueryClient";
import { formatScheduleMeta } from "./formatScheduleMeta";
import { ScheduleCreateForm } from "./ScheduleCreateForm";
import ScheduleMonthCalendar from "./ScheduleMonthCalendar";
import { validateScheduleCreateStep } from "./scheduleCreateValidation";

const render = (ui: ReactElement) =>
  rtlRender(ui, { wrapper: createQueryClientWrapper() });

describe("Schedules i18n", () => {
  it("formats schedule metadata and validates steps in en and zh-TW", async () => {
    await i18n.changeLanguage("en");
    expect(
      formatScheduleMeta({
        frequency: "monthly",
        dayOfMonth: 15,
        interval: 1,
      }),
    ).toBe("Monthly · Day 15");
    expect(
      validateScheduleCreateStep(1, {
        name: "",
        amount: "100",
        sourceTankId: "t1",
        destTankId: "",
        kind: "cash",
        categoryId: "c1",
        instrumentId: "",
        investSourceOk: false,
        frequency: "monthly",
        interval: "1",
        intervalYears: "0",
        intervalMonths: "0",
        intervalWeeks: "0",
        intervalDays: "0",
        dayOfMonth: "15",
        weekday: "1",
        monthOfYear: "1",
        startDate: "2026-01-01",
      }),
    ).toBe("Enter a schedule name");

    await i18n.changeLanguage("zh-TW");
    expect(
      formatScheduleMeta({
        frequency: "monthly",
        dayOfMonth: 15,
        interval: 1,
      }),
    ).toBe("每月 15 號");
    expect(
      validateScheduleCreateStep(1, {
        name: "",
        amount: "100",
        sourceTankId: "t1",
        destTankId: "",
        kind: "cash",
        categoryId: "c1",
        instrumentId: "",
        investSourceOk: false,
        frequency: "monthly",
        interval: "1",
        intervalYears: "0",
        intervalMonths: "0",
        intervalWeeks: "0",
        intervalDays: "0",
        dayOfMonth: "15",
        weekday: "1",
        monthOfYear: "1",
        startDate: "2026-01-01",
      }),
    ).toBe("請填寫名稱");
  });

  it("renders ScheduleMonthCalendar and ScheduleCreateForm in en and zh-TW", async () => {
    await i18n.changeLanguage("en");
    render(
      <>
        <ScheduleMonthCalendar schedules={[]} />
        <ScheduleCreateForm onSave={vi.fn()} onCancel={vi.fn()} />
      </>,
    );

    expect(
      screen.getByText("Active schedule dates · Click an item to edit"),
    ).toBeVisible();
    expect(screen.getByText("Mon")).toBeVisible();
    expect(screen.getByRole("heading", { name: "Kind" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Save Schedule" })).toBeVisible();

    await act(async () => {
      await i18n.changeLanguage("zh-TW");
    });

    expect(
      screen.getByText("顯示進行中的排程日期 · 點選項目可編輯"),
    ).toBeVisible();
    expect(screen.getByText("一")).toBeVisible();
    expect(screen.getByRole("heading", { name: "種類" })).toBeVisible();
    expect(screen.getByRole("button", { name: "儲存排程" })).toBeVisible();
  });
});
