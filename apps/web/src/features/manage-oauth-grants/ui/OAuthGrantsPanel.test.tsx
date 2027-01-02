import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import OAuthGrantsPanel from "@/features/manage-oauth-grants";
import { i18n } from "@/shared/i18n";

const listOAuthGrants = vi.fn();
const revokeOAuthGrant = vi.fn();

vi.mock("@/shared/oauth/oauthApi", () => ({
  listOAuthGrants: (...args: unknown[]) => listOAuthGrants(...args),
  revokeOAuthGrant: (...args: unknown[]) => revokeOAuthGrant(...args),
  fetchAuthzAuditEvents: vi.fn().mockResolvedValue([]),
}));

const grant = {
  id: "g1",
  client_id: "c1",
  client_name: "Bot",
  scopes: ["finance:read"],
  created_at: 1,
};

describe("OAuthGrantsPanel", () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    listOAuthGrants.mockReset();
    revokeOAuthGrant.mockReset();
    vi.stubGlobal(
      "confirm",
      vi.fn(() => true),
    );
  });

  it("shows a load error instead of an empty grant list", async () => {
    listOAuthGrants.mockRejectedValue("offline");

    render(<OAuthGrantsPanel />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "無法載入授權列表",
    );
    expect(
      screen.queryByText("目前沒有有效的代理授權。"),
    ).not.toBeInTheDocument();
  });

  it("disables revoke while the action is in flight", async () => {
    const user = userEvent.setup();
    listOAuthGrants.mockResolvedValue([grant]);
    let resolveRevoke: () => void = () => {};
    revokeOAuthGrant.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          resolveRevoke = resolve;
        }),
    );

    render(<OAuthGrantsPanel />);

    await user.click(await screen.findByRole("button", { name: "撤銷" }));

    const pending = await screen.findByRole("button", { name: "處理中…" });
    expect(pending).toBeDisabled();
    expect(revokeOAuthGrant).toHaveBeenCalledTimes(1);

    await user.click(pending);
    expect(revokeOAuthGrant).toHaveBeenCalledTimes(1);

    listOAuthGrants.mockResolvedValue([]);
    await act(async () => {
      resolveRevoke();
    });
  });

  it("treats ky-style revoke Error.message as an error, not success", async () => {
    const user = userEvent.setup();
    listOAuthGrants.mockResolvedValue([grant]);
    revokeOAuthGrant.mockRejectedValue(
      new Error("Request failed with status code 403"),
    );

    render(<OAuthGrantsPanel />);

    await user.click(await screen.findByRole("button", { name: "撤銷" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Request failed with status code 403");
    expect(alert.style.color).toBe("var(--ft-danger-text)");
  });

  it("keeps loaded grants visible when a later refresh fails", async () => {
    const user = userEvent.setup();
    listOAuthGrants.mockResolvedValueOnce([grant]);
    revokeOAuthGrant.mockResolvedValue(undefined);
    listOAuthGrants.mockRejectedValueOnce("offline");

    render(<OAuthGrantsPanel />);

    await user.click(await screen.findByRole("button", { name: "撤銷" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "無法載入授權列表",
    );
    expect(
      within(screen.getByRole("list")).getByText("Bot"),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("目前沒有有效的代理授權。"),
    ).not.toBeInTheDocument();
  });

  it("displays resource constraints labels and unrestricted fallback", async () => {
    listOAuthGrants.mockResolvedValue([
      {
        ...grant,
        id: "g_unrestricted",
        client_name: "Unrestricted Bot",
        resource_constraints: null,
        constraint_labels: null,
      },
      {
        ...grant,
        id: "g_scoped",
        client_name: "Scoped Bot",
        resource_constraints: {
          fundingIds: ["f1"],
          ledgerIds: ["l1"],
        },
        constraint_labels: {
          fundings: [{ id: "f1", name: "現金" }],
          ledgers: [{ id: "l1", name: "東京旅費" }],
        },
      },
    ]);

    render(<OAuthGrantsPanel />);

    expect(
      await screen.findByText("資源範圍：全部可用資源（不限縮）"),
    ).toBeInTheDocument();
    const scoped = screen.getByTestId("grant-constraints-g_scoped");
    expect(scoped).toHaveTextContent("水箱：現金");
    expect(scoped).toHaveTextContent("共享帳本：東京旅費");
  });

  it("displays portfolio book constraint labels", async () => {
    listOAuthGrants.mockResolvedValue([
      {
        ...grant,
        id: "g_pb",
        client_name: "Book Bot",
        resource_constraints: {
          portfolioBookIds: ["pb1"],
        },
        constraint_labels: {
          fundings: [],
          ledgers: [],
          portfolio_books: [{ id: "pb1", name: "家庭簿" }],
        },
      },
    ]);

    render(<OAuthGrantsPanel />);

    const scoped = await screen.findByTestId("grant-constraints-g_pb");
    expect(scoped).toHaveTextContent("共享投資簿：家庭簿");
  });

  it("renders grant panel in English and reacts to live locale switch", async () => {
    await act(async () => {
      await i18n.changeLanguage("en");
    });
    listOAuthGrants.mockResolvedValue([grant]);

    render(<OAuthGrantsPanel />);

    expect(
      await screen.findByRole("button", { name: "Revoke all agents" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Revoke" })).toBeInTheDocument();

    await act(async () => {
      await i18n.changeLanguage("zh-TW");
    });
    expect(
      screen.getByRole("button", { name: "撤銷全部 Agent" }),
    ).toBeInTheDocument();
  });
});
