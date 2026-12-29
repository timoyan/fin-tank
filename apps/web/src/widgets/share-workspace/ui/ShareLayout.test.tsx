import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setLocale } from "@/shared/i18n";
import ShareLayout from "@/widgets/share-workspace";

const useAppMock = vi.fn();

vi.mock("@/shared/model/appContext", () => ({
  useApp: () => useAppMock(),
}));

vi.mock("@/features/manage-ledgers", () => ({
  LedgerBooksPanel: ({
    onSelectLedger,
    onCreateNew,
  }: {
    onSelectLedger?: (id: string) => void;
    onCreateNew?: () => void;
  }) => (
    <div>
      <h2>共享帳本</h2>
      <button type="button" onClick={() => onSelectLedger?.("ledger-1")}>
        選帳本
      </button>
      <button type="button" onClick={() => onCreateNew?.()}>
        新增
      </button>
    </div>
  ),
  LedgerBooksDrawer: ({
    initialLedgerId,
    startCreating,
    onClose,
  }: {
    initialLedgerId?: string | null;
    startCreating?: boolean;
    onClose?: () => void;
  }) => (
    <div>
      <button
        type="button"
        aria-label="返回帳本列表"
        onClick={() => onClose?.()}
      >
        ← 帳本列表
      </button>
      {startCreating ? "新增共享帳本表單" : `明細:${initialLedgerId ?? "none"}`}
    </div>
  ),
}));

vi.mock("@/features/manage-portfolio-books", () => ({
  PortfolioBooksPanel: ({
    onSelectBook,
    onCreateNew,
  }: {
    onSelectBook?: (id: string) => void;
    onCreateNew?: () => void;
  }) => (
    <div>
      <h2>共享投資簿</h2>
      <button type="button" onClick={() => onSelectBook?.("book-1")}>
        選投資簿
      </button>
      <button type="button" onClick={() => onCreateNew?.()}>
        新增
      </button>
    </div>
  ),
  PortfolioBooksDrawer: ({
    initialBookId,
    startCreating,
    onClose,
  }: {
    initialBookId?: string | null;
    startCreating?: boolean;
    onClose?: () => void;
  }) => (
    <div>
      <button
        type="button"
        aria-label="返回投資簿列表"
        onClick={() => onClose?.()}
      >
        ← 投資簿列表
      </button>
      {startCreating ? "新增投資簿表單" : `投資明細:${initialBookId ?? "none"}`}
    </div>
  ),
}));

function renderShare(searchParams = "") {
  return render(
    <NuqsTestingAdapter searchParams={searchParams}>
      <ShareLayout />
    </NuqsTestingAdapter>,
  );
}

