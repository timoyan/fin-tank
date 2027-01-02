import { describe, expect, it } from "vitest";
import {
  authorize,
  CAPABILITY_TO_OAUTH_SCOPE,
  type Capability,
  CHAT_READ_TOOL_CAPABILITIES,
  canCallMcpTool,
  type InternalPrincipal,
  type InviteTokenPrincipal,
  MCP_TOOL_CAPABILITIES,
  type OAuthGrantPrincipal,
  oauthScopeForCapability,
  requiredCapabilityForChatReadTool,
  requiredCapabilityForMcpTool,
  requiredScopeForMcpTool,
  type SharedContainerResource,
  type UserSessionPrincipal,
  userSessionFromAuthUser,
} from "#fn/authz";
import {
  ALL_SCOPES,
  SCOPE_FINANCE_CATEGORIES_CREATE,
  SCOPE_FINANCE_LEDGER_EXPENSES_CREATE,
  SCOPE_FINANCE_LEDGERS_READ,
  SCOPE_FINANCE_PORTFOLIO_BOOKS_READ,
  SCOPE_FINANCE_READ,
  SCOPE_FINANCE_TX_CREATE,
} from "#fn/oauth/scopes";

const session: UserSessionPrincipal = {
  kind: "user_session",
  userId: "u1",
  email: "u1@example.com",
  nickname: "U1",
  sessionId: "sess_1",
  authenticatedAt: 1_000,
};

function makeGrant(
  scopes: string[],
  overrides: Partial<OAuthGrantPrincipal> = {},
): OAuthGrantPrincipal {
  return {
    kind: "oauth_grant",
    userId: "u1",
    clientId: "client_1",
    grantId: "grant_1",
    scopes,
    resource: "https://fin-tank.example/api/mcp",
    ...overrides,
  };
}

const invitePrincipal: InviteTokenPrincipal = {
  kind: "invite_token",
  tokenHash: "hash_1",
  containerKind: "ledger",
  containerId: "led_1",
};

const internalPrincipal: InternalPrincipal = {
  kind: "internal",
  source: "cron",
};

const ALL_CAPABILITIES: Capability[] = [
  "personal.read",
  "personal.tx.write",
  "personal.tx.update",
  "personal.categories.write",
  "ledger.read",
  "ledger.expense.write",
  "portfolio.read",
  "shared.write",
  "shared.invite.manage",
  "account.session",
  "account.export",
  "agent.grant.manage",
];

const NEVER_DELEGABLE: Capability[] = [
  "shared.write",
  "shared.invite.manage",
  "account.session",
  "account.export",
  "agent.grant.manage",
];

describe("authz capability catalog", () => {
  it("maps all 29 MCP tools and all 14 chat read tools", () => {
    expect(Object.keys(MCP_TOOL_CAPABILITIES)).toHaveLength(29);
    expect(Object.keys(CHAT_READ_TOOL_CAPABILITIES)).toHaveLength(14);
    expect(requiredCapabilityForMcpTool("get_personal_snapshot")).toBe(
      "personal.read",
    );
    expect(requiredScopeForMcpTool("get_personal_snapshot")).toBe(
      SCOPE_FINANCE_READ,
    );
    expect(requiredCapabilityForMcpTool("update_personal_transaction")).toBe(
      "personal.tx.update",
    );
    expect(requiredScopeForMcpTool("update_personal_transaction")).toBe(
      SCOPE_FINANCE_TX_CREATE,
    );
    expect(requiredScopeForMcpTool("create_ledger_expense")).toBe(
      SCOPE_FINANCE_LEDGER_EXPENSES_CREATE,
    );
    expect(requiredScopeForMcpTool("list_portfolio_books")).toBe(
      SCOPE_FINANCE_PORTFOLIO_BOOKS_READ,
    );
    expect(requiredScopeForMcpTool("get_portfolio_holdings")).toBe(
      SCOPE_FINANCE_READ,
    );
    expect(requiredScopeForMcpTool("unknown_tool")).toBeNull();
    expect(requiredCapabilityForChatReadTool("get_portfolio_holdings")).toBe(
      "portfolio.read",
    );
    expect(requiredCapabilityForChatReadTool("unknown_tool")).toBeNull();
  });

  it("keeps never-delegable capabilities unmapped to OAuth scopes", () => {
    for (const cap of NEVER_DELEGABLE) {
      expect(CAPABILITY_TO_OAUTH_SCOPE[cap]).toBeUndefined();
      expect(oauthScopeForCapability(cap)).toBeNull();
    }
    expect(oauthScopeForCapability("personal.read")).toBe(SCOPE_FINANCE_READ);
    expect(oauthScopeForCapability("personal.categories.write")).toBe(
      SCOPE_FINANCE_CATEGORIES_CREATE,
    );
    expect(oauthScopeForCapability("ledger.read")).toBe(
      SCOPE_FINANCE_LEDGERS_READ,
    );
  });
});

