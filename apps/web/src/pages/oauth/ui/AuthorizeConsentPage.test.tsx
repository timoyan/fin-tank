import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthUser } from "@/shared/auth/authApi";
import { AppProvider } from "@/shared/model/appContext";
import AuthorizeConsentPage from "./AuthorizeConsentPage";

const fetchOAuthClientPublic = vi.fn();
const submitOAuthConsent = vi.fn();

vi.mock("@/shared/oauth/oauthApi", () => ({
  fetchOAuthClientPublic: (...args: unknown[]) =>
    fetchOAuthClientPublic(...args),
  submitOAuthConsent: (...args: unknown[]) => submitOAuthConsent(...args),
}));

const me: AuthUser = {
  id: "u1",
  email: "a@b.com",
  nickname: "A",
};

const appValue = {
  isTouch: false,
  isMobile: false,
  isOnline: true,
  wsLive: false,
  syncStatus: "synced" as const,
  triggerSync: vi.fn(),
  user: me,
  logout: vi.fn(async () => {}),
};

function renderConsent(scope = "") {
  const scopeQuery = scope ? `&scope=${encodeURIComponent(scope)}` : "";
  return render(
    <MemoryRouter
      initialEntries={[
        `/oauth/authorize?client_id=c1&redirect_uri=https://x.test/cb&code_challenge=abc&state=s${scopeQuery}`,
      ]}
    >
      <AppProvider value={appValue}>
        <AuthorizeConsentPage />
      </AppProvider>
    </MemoryRouter>,
  );
}

