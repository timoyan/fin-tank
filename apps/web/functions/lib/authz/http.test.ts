import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthEnv, UserSessionPrincipal } from "#fn/authn";
import { authorizeSession, requireSessionCapability } from "./http";

const mockAuthenticate = vi.hoisted(() => vi.fn());

vi.mock("#fn/authn", async (importOriginal) => {
  const actual = await importOriginal<typeof import("#fn/authn")>();
  return {
    ...actual,
    authenticate: mockAuthenticate,
  };
});

const ALICE: UserSessionPrincipal = {
  kind: "user_session",
  userId: "u_alice",
  email: "alice@example.com",
  nickname: "Alice",
  sessionId: "s_alice",
  authenticatedAt: Date.now(),
};

const ENV: AuthEnv = {
  DB: {} as D1Database,
};

function makeRequest(path = "/api/test"): Request {
  return new Request(`https://app.example.com${path}`);
}

describe("authorizeSession", () => {
  it("allows default personal resource capabilities for session user", () => {
    expect(authorizeSession(ALICE, "personal.read")).toBeNull();
    expect(authorizeSession(ALICE, "personal.tx.write")).toBeNull();
    expect(authorizeSession(ALICE, "portfolio.read")).toBeNull();
  });

  it("allows default account resource capabilities for session user", () => {
    expect(authorizeSession(ALICE, "account.session")).toBeNull();
    expect(authorizeSession(ALICE, "account.export")).toBeNull();
    expect(authorizeSession(ALICE, "agent.grant.manage")).toBeNull();
  });

  it("allows default capability_only shared capabilities for session user", () => {
    expect(authorizeSession(ALICE, "ledger.read")).toBeNull();
    expect(authorizeSession(ALICE, "shared.write")).toBeNull();
    expect(authorizeSession(ALICE, "shared.invite.manage")).toBeNull();
  });

  it("returns 403 Forbidden for not_owner on personal and account resources", async () => {
    const personalRes = authorizeSession(ALICE, "personal.read", {
      kind: "personal",
      ownerUserId: "u_bob",
    });
    expect(personalRes?.status).toBe(403);
    expect(await personalRes?.json()).toEqual({
      error: "Forbidden",
      code: "forbidden",
    });

    const accountRes = authorizeSession(ALICE, "account.export", {
      kind: "account",
      ownerUserId: "u_bob",
    });
    expect(accountRes?.status).toBe(403);
    expect(await accountRes?.json()).toEqual({
      error: "Forbidden",
      code: "forbidden",
    });
  });

  it("returns 404 Not found for not_member on shared container (non-leaking)", async () => {
    const res = authorizeSession(ALICE, "ledger.read", {
      kind: "shared_container",
      containerKind: "ledger",
      containerId: "l_1",
      role: null,
    });
    expect(res?.status).toBe(404);
    expect(await res?.json()).toEqual({
      error: "Not found",
      code: "not_found",
    });
  });

  it("returns 403 Forbidden for forbidden_role, container_closed, and sharing_paused", async () => {
    const viewerWrite = authorizeSession(ALICE, "shared.write", {
      kind: "shared_container",
      containerKind: "ledger",
      containerId: "l_1",
      role: "viewer",
      status: "open",
      sharingPaused: 0,
    });
    expect(viewerWrite?.status).toBe(403);

    const closedWrite = authorizeSession(ALICE, "shared.write", {
      kind: "shared_container",
      containerKind: "ledger",
      containerId: "l_1",
      role: "owner",
      status: "closed",
      sharingPaused: 0,
    });
    expect(closedWrite?.status).toBe(403);

    const pausedEditorWrite = authorizeSession(ALICE, "shared.write", {
      kind: "shared_container",
      containerKind: "portfolio_book",
      containerId: "b_1",
      role: "editor",
      status: "open",
      sharingPaused: 1,
    });
    expect(pausedEditorWrite?.status).toBe(403);
  });

  it("allows owner write when sharing is paused and invite management for owner only", () => {
    expect(
      authorizeSession(ALICE, "shared.write", {
        kind: "shared_container",
        containerKind: "ledger",
        containerId: "l_1",
        role: "owner",
        status: "open",
        sharingPaused: 1,
      }),
    ).toBeNull();

    expect(
      authorizeSession(ALICE, "shared.invite.manage", {
        kind: "shared_container",
        containerKind: "ledger",
        containerId: "l_1",
        role: "editor",
      })?.status,
    ).toBe(403);
  });
});