describe("authorize() principal kind matrix", () => {
  it("denies internal and invite_token principals for every capability", () => {
    for (const cap of ALL_CAPABILITIES) {
      expect(
        authorize(internalPrincipal, cap, { kind: "capability_only" }),
      ).toEqual({ allow: false, reason: "principal_not_allowed" });
      expect(
        authorize(invitePrincipal, cap, { kind: "capability_only" }),
      ).toEqual({ allow: false, reason: "principal_not_allowed" });
    }
  });

  it("allows user_session for all capabilities on capability_only and own account/personal", () => {
    for (const cap of ALL_CAPABILITIES) {
      expect(authorize(session, cap, { kind: "capability_only" })).toEqual({
        allow: true,
      });
      expect(
        authorize(session, cap, { kind: "account", ownerUserId: "u1" }),
      ).toEqual({ allow: true });
      expect(
        authorize(session, cap, { kind: "personal", ownerUserId: "u1" }),
      ).toEqual({ allow: true });
    }
  });

  it("denies cross-user ownership on account and personal resources", () => {
    expect(
      authorize(session, "account.export", {
        kind: "account",
        ownerUserId: "u2",
      }),
    ).toEqual({ allow: false, reason: "not_owner" });
    expect(
      authorize(session, "personal.read", {
        kind: "personal",
        ownerUserId: "u2",
      }),
    ).toEqual({ allow: false, reason: "not_owner" });
  });

  it("denies never-delegable capabilities for oauth_grant even with all scopes", () => {
    const grant = makeGrant([...ALL_SCOPES]);
    for (const cap of NEVER_DELEGABLE) {
      expect(authorize(grant, cap, { kind: "capability_only" })).toEqual({
        allow: false,
        reason: "principal_not_allowed",
      });
    }
  });

  it("enforces required OAuth scope and returns requiredScope on denial", () => {
    const grant = makeGrant([SCOPE_FINANCE_READ]);
    expect(
      authorize(grant, "personal.read", { kind: "capability_only" }),
    ).toEqual({ allow: true });
    expect(
      authorize(grant, "personal.tx.write", { kind: "capability_only" }),
    ).toEqual({
      allow: false,
      reason: "missing_capability",
      requiredScope: SCOPE_FINANCE_TX_CREATE,
    });
    expect(
      authorize(grant, "ledger.read", { kind: "capability_only" }),
    ).toEqual({
      allow: false,
      reason: "missing_capability",
      requiredScope: SCOPE_FINANCE_LEDGERS_READ,
    });
  });

  it("builds a valid UserSessionPrincipal via userSessionFromAuthUser", () => {
    const p = userSessionFromAuthUser({
      id: "u9",
      email: "u9@example.com",
      nickname: "Nine",
    });
    expect(p.kind).toBe("user_session");
    expect(p.userId).toBe("u9");
    expect(authorize(p, "portfolio.read", { kind: "capability_only" })).toEqual(
      { allow: true },
    );
  });
});

