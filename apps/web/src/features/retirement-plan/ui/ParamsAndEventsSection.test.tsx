/** @vitest-environment jsdom */
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { createDefaultRetirementPlan } from "@/shared/model/finance/types";
import { ParamsAndEventsSection } from "./ParamsAndEventsSection";

describe("ParamsAndEventsSection", () => {
  it("validates age ordering, pulls recent expense baseline, and saves milestone events", () => {
    const plan = createDefaultRetirementPlan(1);
    const onUpdatePlan = vi.fn();
    const onSaveEvent = vi.fn();

    render(
      <ParamsAndEventsSection
        plan={plan}
        currentAge={36}
        currentYear={2026}
        events={[]}
        onUpdatePlan={onUpdatePlan}
        onComputeSuggestedExpense={() => ({
          monthlyAverageTwd: 38500,
          monthCount: 4,
          excludedLoanTotalTwd: 60000,
        })}
        onSaveEvent={onSaveEvent}
        onDeleteEvent={vi.fn()}
      />,
    );

    // Invalid life expectancy <= retirement age
    fireEvent.change(screen.getByLabelText("規劃壽命終點年齡"), {
      target: { value: "55" },
    });
    fireEvent.click(screen.getByRole("button", { name: "套用參數並更新模擬" }));
    expect(screen.getByText(/規劃壽命終點年齡必須大於/)).toBeTruthy();
    expect(onUpdatePlan).not.toHaveBeenCalled();

    // One-click expense suggestion
    fireEvent.click(
      screen.getByRole("button", { name: "從近期日常支出帶入參考值" }),
    );
    expect(onUpdatePlan).toHaveBeenCalledWith({
      post_retire_monthly_expense: 38500,
    });
    expect(screen.getByText(/已從最近 4 個月日常支出/)).toBeTruthy();

    // Milestone event creation
    fireEvent.click(screen.getByRole("button", { name: "＋ 新增階段事件" }));
    fireEvent.change(
      screen.getByPlaceholderText("例如：子女教育金／房屋修繕"),
      {
        target: { value: "房屋翻修" },
      },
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

    // SWR validation and valid submission
    fireEvent.change(screen.getByLabelText("規劃壽命終點年齡"), {
      target: { value: "90" },
    });
    fireEvent.change(screen.getByLabelText("安全提領率 SWR（%）"), {
      target: { value: "0" },
    });
    fireEvent.click(screen.getByRole("button", { name: "套用參數並更新模擬" }));
    expect(
      screen.getByText("安全提領率 SWR 須介於 0.5% 至 20% 之間"),
    ).toBeTruthy();

    fireEvent.change(screen.getByLabelText("安全提領率 SWR（%）"), {
      target: { value: "3.5" },
    });
    fireEvent.click(screen.getByLabelText("計算目標本金時先扣除三層年金月領"));
    fireEvent.click(screen.getByRole("button", { name: "套用參數並更新模擬" }));
    expect(onUpdatePlan).toHaveBeenCalledWith(
      expect.objectContaining({
        swr_pct: 3.5,
        deduct_pensions_from_target: true,
      }),
    );
  });

  it("validates invalid numeric rate/SWR fields with alert role and preserves draft across equal-content rerenders", () => {
    const plan = {
      ...createDefaultRetirementPlan(1),
      pre_retire_monthly_contribution: 15000,
    };
    const onUpdatePlan = vi.fn();

    const onComputeSuggestedExpense = () => ({
      monthlyAverageTwd: 38500,
      monthCount: 4,
      excludedLoanTotalTwd: 60000,
    });

    const { rerender } = render(
      <ParamsAndEventsSection
        plan={plan}
        currentAge={36}
        currentYear={2026}
        events={[]}
        onUpdatePlan={onUpdatePlan}
        onComputeSuggestedExpense={onComputeSuggestedExpense}
        onSaveEvent={vi.fn()}
        onDeleteEvent={vi.fn()}
      />,
    );

    const contribInput = screen.getByLabelText(
      "退休前每月投資投入（TWD）",
    ) as HTMLInputElement;
    fireEvent.change(contribInput, { target: { value: "25000" } });

    // Background refetch returning a new plan object with identical field values must not clobber unapplied draft
    rerender(
      <ParamsAndEventsSection
        plan={{ ...plan, updated_at: plan.updated_at + 100 }}
        currentAge={36}
        currentYear={2026}
        events={[]}
        onUpdatePlan={onUpdatePlan}
        onComputeSuggestedExpense={onComputeSuggestedExpense}
        onSaveEvent={vi.fn()}
        onDeleteEvent={vi.fn()}
      />,
    );
    expect(contribInput.value).toBe("25000");

    // Empty numeric field should raise a role="alert" validation message instead of coercing "" to 0
    fireEvent.change(screen.getByLabelText("預估年通膨率（%）"), {
      target: { value: "" },
    });
    fireEvent.click(screen.getByRole("button", { name: "套用參數並更新模擬" }));
    expect(screen.getByRole("alert").textContent).toContain(
      "請確認所有金額與報酬率欄位",
    );
    expect(onUpdatePlan).not.toHaveBeenCalled();
  });
});