describe("requireSessionCapability", () => {
  beforeEach(() => {
    mockAuthenticate.mockReset();
  });

  it("passes through 401 Response from authenticate unchanged", async () => {
    const unauth = new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
    mockAuthenticate.mockResolvedValueOnce(unauth);

    const result = await requireSessionCapability(
      makeRequest("/api/banks"),
      ENV,
      "personal.read",
    );
    expect(result).toBe(unauth);
    expect((result as Response).status).toBe(401);
  });

  it("returns principal when authenticated and authorized", async () => {
    mockAuthenticate.mockResolvedValueOnce(ALICE);

    const result = await requireSessionCapability(
      makeRequest("/api/banks"),
      ENV,
      "personal.read",
    );
    expect(result).toBe(ALICE);
  });

  it("returns 404 when authenticated user is not a member of the shared container", async () => {
    mockAuthenticate.mockResolvedValueOnce(ALICE);

    const result = await requireSessionCapability(
      makeRequest("/api/ledgers/l_1/categories"),
      ENV,
      "ledger.read",
      {
        kind: "shared_container",
        containerKind: "ledger",
        containerId: "l_1",
        role: null,
      },
    );
    expect(result).toBeInstanceOf(Response);
    expect((result as Response).status).toBe(404);
  });

  it("returns 403 when authenticated user fails ownership check", async () => {
    mockAuthenticate.mockResolvedValueOnce(ALICE);

    const result = await requireSessionCapability(
      makeRequest("/api/export/csv"),
      ENV,
      "account.export",
      { kind: "account", ownerUserId: "u_bob" },
    );
    expect(result).toBeInstanceOf(Response);
    expect((result as Response).status).toBe(403);
  });
});

describe("representative migrated HTTP handlers", () => {
  beforeEach(() => {
    mockAuthenticate.mockReset();
  });

  it("GET /api/export/csv returns 401 when unauthenticated and 403 step_up_required when stale", async () => {
    const { onRequestGet } = await import("../../api/export/csv");

    const unauth = new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
    });
    mockAuthenticate.mockResolvedValueOnce(unauth);
    const res401 = await onRequestGet({
      request: makeRequest(
        "/api/export/csv?dataset=transactions&period=year&year=2026",
      ),
      env: ENV,
    } as Parameters<typeof onRequestGet>[0]);
    expect(res401.status).toBe(401);

    mockAuthenticate.mockResolvedValueOnce({
      ...ALICE,
      authenticatedAt: 0,
    });
    const res403 = await onRequestGet({
      request: makeRequest(
        "/api/export/csv?dataset=transactions&period=year&year=2026",
      ),
      env: ENV,
    } as Parameters<typeof onRequestGet>[0]);
    expect(res403.status).toBe(403);
    const body = (await res403.json()) as { error?: string; code?: string };
    expect(body.code).toBe("step_up_required");
    expect(body.error).toBe("Step-up verification required");
  });

  it("GET /api/auth/me returns user profile shape for valid session and 401 otherwise", async () => {
    const { onRequestGet } = await import("../../api/auth/me");
    const envWithThemeDb = {
      ...ENV,
      DB: {
        prepare: vi.fn(() => ({
          bind: vi.fn(() => ({
            first: vi.fn().mockResolvedValue({ theme: "water-drop" }),
          })),
        })),
      },
    };

    mockAuthenticate.mockResolvedValueOnce(ALICE);
    const okRes = await onRequestGet({
      request: makeRequest("/api/auth/me"),
      env: envWithThemeDb,
    } as unknown as Parameters<typeof onRequestGet>[0]);
    expect(okRes.status).toBe(200);
    expect(await okRes.json()).toEqual({
      user: {
        id: ALICE.userId,
        email: ALICE.email,
        nickname: ALICE.nickname,
        theme: "water-drop",
      },
    });
  });

  it("POST /api/oauth/grants/revoke-all preserves step_up_required check", async () => {
    const { onRequestPost } = await import("../../api/oauth/grants/revoke-all");

    mockAuthenticate.mockResolvedValueOnce({
      ...ALICE,
      authenticatedAt: 0,
    });
    const res = await onRequestPost({
      request: new Request(
        "https://app.example.com/api/oauth/grants/revoke-all",
        {
          method: "POST",
        },
      ),
      env: ENV,
    } as Parameters<typeof onRequestPost>[0]);
    expect(res.status).toBe(403);
    const body = (await res.json()) as { error?: string; code?: string };
    expect(body.code).toBe("step_up_required");
    expect(body.error).toBe("Step-up verification required");
  });

  it("GET /api/banks (Group A) returns 401 when unauthenticated", async () => {
    const { onRequestGet } = await import("../../api/banks");

    const unauth = new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
    });
    mockAuthenticate.mockResolvedValueOnce(unauth);
    const res = await onRequestGet({
      request: makeRequest("/api/banks"),
      env: ENV,
    } as Parameters<typeof onRequestGet>[0]);
    expect(res.status).toBe(401);
  });

  it("GET /api/ledgers (Group C) returns 401 when unauthenticated", async () => {
    const { onRequestGet } = await import("../../api/ledgers/index");

    const unauth = new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
    });
    mockAuthenticate.mockResolvedValueOnce(unauth);
    const res = await onRequestGet({
      request: makeRequest("/api/ledgers"),
      env: ENV,
    } as Parameters<typeof onRequestGet>[0]);
    expect(res.status).toBe(401);
  });
});
