import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setPersonalReadsReady } from "@/shared/lib/personalReadsGate";
import { DEFAULT_STATE } from "@/shared/model/finance/persistMerge";
import { useFinanceStore } from "@/shared/model/finance/store";
import { createQueryClientWrapper } from "@/test/withQueryClient";
import { ScheduleCreateForm } from "./ScheduleCreateForm";

const get = vi.fn();

vi.mock("@/shared/api/apiClient", () => ({
  api: {
    get: (...args: unknown[]) => get(...args),
  },
}));

function jsonChain<T>(data: T) {
  return { json: vi.fn().mockResolvedValue(data) };
}

const renderForm = (ui: ReactElement) =>
  render(ui, { wrapper: createQueryClientWrapper() });

describe("ScheduleCreateForm", () => {
  beforeEach(() => {
    get.mockReset();
    get.mockImplementation(() => jsonChain({}));
    setPersonalReadsReady(false);
    useFinanceStore.getState().importState({ ...DEFAULT_STATE });
  });

  afterEach(() => {
    cleanup();
    setPersonalReadsReady(false);
  });

  it("renders all four sections without wizard navigation", () => {
    renderForm(<ScheduleCreateForm onSave={vi.fn()} onCancel={vi.fn()} />);

    expect(screen.getByTestId("schedule-section-kind")).toBeInTheDocument();
    expect(screen.getByTestId("schedule-section-amount")).toBeInTheDocument();
    expect(
      screen.getByTestId("schedule-section-frequency"),
    ).toBeInTheDocument();
    expect(screen.getByTestId("schedule-section-preview")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "下一步" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "上一步" }),
    ).not.toBeInTheDocument();
  });

  it("shows error on save with missing amount and scrolls to amount section", async () => {
    const onSave = vi.fn();
    if (!Element.prototype.scrollIntoView) {
      Element.prototype.scrollIntoView = vi.fn();
    }
    const scrollSpy = vi
      .spyOn(Element.prototype, "scrollIntoView")
      .mockImplementation(() => {});

    renderForm(<ScheduleCreateForm onSave={onSave} onCancel={vi.fn()} />);

    const user = userEvent.setup();
    await user.type(screen.getByRole("textbox", { name: "排程名稱" }), "測試");
    await user.click(screen.getByRole("button", { name: "儲存排程" }));

    expect(screen.getByRole("alert")).toHaveTextContent("請填寫有效金額");
    expect(onSave).not.toHaveBeenCalled();
    expect(scrollSpy).toHaveBeenCalled();
  });

  it("should call onCancel when cancel button is clicked", async () => {
    const onSave = vi.fn();
    const onCancel = vi.fn();

    renderForm(<ScheduleCreateForm onSave={onSave} onCancel={onCancel} />);

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "取消" }));

    expect(onCancel).toHaveBeenCalledOnce();
  });

  it("lists invest instruments from API when the store is empty", async () => {
    setPersonalReadsReady(true);
    get.mockImplementation((path: unknown) => {
      const p = String(path);
      if (p === "instruments") {
        return jsonChain({
          instruments: [
            {
              id: "inst-api",
              symbol: "2330",
              name: "台積電",
              currency: "TWD",
              asset_class: "stock",
              last_price: 600,
              last_price_at: 1,
              updated_at: 10,
              is_deleted: 0,
            },
          ],
        });
      }
      if (p === "banks") return jsonChain({ banks: [] });
      if (p === "funding") return jsonChain({ fundingLocations: [] });
      if (p === "categories") {
        return jsonChain({ groups: [], categories: [] });
      }
      return jsonChain({});
    });

    const user = userEvent.setup();
    renderForm(<ScheduleCreateForm onSave={vi.fn()} onCancel={vi.fn()} />);

    const kindSection = screen.getByTestId("schedule-section-kind");
    await user.click(within(kindSection).getByRole("combobox"));
    await user.click(await screen.findByRole("option", { name: "投資買入" }));

    await waitFor(() => {
      expect(get.mock.calls.some((c) => String(c[0]) === "instruments")).toBe(
        true,
      );
    });

    const amountSection = screen.getByTestId("schedule-section-amount");
    await user.click(within(amountSection).getByText("-- 選擇標的 --"));
    expect(
      await screen.findByRole("option", { name: /2330.*台積電/ }),
    ).toBeInTheDocument();
  });
});
