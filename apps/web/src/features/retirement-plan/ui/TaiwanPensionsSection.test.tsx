/** @vitest-environment jsdom */
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { createDefaultRetirementPlan } from "@/shared/model/finance/types";
import {
  computeLaborInsurancePension,
  computeLaborPensionProjection,
  computeNationalPension,
} from "../lib/pensions";
import { TaiwanPensionsSection } from "./TaiwanPensionsSection";

describe("TaiwanPensionsSection", () => {
  it("shows Formula B lock warning and combined 15-year hint when Labor Insurance + National Pension are both enabled", () => {
    const plan = {
      ...createDefaultRetirementPlan(1),
      labor_insurance: {
        ...createDefaultRetirementPlan(1).labor_insurance,
        enabled: true,
        accumulatedYears: 8,
        futureContributeYears: 2, // 10 < 15
      },
      national_pension: {
        ...createDefaultRetirementPlan(1).national_pension,
        enabled: true,
        accumulatedYears: 6, // combined 16 >= 15
        futureContributeYears: 0,
      },
    };
    const onUpdatePlan = vi.fn();

    render(
      <TaiwanPensionsSection
        plan={plan}
        laborInsuranceResult={computeLaborInsurancePension(
          plan.labor_insurance,
        )}
        laborPensionResult={computeLaborPensionProjection(
          plan.labor_pension,
          36,
        )}
        nationalPensionResult={computeNationalPension(
          plan.national_pension,
          plan.labor_insurance,
        )}
        onUpdatePlan={onUpdatePlan}
      />,
    );

    expect(screen.getByText(/國保僅能採 B 式/)).toBeTruthy();
    expect(screen.getByText(/勞保＋國保」合計達 16 年/)).toBeTruthy();

    fireEvent.click(screen.getByRole("checkbox", { name: "勞退新制個人專戶" }));
    expect(onUpdatePlan).toHaveBeenCalledWith({
      labor_pension: expect.objectContaining({ enabled: true }),
    });
  });

  it("allows multi-digit numeric input before blur and clears nullable override", () => {
    const plan = {
      ...createDefaultRetirementPlan(1),
      labor_insurance: {
        ...createDefaultRetirementPlan(1).labor_insurance,
        enabled: true,
        claimAge: 65,
        manualMonthlyOverride: 12000,
      },
    };
    const onUpdatePlan = vi.fn();

    const { rerender } = render(
      <TaiwanPensionsSection
        plan={plan}
        laborInsuranceResult={computeLaborInsurancePension(
          plan.labor_insurance,
        )}
        laborPensionResult={computeLaborPensionProjection(
          plan.labor_pension,
          40,
        )}
        nationalPensionResult={computeNationalPension(
          plan.national_pension,
          plan.labor_insurance,
        )}
        onUpdatePlan={onUpdatePlan}
      />,
    );

    const claimAgeInput = screen.getByLabelText(
      "預定起領年齡（60–70）",
    ) as HTMLInputElement;
    fireEvent.focus(claimAgeInput);
    fireEvent.change(claimAgeInput, { target: { value: "6" } });
    // Partial single digit should remain editable without snapping to min=60 mid-typing
    expect(claimAgeInput.value).toBe("6");
    expect(onUpdatePlan).not.toHaveBeenCalled();

    fireEvent.change(claimAgeInput, { target: { value: "62" } });
    expect(onUpdatePlan).toHaveBeenCalledWith({
      labor_insurance: expect.objectContaining({ claimAge: 62 }),
    });
    const updatedPlan = {
      ...plan,
      labor_insurance: { ...plan.labor_insurance, claimAge: 62 },
    };
    rerender(
      <TaiwanPensionsSection
        plan={updatedPlan}
        laborInsuranceResult={computeLaborInsurancePension(
          updatedPlan.labor_insurance,
        )}
        laborPensionResult={computeLaborPensionProjection(
          updatedPlan.labor_pension,
          40,
        )}
        nationalPensionResult={computeNationalPension(
          updatedPlan.national_pension,
          updatedPlan.labor_insurance,
        )}
        onUpdatePlan={onUpdatePlan}
      />,
    );
    fireEvent.blur(claimAgeInput);
    expect(claimAgeInput.value).toBe("62");

    // Out-of-range value clamps cleanly on blur
    fireEvent.focus(claimAgeInput);
    fireEvent.change(claimAgeInput, { target: { value: "55" } });
    fireEvent.blur(claimAgeInput);
    expect(onUpdatePlan).toHaveBeenCalledWith({
      labor_insurance: expect.objectContaining({ claimAge: 60 }),
    });

    const overrideInput = screen.getByLabelText(
      "手動覆寫月領金額（空白用公式）",
    ) as HTMLInputElement;
    fireEvent.focus(overrideInput);
    fireEvent.change(overrideInput, { target: { value: "" } });
    expect(onUpdatePlan).toHaveBeenCalledWith({
      labor_insurance: expect.objectContaining({ manualMonthlyOverride: null }),
    });
  });
});