describe("AuthorizeConsentPage", () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    fetchOAuthClientPublic.mockReset();
    submitOAuthConsent.mockReset();
    fetchOAuthClientPublic.mockResolvedValue({
      client_id: "c1",
      name: "Bot",
    });
  });

  it("disables consent buttons and ignores a second click while pending", async () => {
    const user = userEvent.setup();
    let resolveConsent: (value: { redirect_to: string }) => void = () => {};
    submitOAuthConsent.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveConsent = resolve;
        }),
    );

    renderConsent();

    await user.click(await screen.findByRole("button", { name: "同意" }));

    expect(
      await screen.findByRole("button", { name: "處理中…" }),
    ).toBeDisabled();
    expect(screen.getByRole("button", { name: "拒絕" })).toBeDisabled();
    expect(submitOAuthConsent).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole("button", { name: "處理中…" }));
    expect(submitOAuthConsent).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveConsent({ redirect_to: "" });
    });
  });

  it("hides shared-ledger boxes unless the client asked for those scopes", async () => {
    renderConsent();
    await screen.findByText("Bot");
    expect(
      screen.queryByRole("checkbox", {
        name: "建立個人科目與群組（finance:categories:create）",
      }),
    ).toBeNull();
    expect(
      screen.queryByRole("checkbox", { name: "讀取我參與的共享帳本" }),
    ).toBeNull();
    expect(
      screen.queryByRole("checkbox", { name: "在我有權限的共享帳本新增一筆" }),
    ).toBeNull();
  });

  it("starts the new boxes unchecked and omits them from the grant until checked", async () => {
    const user = userEvent.setup();
    submitOAuthConsent.mockResolvedValue({ redirect_to: "" });
    renderConsent(
      "finance:read finance:transactions:create finance:categories:create finance:ledgers:read finance:ledger-expenses:create",
    );

    const catBox = await screen.findByRole("checkbox", {
      name: "建立個人科目與群組（finance:categories:create）",
    });
    const readBox = await screen.findByRole("checkbox", {
      name: "讀取我參與的共享帳本",
    });
    const writeBox = screen.getByRole("checkbox", {
      name: "在我有權限的共享帳本新增一筆",
    });
    expect(catBox).not.toBeChecked();
    expect(readBox).not.toBeChecked();
    expect(writeBox).not.toBeChecked();

    await user.click(screen.getByRole("button", { name: "同意" }));
    await waitFor(() => {
      expect(submitOAuthConsent).toHaveBeenCalledWith(
        expect.objectContaining({ scope: "finance:read", approve: true }),
      );
    });

    await user.click(catBox);
    await user.click(readBox);
    await user.click(writeBox);
    await user.click(screen.getByRole("button", { name: "同意" }));
    expect(submitOAuthConsent).toHaveBeenLastCalledWith(
      expect.objectContaining({
        scope:
          "finance:read finance:categories:create finance:ledgers:read finance:ledger-expenses:create",
        approve: true,
      }),
    );
  });

  it("shows re-consent banner and pre-populates resource constraints from existing_grant", async () => {
    const user = userEvent.setup();
    fetchOAuthClientPublic.mockResolvedValue({
      client_id: "c1",
      name: "Bot",
      existing_grant: {
        id: "g1",
        scopes: ["finance:read"],
        resource_constraints: {
          fundingIds: ["f1"],
        },
      },
      available_resources: {
        funding_locations: [
          { id: "f1", name: "現金", kind: "cash" },
          { id: "f2", name: "銀行", kind: "cash" },
        ],
        shared_ledgers: [{ id: "l1", name: "東京旅費", role: "owner" }],
      },
    });
    submitOAuthConsent.mockResolvedValue({ redirect_to: "" });

    renderConsent("finance:read finance:transactions:create");

    expect(await screen.findByTestId("reconsent-banner")).toBeInTheDocument();
    expect(screen.getByText("已授權")).toBeInTheDocument();
    expect(screen.getByText("新請求")).toBeInTheDocument();

    const restrictToggle = screen.getByTestId("restrict-fundings-toggle");
    expect(restrictToggle).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "現金" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "銀行" })).not.toBeChecked();

    await user.click(screen.getByRole("button", { name: "同意" }));
    await waitFor(() => {
      expect(submitOAuthConsent).toHaveBeenCalledWith(
        expect.objectContaining({
          approve: true,
          resource_constraints: { fundingIds: ["f1"] },
        }),
      );
    });
  });

  it("uses scroll viewport shell and toggles split layout class based on available_resources", async () => {
    const { container, unmount } = renderConsent();
    await screen.findByText("Bot");
    expect(container.querySelector(".oauth-consent-viewport")).not.toBeNull();
    expect(container.querySelector(".oauth-consent-sheet--split")).toBeNull();
    unmount();

    fetchOAuthClientPublic.mockResolvedValue({
      client_id: "c1",
      name: "Bot",
      available_resources: {
        funding_locations: [{ id: "f1", name: "現金", kind: "cash" }],
        shared_ledgers: [],
      },
    });
    const splitRender = renderConsent();
    await screen.findByTestId("consent-resource-selector");
    expect(
      splitRender.container.querySelector(".oauth-consent-viewport"),
    ).not.toBeNull();
    expect(
      splitRender.container.querySelector(".oauth-consent-sheet--split"),
    ).not.toBeNull();
  });

  it("shows bank_name and currency chips to disambiguate duplicate tank names", async () => {
    const user = userEvent.setup();
    fetchOAuthClientPublic.mockResolvedValue({
      client_id: "c1",
      name: "Bot",
      available_resources: {
        funding_locations: [
          {
            id: "f1",
            name: "台幣活存",
            kind: "cash",
            currency: "TWD",
            bank_name: "國泰世華",
          },
          {
            id: "f2",
            name: "台幣活存",
            kind: "cash",
            currency: "TWD",
            bank_name: "台新銀行",
          },
        ],
        shared_ledgers: [],
      },
    });

    renderConsent();
    await user.click(await screen.findByTestId("restrict-fundings-toggle"));

    expect(screen.getByText("國泰世華")).toBeInTheDocument();
    expect(screen.getByText("台新銀行")).toBeInTheDocument();
    expect(screen.getAllByText("TWD")).toHaveLength(2);
    expect(
      screen.getByText("未選取任何水箱（此代理將無法存取任何水箱）"),
    ).toBeInTheDocument();
  });

  it("filters >6 tanks without dropping hidden selections and supports 全選 / 清除", async () => {
    const user = userEvent.setup();
    fetchOAuthClientPublic.mockResolvedValue({
      client_id: "c1",
      name: "Bot",
      available_resources: {
        funding_locations: [
          {
            id: "f1",
            name: "台幣活存",
            kind: "cash",
            currency: "TWD",
            bank_name: "國泰世華",
          },
          {
            id: "f2",
            name: "台幣活存",
            kind: "cash",
            currency: "TWD",
            bank_name: "台新銀行",
          },
          {
            id: "f3",
            name: "美金活存",
            kind: "cash",
            currency: "USD",
            bank_name: "永豐銀行",
          },
          { id: "f4", name: "錢包", kind: "cash", currency: "TWD" },
          { id: "f5", name: "悠遊卡", kind: "cash", currency: "TWD" },
          { id: "f6", name: "一卡通", kind: "cash", currency: "TWD" },
          { id: "f7", name: "零用金", kind: "cash", currency: "TWD" },
        ],
        shared_ledgers: [],
      },
    });
    submitOAuthConsent.mockResolvedValue({ redirect_to: "" });

    renderConsent();
    await user.click(await screen.findByTestId("restrict-fundings-toggle"));

    const filterInput = screen.getByPlaceholderText("篩選水箱或銀行…");
    await user.type(filterInput, "國泰");
    expect(screen.getByText("國泰世華")).toBeInTheDocument();
    expect(screen.queryByText("台新銀行")).toBeNull();

    // Select visible (f1)
    await user.click(screen.getByRole("button", { name: "全選" }));
    expect(screen.getByText("已選 1 / 7 個")).toBeInTheDocument();

    // Filter to another bank and select visible (f2) — f1 must remain selected
    await user.clear(filterInput);
    await user.type(filterInput, "台新");
    await user.click(screen.getByRole("button", { name: "全選" }));
    expect(screen.getByText("已選 2 / 7 個")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "同意" }));
    await waitFor(() => {
      expect(submitOAuthConsent).toHaveBeenCalledWith(
        expect.objectContaining({
          approve: true,
          resource_constraints: { fundingIds: ["f1", "f2"] },
        }),
      );
    });

    // Clear resets selection to [] while keeping restriction enabled
    await user.click(screen.getByRole("button", { name: "清除" }));
    expect(screen.getByText("已選 0 / 7 個")).toBeInTheDocument();
    expect(
      screen.getByText("未選取任何水箱（此代理將無法存取任何水箱）"),
    ).toBeInTheDocument();
  });

  it("renders styled missing-parameter and unauthenticated states inside scroll viewport", () => {
    const missingRender = render(
      <MemoryRouter initialEntries={["/oauth/authorize?client_id=c1"]}>
        <AppProvider value={appValue}>
          <AuthorizeConsentPage />
        </AppProvider>
      </MemoryRouter>,
    );
    expect(
      missingRender.container.querySelector(".oauth-consent-viewport"),
    ).not.toBeNull();
    expect(screen.getByText("無法授權")).toBeInTheDocument();
    missingRender.unmount();

    const unauthRender = render(
      <MemoryRouter
        initialEntries={[
          "/oauth/authorize?client_id=c1&redirect_uri=https://x.test/cb&code_challenge=abc",
        ]}
      >
        <AppProvider value={{ ...appValue, user: null as unknown as AuthUser }}>
          <AuthorizeConsentPage />
        </AppProvider>
      </MemoryRouter>,
    );
    expect(
      unauthRender.container.querySelector(".oauth-consent-viewport"),
    ).not.toBeNull();
    expect(screen.getByText("請先登入以授權代理…")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "前往登入" })).toBeInTheDocument();
  });

  it("shows portfolio-books scope and submits portfolioBookIds constraints", async () => {
    const user = userEvent.setup();
    fetchOAuthClientPublic.mockResolvedValue({
      client_id: "c1",
      name: "Bot",
      available_resources: {
        funding_locations: [],
        shared_ledgers: [],
        shared_portfolio_books: [
          { id: "pb1", name: "家庭簿", role: "owner", allow_mcp_access: 1 },
        ],
      },
    });
    submitOAuthConsent.mockResolvedValue({ redirect_to: "" });

    renderConsent("finance:read finance:portfolio-books:read");

    const scopeBox = await screen.findByRole("checkbox", {
      name: "讀取我參與的共享投資簿",
    });
    expect(scopeBox).not.toBeChecked();
    await user.click(scopeBox);

    await user.click(screen.getByTestId("restrict-portfolio-books-toggle"));
    await user.click(screen.getByRole("checkbox", { name: "家庭簿" }));
    await user.click(screen.getByRole("button", { name: "同意" }));

    await waitFor(() => {
      expect(submitOAuthConsent).toHaveBeenCalledWith(
        expect.objectContaining({
          approve: true,
          scope: expect.stringContaining("finance:portfolio-books:read"),
          resource_constraints: { portfolioBookIds: ["pb1"] },
        }),
      );
    });
  });

  it("renders consent page in English and reacts to live switch to zh-TW", async () => {
    const { act } = await import("@testing-library/react");
    const { i18n } = await import("@/shared/i18n");
    await act(async () => {
      await i18n.changeLanguage("en");
    });
    fetchOAuthClientPublic.mockResolvedValue({
      client_id: "c1",
      name: "Bot",
    });

    renderConsent();

    expect(
      await screen.findByRole("heading", { name: "Authorize agent access" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Approve" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Deny" })).toBeInTheDocument();

    await act(async () => {
      await i18n.changeLanguage("zh-TW");
    });
    expect(
      screen.getByRole("heading", { name: "授權代理存取" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "同意" })).toBeInTheDocument();
  });
});
