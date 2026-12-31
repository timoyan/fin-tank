// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import TankSummary from "@/entities/tank";
import { i18n } from "@/shared/i18n";
import CategoryManager from "./CategoryManager";

vi.mock("@/shared/model/appContext", () => ({
  useApp: () => ({ user: null, syncStatus: "synced" }),
  useCatalogSessionEnabled: () => false,
}));

vi.mock("@/shared/lib/useNetWorthQuery", () => ({
  useNetWorthQuery: () => ({
    value: { total: 100000, tanks: 80000, portfolio: 20000, sharedBooks: 0 },
    loading: false,
    error: null,
  }),
}));

function renderWithQC(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

describe("Tanks & Categories i18n", () => {
  afterEach(async () => {
    await act(async () => {
      await i18n.changeLanguage("zh-TW");
    });
  });

  it("renders TankSummary in English and switches live to zh-TW", async () => {
    await act(async () => {
      await i18n.changeLanguage("en");
    });

    renderWithQC(<TankSummary />);

    expect(screen.getByText("Financial Tanks")).toBeInTheDocument();
    expect(screen.getByText("Total Net Worth (TWD)")).toBeInTheDocument();
    expect(screen.getByText("Assets")).toBeInTheDocument();
    expect(screen.getByText("Holdings")).toBeInTheDocument();
    expect(screen.getByText("Shared Equity")).toBeInTheDocument();

    await act(async () => {
      await i18n.changeLanguage("zh-TW");
    });

    expect(screen.getByText("財務水箱")).toBeInTheDocument();
    expect(screen.getByText("淨資產總計 (TWD)")).toBeInTheDocument();
    expect(screen.getByText("資產")).toBeInTheDocument();
    expect(screen.getByText("持倉")).toBeInTheDocument();
    expect(screen.getByText("共享持有")).toBeInTheDocument();
  });

  it("renders CategoryManager in English and switches live to zh-TW", async () => {
    await act(async () => {
      await i18n.changeLanguage("en");
    });

    renderWithQC(<CategoryManager />);

    expect(
      screen.getByText("⚙️ Categories & Tank Settings"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Add group" }),
    ).toBeInTheDocument();

    await act(async () => {
      await i18n.changeLanguage("zh-TW");
    });

    expect(screen.getByText("⚙️ 科目與水箱設定")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "新增群組" }),
    ).toBeInTheDocument();
  });
});
