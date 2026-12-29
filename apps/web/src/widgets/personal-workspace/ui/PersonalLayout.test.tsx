import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NuqsAdapter } from "nuqs/adapters/react-router/v7";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { withQueryClient } from "@/test/withQueryClient";
import PersonalLayout from "@/widgets/personal-workspace";

const useAppMock = vi.fn();

vi.mock("@/shared/api/apiClient", () => ({
  api: {
    get: () => ({
      json: () => Promise.resolve({ items: [] }),
    }),
  },
}));

vi.mock("@/shared/model/appContext", () => ({
  useApp: () => useAppMock(),
  useCatalogSessionEnabled: () => false,
}));

vi.mock("@/entities/tank", () => ({
  default: ({
    onTankClick,
    onPayBill,
    onViewHistory,
  }: {
    onTankClick?: (loc: { id: string }) => void;
    onPayBill?: (id: string) => void;
    onViewHistory?: (id: string) => void;
  }) => (
    <div data-testid="tank-summary">
      財務水箱
      <button type="button" onClick={() => onTankClick?.({ id: "loc1" })}>
        開明細
      </button>
      <button type="button" onClick={() => onPayBill?.("bank1")}>
        繳費
      </button>
      <button type="button" onClick={() => onViewHistory?.("bank1")}>
        繳費紀錄
      </button>
    </div>
  ),
}));

vi.mock("@/widgets/tank-monthly-details", () => ({
  TankMonthlyDetailsDialog: () => <div>月度明細</div>,
}));

vi.mock("@/features/pay-bank-bill", () => ({
  BankBillPayDialog: () => <div>繳費流程</div>,
  BankBillHistoryDialog: () => <div>繳費歷史</div>,
}));

function renderPersonal(initialEntry = "/personal") {
  return render(
    withQueryClient(
      <MemoryRouter initialEntries={[initialEntry]}>
        <NuqsAdapter>
          <PersonalLayout />
        </NuqsAdapter>
      </MemoryRouter>,
    ),
  );
}

describe("PersonalLayout", () => {
  afterEach(() => {
    cleanup();
    useAppMock.mockReset();
  });

  it("desktop shows tanks, loans, invest, and tx without segment nav", () => {
    useAppMock.mockReturnValue({
      isMobile: false,
      isTouch: false,
      user: { id: "u1" },
    });
    renderPersonal();

    expect(
      screen.queryByRole("navigation", { name: "個人區塊" }),
    ).not.toBeInTheDocument();
    expect(screen.getByText("財務水箱")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "新增貸款" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "新增標的" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "記帳" })).toBeInTheDocument();
    const tankColumn = screen.getByTestId("personal-tank-column");
    expect(tankColumn).toHaveStyle({ overflow: "hidden" });
    expect(tankColumn).toContainElement(screen.getByTestId("tank-summary"));
  });

  it("mobile uses 流水｜帳戶 and opens tank overlays", async () => {
    const user = userEvent.setup();
    useAppMock.mockReturnValue({
      isMobile: true,
      isTouch: true,
      user: { id: "u1" },
    });
    renderPersonal();

    expect(
      screen.getByRole("navigation", { name: "個人區塊" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "流水" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("button", { name: "記帳" })).toBeInTheDocument();
    expect(screen.queryByText("財務水箱")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "水箱" }),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "帳戶" }));
    expect(screen.getByRole("button", { name: "帳戶" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    const scrollContainer = document.querySelector(".ft-mobile-scroll");
    expect((scrollContainer as HTMLElement)?.scrollTop).toBe(0);
    expect(screen.getByText("財務水箱")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "新增貸款" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "新增標的" }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "開明細" }));
    expect(screen.getByText("月度明細")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "繳費" }));
    expect(screen.getByText("繳費流程")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "繳費紀錄" }));
    expect(screen.getByText("繳費歷史")).toBeInTheDocument();
  });

  it("maps legacy ?tab=portfolio to 帳戶", () => {
    useAppMock.mockReturnValue({
      isMobile: true,
      isTouch: true,
      user: { id: "u1" },
    });
    renderPersonal("/personal?tab=portfolio");

    expect(screen.getByRole("button", { name: "帳戶" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(
      screen.getByRole("button", { name: "新增標的" }),
    ).toBeInTheDocument();
  });
});
