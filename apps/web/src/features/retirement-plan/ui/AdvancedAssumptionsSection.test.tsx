/** @vitest-environment jsdom */
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { createDefaultRetirementPlan } from "@/shared/model/finance/types";
import { AdvancedAssumptionsSection } from "./AdvancedAssumptionsSection";

describe("AdvancedAssumptionsSection", () => {
  it("validates life expectancy, SWR, and applies target settings", () => {
    const plan = createDefaultRetirementPlan(1);
    const onUpdatePlan = vi.fn();

    render(
      <AdvancedAssumptionsSection
        plan={plan}
        currentAge={36}
        onUpdatePlan={onUpdatePlan}
      />,
    );

    // Invalid life expectancy <= retirement age
    fireEvent.change(screen.getByLabelText("規劃壽命終點年齡"), {
      target: { value: "55" },
    });
    fireEvent.click(screen.getByRole("button", { name: "套用參數並更新模擬" }));
    expect(screen.getByText(/規劃壽命終點年齡必須大於/)).toBeTruthy();
    expect(onUpdatePlan).not.toHaveBeenCalled();

    // SWR validation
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

  it("switches target mode immediately and preserves draft across equal-content rerenders", () => {
    const plan = {
      ...createDefaultRetirementPlan(1),
      inflation_rate_pct: 2,
    };
    const onUpdatePlan = vi.fn();

    const { rerender } = render(
      <AdvancedAssumptionsSection
        plan={plan}
        currentAge={36}
        onUpdatePlan={onUpdatePlan}
      />,
    );

    const inflationInput = screen.getByLabelText(
      "預估年通膨率（%）",
    ) as HTMLInputElement;
    fireEvent.change(inflationInput, { target: { value: "3.2" } });

    rerender(
      <AdvancedAssumptionsSection
        plan={{ ...plan, updated_at: plan.updated_at + 100 }}
        currentAge={36}
        onUpdatePlan={onUpdatePlan}
      />,
    );
    expect(inflationInput.value).toBe("3.2");

    fireEvent.change(inflationInput, { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "套用參數並更新模擬" }));
    expect(screen.getByRole("alert").textContent).toContain(
      "請確認所有金額與報酬率欄位",
    );

    fireEvent.click(screen.getByRole("button", { name: "每月被動收入" }));
    expect(onUpdatePlan).toHaveBeenCalledWith({
      target_mode: "passive_income",
    });
  });

  it("preserves unsaved numeric drafts when a target-mode or SWR preset updates plan immediately", () => {
    const plan = {
      ...createDefaultRetirementPlan(1),
      inflation_rate_pct: 2,
      swr_pct: 4,
    };
    const onUpdatePlan = vi.fn();

    const { rerender } = render(
      <AdvancedAssumptionsSection
        plan={plan}
        currentAge={36}
        onUpdatePlan={onUpdatePlan}
      />,
    );

    const inflationInput = screen.getByLabelText(
      "預估年通膨率（%）",
    ) as HTMLInputElement;
    fireEvent.change(inflationInput, { target: { value: "3.5" } });

    // Click SWR preset -> parent updates plan.swr_pct
    fireEvent.click(screen.getByRole("button", { name: "3%" }));
    expect(onUpdatePlan).toHaveBeenCalledWith({ swr_pct: 3 });

    rerender(
      <AdvancedAssumptionsSection
        plan={{ ...plan, swr_pct: 3 }}
        currentAge={36}
        onUpdatePlan={onUpdatePlan}
      />,
    );
    expect(inflationInput.value).toBe("3.5");
  });
});
