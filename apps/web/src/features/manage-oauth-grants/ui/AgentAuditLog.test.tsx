import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/shared/i18n";
import type {
  AuthzAuditEventItem,
  OAuthGrantListItem,
} from "@/shared/oauth/oauthApi";
import { AgentAuditLog } from "./AgentAuditLog";

const fetchAuthzAuditEventsMock = vi.fn();

vi.mock("@/shared/oauth/oauthApi", async () => {
  const actual = await vi.importActual<
    typeof import("@/shared/oauth/oauthApi")
  >("@/shared/oauth/oauthApi");
  return {
    ...actual,
    fetchAuthzAuditEvents: (...args: unknown[]) =>
      fetchAuthzAuditEventsMock(...args),
  };
});

const grantsFixture: OAuthGrantListItem[] = [
  {
    id: "og_active",
    client_id: "c1",
    client_name: "Gemini Connector",
    scopes: ["finance:read"],
    created_at: 1798300000000,
  },
];

const eventsFixture: AuthzAuditEventItem[] = [
  {
    id: "aza_1",
    principal_kind: "oauth_grant",
    grant_id: "og_active",
    client_name: "Gemini Connector",
    grant_revoked: false,
    capability: "personal.tx.write",
    resource_type: "personal",
    resource_id: "fund_1",
    resource_label: "現金錢包",
    decision: "allow",
    reason: null,
    created_at: 1798300000000,
  },
  {
    id: "aza_2",
    principal_kind: "oauth_grant",
    grant_id: "og_revoked",
    client_name: "Old Agent",
    grant_revoked: true,
    capability: "unknown.cap",
    resource_type: "ledger",
    resource_id: "led_1",
    resource_label: "家庭帳本",
    decision: "deny",
    reason: "resource_constrained",
    created_at: 1798299900000,
  },
];

describe("AgentAuditLog", () => {
  beforeEach(() => {
    fetchAuthzAuditEventsMock.mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  it("renders zh-TW labels, revoked badge, and raw fallback for unknown capability", async () => {
    fetchAuthzAuditEventsMock.mockResolvedValueOnce(eventsFixture);

    render(<AgentAuditLog grants={grantsFixture} />);

    expect(await screen.findByText("新增個人交易")).toBeTruthy();
    expect(screen.getByText("允許")).toBeTruthy();
    expect(screen.getByText("拒絕")).toBeTruthy();
    expect(screen.getByText("unknown.cap")).toBeTruthy();
    expect(screen.getByText("（已撤銷）")).toBeTruthy();
    expect(screen.getByText(/超出此授權限縮的資源範圍/)).toBeTruthy();
    expect(screen.getByText(/個人水箱：現金錢包/)).toBeTruthy();
    expect(screen.getByText(/共享帳本：家庭帳本/)).toBeTruthy();
  });

  it("switches decision filter and triggers refresh", async () => {
    fetchAuthzAuditEventsMock.mockResolvedValue(eventsFixture);

    render(<AgentAuditLog grants={grantsFixture} />);
    await screen.findByText("新增個人交易");

    fireEvent.click(screen.getByTestId("agent-audit-filter-deny"));
    await waitFor(() => {
      expect(fetchAuthzAuditEventsMock).toHaveBeenLastCalledWith({
        decision: "deny",
        grantId: undefined,
        limit: 50,
      });
    });

    fireEvent.click(screen.getByTestId("agent-audit-refresh-btn"));
    await waitFor(() => {
      expect(fetchAuthzAuditEventsMock).toHaveBeenCalledTimes(3);
    });
  });

  it("filters by grant using AppSelect including revoked grants from events", async () => {
    fetchAuthzAuditEventsMock.mockResolvedValue(eventsFixture);

    render(<AgentAuditLog grants={grantsFixture} />);
    await screen.findByText("新增個人交易");

    fireEvent.click(screen.getByRole("combobox", { name: "依代理篩選" }));
    const revokedOption = await screen.findByRole("option", {
      name: "Old Agent（已撤銷）",
    });
    fireEvent.click(revokedOption);

    await waitFor(() => {
      expect(fetchAuthzAuditEventsMock).toHaveBeenLastCalledWith({
        decision: "all",
        grantId: "og_revoked",
        limit: 50,
      });
    });
  });

  it("shows empty and empty-filtered states", async () => {
    fetchAuthzAuditEventsMock.mockResolvedValueOnce([]);
    render(<AgentAuditLog grants={grantsFixture} />);

    expect(await screen.findByTestId("agent-audit-empty")).toBeTruthy();
    expect(screen.getByText("尚無授權與代理活動紀錄。")).toBeTruthy();

    fetchAuthzAuditEventsMock.mockResolvedValueOnce([]);
    fireEvent.click(screen.getByTestId("agent-audit-filter-allow"));
    await waitFor(() => {
      expect(screen.getByText("沒有符合篩選條件的紀錄。")).toBeTruthy();
    });
  });

  it("shows error state when fetch fails", async () => {
    fetchAuthzAuditEventsMock.mockRejectedValueOnce(new Error("boom"));
    render(<AgentAuditLog grants={grantsFixture} />);

    expect(await screen.findByTestId("agent-audit-error")).toBeTruthy();
    expect(screen.getByText("無法載入授權活動紀錄。")).toBeTruthy();
  });

  it("ignores stale responses when filter changes quickly", async () => {
    let resolveFirst: (v: AuthzAuditEventItem[]) => void = () => {};
    let resolveSecond: (v: AuthzAuditEventItem[]) => void = () => {};

    fetchAuthzAuditEventsMock
      .mockImplementationOnce(
        () =>
          new Promise<AuthzAuditEventItem[]>((resolve) => {
            resolveFirst = resolve;
          }),
      )
      .mockImplementationOnce(
        () =>
          new Promise<AuthzAuditEventItem[]>((resolve) => {
            resolveSecond = resolve;
          }),
      );

    render(<AgentAuditLog grants={grantsFixture} />);

    fireEvent.click(screen.getByTestId("agent-audit-filter-deny"));
    resolveSecond([eventsFixture[1]]);
    expect(await screen.findByTestId("agent-audit-event-aza_2")).toBeTruthy();

    resolveFirst([eventsFixture[0]]);
    await waitFor(() => {
      expect(screen.queryByTestId("agent-audit-event-aza_1")).toBeNull();
      expect(screen.getByTestId("agent-audit-event-aza_2")).toBeTruthy();
    });
  });

  it("renders audit log labels in English and updates live on language switch", async () => {
    await act(async () => {
      await i18n.changeLanguage("en");
    });
    fetchAuthzAuditEventsMock.mockResolvedValueOnce(eventsFixture);

    render(<AgentAuditLog grants={grantsFixture} />);

    expect(
      await screen.findByText("Create personal transaction"),
    ).toBeInTheDocument();
    expect(screen.getByText("Allowed")).toBeInTheDocument();
    expect(screen.getByText("Denied")).toBeInTheDocument();
    expect(
      screen.getByText(/Outside the resource scope granted to this agent/),
    ).toBeInTheDocument();

    await act(async () => {
      await i18n.changeLanguage("zh-TW");
    });
    expect(screen.getByText("新增個人交易")).toBeInTheDocument();
  });
});