describe("ShareLayout", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it("desktop has no page subnav; ledgers default from rail", () => {
    useAppMock.mockReturnValue({ isMobile: false, isTouch: false });
    renderShare();

    expect(
      screen.queryByRole("tablist", { name: "共享子區" }),
    ).not.toBeInTheDocument();
    expect(screen.getByText("共享帳本")).toBeInTheDocument();
  });

  it("desktop shows portfolio when ?shareTab=portfolio (rail link)", () => {
    useAppMock.mockReturnValue({ isMobile: false, isTouch: false });
    renderShare("?shareTab=portfolio");

    expect(screen.getByText("共享投資簿")).toBeInTheDocument();
  });

  it("mobile renders subnav with 帳本 and 投資 tabs", () => {
    useAppMock.mockReturnValue({ isMobile: true, isTouch: true });
    renderShare();

    expect(screen.getByRole("button", { name: "帳本" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("button", { name: "投資" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(screen.getByText("共享帳本")).toBeInTheDocument();
  });

  it("mobile opens detail on ledger select, hides subnav, and goes back", async () => {
    const user = userEvent.setup();
    useAppMock.mockReturnValue({ isMobile: true, isTouch: true });
    renderShare();

    await user.click(screen.getByRole("button", { name: "選帳本" }));
    expect(screen.getByText("明細:ledger-1")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "返回帳本列表" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("共享帳本")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "返回帳本列表" }));
    expect(screen.getByText("共享帳本")).toBeInTheDocument();
    expect(screen.queryByText(/明細:/)).not.toBeInTheDocument();
  });

  it("mobile opens create form via 新增", async () => {
    const user = userEvent.setup();
    useAppMock.mockReturnValue({ isMobile: true, isTouch: true });
    renderShare();

    await user.click(screen.getByRole("button", { name: "新增" }));
    expect(screen.getByText("新增共享帳本表單")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "返回帳本列表" }),
    ).toBeInTheDocument();
  });

  it("mobile restores detail from ?ledger=", () => {
    useAppMock.mockReturnValue({ isMobile: true, isTouch: true });
    renderShare("?ledger=ledger-1");

    expect(screen.getByText("明細:ledger-1")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "返回帳本列表" }),
    ).toBeInTheDocument();
  });

  it("mobile restores create form from ?new=1", () => {
    useAppMock.mockReturnValue({ isMobile: true, isTouch: true });
    renderShare("?new=1");

    expect(screen.getByText("新增共享帳本表單")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "返回帳本列表" }),
    ).toBeInTheDocument();
  });

  it("mobile portfolio list→detail via 投資 tab", async () => {
    const user = userEvent.setup();
    useAppMock.mockReturnValue({ isMobile: true, isTouch: true });
    renderShare("?shareTab=portfolio");

    expect(screen.getByText("共享投資簿")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "選投資簿" }));
    expect(screen.getByText("投資明細:book-1")).toBeInTheDocument();
  });

  it("mobile restores portfolio detail from ?book= without shareTab", () => {
    useAppMock.mockReturnValue({ isMobile: true, isTouch: true });
    renderShare("?book=book-1");

    expect(screen.getByText("投資明細:book-1")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "返回投資簿列表" }),
    ).toBeInTheDocument();
  });

  it("mobile renders ft-subnav with 帳本 and 投資 tabs, updates aria-pressed and switches content", async () => {
    const user = userEvent.setup();
    useAppMock.mockReturnValue({ isMobile: true, isTouch: true });
    renderShare();

    const subnav = screen.getByRole("navigation", { name: "共享子區" });
    expect(subnav).toHaveClass("ft-subnav");

    const ledgerBtn = screen.getByRole("button", { name: "帳本" });
    const portfolioBtn = screen.getByRole("button", { name: "投資" });

    expect(ledgerBtn).toHaveAttribute("aria-pressed", "true");
    expect(portfolioBtn).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByText("共享帳本")).toBeInTheDocument();

    await user.click(portfolioBtn);
    expect(portfolioBtn).toHaveAttribute("aria-pressed", "true");
    expect(ledgerBtn).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByText("共享投資簿")).toBeInTheDocument();
  });

  it("mobile hides ft-subnav when in detail view", async () => {
    const user = userEvent.setup();
    useAppMock.mockReturnValue({ isMobile: true, isTouch: true });
    renderShare();

    expect(
      screen.getByRole("navigation", { name: "共享子區" }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "選帳本" }));
    expect(
      screen.queryByRole("navigation", { name: "共享子區" }),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "返回帳本列表" }));
    expect(
      screen.getByRole("navigation", { name: "共享子區" }),
    ).toBeInTheDocument();
  });

  it("switches mobile subnav live between zh-TW and en without manual rerender", async () => {
    useAppMock.mockReturnValue({ isMobile: true, isTouch: true });
    renderShare();

    expect(
      screen.getByRole("navigation", { name: "共享子區" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "帳本" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "投資" })).toBeInTheDocument();

    await act(async () => {
      await setLocale("en");
    });

    expect(
      screen.getByRole("navigation", { name: "Shared workspace sections" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Ledgers" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Portfolio" }),
    ).toBeInTheDocument();
  });
});