describe("authorize() shared container role & lifecycle matrix", () => {
  const baseLedger: SharedContainerResource = {
    kind: "shared_container",
    containerKind: "ledger",
    containerId: "led_1",
    role: "owner",
    status: "open",
    sharingPaused: 0,
  };

  it("denies non-members with not_member", () => {
    expect(
      authorize(session, "ledger.read", { ...baseLedger, role: null }),
    ).toEqual({ allow: false, reason: "not_member" });
    expect(
      authorize(makeGrant([SCOPE_FINANCE_LEDGERS_READ]), "ledger.read", {
        ...baseLedger,
        role: null,
      }),
    ).toEqual({ allow: false, reason: "not_member" });
  });

  it("enforces owner-only shared.invite.manage", () => {
    expect(
      authorize(session, "shared.invite.manage", {
        ...baseLedger,
        role: "owner",
      }),
    ).toEqual({ allow: true });
    expect(
      authorize(session, "shared.invite.manage", {
        ...baseLedger,
        role: "editor",
      }),
    ).toEqual({ allow: false, reason: "forbidden_role" });
    expect(
      authorize(session, "shared.invite.manage", {
        ...baseLedger,
        role: "viewer",
      }),
    ).toEqual({ allow: false, reason: "forbidden_role" });
  });

  it("enforces open / paused / closed / settled write rules", () => {
    for (const cap of ["ledger.expense.write", "shared.write"] as const) {
      // open
      expect(authorize(session, cap, { ...baseLedger, role: "owner" })).toEqual(
        { allow: true },
      );
      expect(
        authorize(session, cap, { ...baseLedger, role: "editor" }),
      ).toEqual({ allow: true });
      expect(
        authorize(session, cap, { ...baseLedger, role: "viewer" }),
      ).toEqual({ allow: false, reason: "forbidden_role" });

      // paused: owner allowed, editor/viewer denied with sharing_paused
      expect(
        authorize(session, cap, {
          ...baseLedger,
          role: "owner",
          sharingPaused: 1,
        }),
      ).toEqual({ allow: true });
      expect(
        authorize(session, cap, {
          ...baseLedger,
          role: "editor",
          sharingPaused: true,
        }),
      ).toEqual({ allow: false, reason: "sharing_paused" });
      expect(
        authorize(session, cap, {
          ...baseLedger,
          role: "viewer",
          sharingPaused: 1,
        }),
      ).toEqual({ allow: false, reason: "sharing_paused" });

      // closed & legacy settled: everyone denied
      for (const status of ["closed", "settled"]) {
        for (const role of ["owner", "editor", "viewer"] as const) {
          expect(
            authorize(session, cap, { ...baseLedger, role, status }),
          ).toEqual({ allow: false, reason: "container_closed" });
        }
      }
    }
  });

  it("blocks oauth_grant when allowExternalAgent is false, but never blocks user_session", () => {
    const readGrant = makeGrant([SCOPE_FINANCE_LEDGERS_READ]);
    const writeGrant = makeGrant([SCOPE_FINANCE_LEDGER_EXPENSES_CREATE]);

    // Omitted (default true) and explicit true allow oauth_grant
    expect(authorize(readGrant, "ledger.read", baseLedger)).toEqual({
      allow: true,
    });
    expect(
      authorize(readGrant, "ledger.read", {
        ...baseLedger,
        allowExternalAgent: true,
      }),
    ).toEqual({ allow: true });

    // Explicit false blocks oauth_grant on both read and write
    expect(
      authorize(readGrant, "ledger.read", {
        ...baseLedger,
        allowExternalAgent: false,
      }),
    ).toEqual({ allow: false, reason: "external_agent_disabled" });
    expect(
      authorize(writeGrant, "ledger.expense.write", {
        ...baseLedger,
        allowExternalAgent: false,
      }),
    ).toEqual({ allow: false, reason: "external_agent_disabled" });

    // Never blocks user_session
    expect(
      authorize(session, "ledger.read", {
        ...baseLedger,
        allowExternalAgent: false,
      }),
    ).toEqual({ allow: true });
    expect(
      authorize(session, "ledger.expense.write", {
        ...baseLedger,
        allowExternalAgent: false,
      }),
    ).toEqual({ allow: true });
  });

  it("intersects oauth_grant resourceConstraints (ledgerIds and fundingIds)", () => {
    const unconstrained = makeGrant([
      SCOPE_FINANCE_READ,
      SCOPE_FINANCE_LEDGERS_READ,
    ]);
    expect(authorize(unconstrained, "ledger.read", baseLedger)).toEqual({
      allow: true,
    });
    expect(
      authorize(unconstrained, "personal.read", {
        kind: "personal",
        ownerUserId: "u1",
        fundingId: "f1",
      }),
    ).toEqual({ allow: true });

    const ledgerConstrained = makeGrant([SCOPE_FINANCE_LEDGERS_READ], {
      resourceConstraints: { ledgerIds: ["led_allowed"] },
    });
    expect(
      authorize(ledgerConstrained, "ledger.read", {
        ...baseLedger,
        containerId: "led_allowed",
      }),
    ).toEqual({ allow: true });
    expect(
      authorize(ledgerConstrained, "ledger.read", {
        ...baseLedger,
        containerId: "led_other",
      }),
    ).toEqual({ allow: false, reason: "resource_constrained" });

    const emptyLedgerConstraint = makeGrant([SCOPE_FINANCE_LEDGERS_READ], {
      resourceConstraints: { ledgerIds: [] },
    });
    expect(authorize(emptyLedgerConstraint, "ledger.read", baseLedger)).toEqual(
      { allow: false, reason: "resource_constrained" },
    );

    const fundingConstrained = makeGrant([SCOPE_FINANCE_READ], {
      resourceConstraints: { fundingIds: ["f_ok"] },
    });
    expect(
      authorize(fundingConstrained, "personal.read", {
        kind: "personal",
        ownerUserId: "u1",
        fundingId: "f_ok",
      }),
    ).toEqual({ allow: true });
    expect(
      authorize(fundingConstrained, "personal.read", {
        kind: "personal",
        ownerUserId: "u1",
        fundingId: "f_blocked",
      }),
    ).toEqual({ allow: false, reason: "resource_constrained" });

    // Null resourceConstraints behaves as unconstrained
    const nullConstrained = makeGrant([SCOPE_FINANCE_LEDGERS_READ], {
      resourceConstraints: null,
    });
    expect(authorize(nullConstrained, "ledger.read", baseLedger)).toEqual({
      allow: true,
    });
  });

  it("intersects oauth_grant portfolioBookIds for portfolio_book containers", () => {
    const baseBook: SharedContainerResource = {
      kind: "shared_container",
      containerKind: "portfolio_book",
      containerId: "pb_1",
      role: "owner",
      status: "open",
      sharingPaused: 0,
      allowExternalAgent: true,
    };
    const grant = makeGrant([SCOPE_FINANCE_PORTFOLIO_BOOKS_READ], {
      resourceConstraints: { portfolioBookIds: ["pb_allowed"] },
    });
    expect(
      authorize(grant, "portfolio.read", {
        ...baseBook,
        containerId: "pb_allowed",
      }),
    ).toEqual({ allow: true });
    expect(
      authorize(grant, "portfolio.read", {
        ...baseBook,
        containerId: "pb_other",
      }),
    ).toEqual({ allow: false, reason: "resource_constrained" });
    expect(
      authorize(grant, "portfolio.read", {
        ...baseBook,
        containerId: "pb_other",
        allowExternalAgent: false,
      }),
    ).toEqual({ allow: false, reason: "resource_constrained" });
  });

  it("canCallMcpTool reflects scope grants accurately", () => {
    expect(
      canCallMcpTool(makeGrant([SCOPE_FINANCE_READ]), "get_personal_snapshot"),
    ).toBe(true);
    expect(
      canCallMcpTool(makeGrant([SCOPE_FINANCE_READ]), "list_shared_ledgers"),
    ).toBe(false);
    expect(
      canCallMcpTool(
        makeGrant([SCOPE_FINANCE_LEDGERS_READ]),
        "list_shared_ledgers",
      ),
    ).toBe(true);
    expect(canCallMcpTool(makeGrant([]), "get_personal_snapshot")).toBe(false);
    expect(canCallMcpTool(makeGrant([...ALL_SCOPES]), "unknown_tool")).toBe(
      false,
    );
  });
});
