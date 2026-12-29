/** @vitest-environment node */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { pkceChallengeS256 } from "#fn/oauth/pkce";
import {
  callOnRequest,
  cookieFromSetCookie,
  disposeWorkersTestPlatform,
  jsonRequest,
  readJson,
  resetWorkersTestDb,
  startWorkersTestPlatform,
  type WorkersTestEnv,
} from "../test/harness";
import { onRequestPost as register } from "./auth/register";
import { onRequest as mcpOnRequest } from "./mcp";
import { onRequestGet as oauthClient } from "./oauth/client";
import { onRequestPost as oauthConsent } from "./oauth/consent";
import { onRequestPost as oauthRegister } from "./oauth/register";
import { onRequestPost as oauthRevoke } from "./oauth/revoke";
import { onRequestPost as oauthToken } from "./oauth/token";

function formRequest(
  url: string,
  body: Record<string, string>,
  cookie?: string,
): Request {
  const headers = new Headers({
    "Content-Type": "application/x-www-form-urlencoded",
  });
  if (cookie) headers.set("Cookie", cookie);
  return new Request(url, {
    method: "POST",
    headers,
    body: new URLSearchParams(body).toString(),
  });
}

function mcpJsonRequest(
  body: unknown,
  accessToken?: string,
  cookie?: string,
): Request {
  const headers = new Headers({
    "Content-Type": "application/json",
    Accept: "application/json, text/event-stream",
  });
  if (accessToken) headers.set("Authorization", `Bearer ${accessToken}`);
  if (cookie) headers.set("Cookie", cookie);
  return new Request("http://localhost/api/mcp", {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
}

describe("Workers API OAuth + MCP gate", () => {
  let env: WorkersTestEnv;

  beforeAll(async () => {
    env = await startWorkersTestPlatform();
  }, 60_000);

  afterAll(async () => {
    await disposeWorkersTestPlatform();
  });

  beforeEach(async () => {
    await resetWorkersTestDb(env);
  });

  it("DCR → consent → token (PKCE) → MCP auth → refresh → revoke → session≠bearer", async () => {
    const email = "oauth-mcp@example.com";
    const password = "password123";
    const nickname = "OauthMcp";

    const regRes = await callOnRequest(
      register,
      jsonRequest("http://localhost/api/auth/register", "POST", {
        email,
        password,
        nickname,
      }),
      env,
    );
    expect(regRes.status).toBe(200);
    const sessionCookie = cookieFromSetCookie(regRes.headers.get("Set-Cookie"));
    expect(sessionCookie).toMatch(/^fin_tank_session=/);

    const redirectUri = "http://127.0.0.1:9999/callback";
    const dcr = await callOnRequest(
      oauthRegister,
      jsonRequest("http://localhost/api/oauth/register", "POST", {
        client_name: "Test MCP Client",
        redirect_uris: [redirectUri],
        token_endpoint_auth_method: "none",
      }),
      env,
    );
    expect(dcr.status).toBe(200);
    const dcrBody = await readJson<{ client_id: string }>(dcr);
    expect(dcrBody.client_id).toBeTruthy();

    const codeVerifier = "a".repeat(64);
    const codeChallenge = await pkceChallengeS256(codeVerifier);
    const resource = "http://localhost/api/mcp";
    const scope = "finance:read finance:transactions:create";

    const consentRes = await callOnRequest(
      oauthConsent,
      jsonRequest(
        "http://localhost/api/oauth/consent",
        "POST",
        {
          client_id: dcrBody.client_id,
          redirect_uri: redirectUri,
          scope,
          state: "xyz",
          code_challenge: codeChallenge,
          code_challenge_method: "S256",
          resource,
          approve: true,
        },
        sessionCookie,
      ),
      env,
    );
    expect(consentRes.status).toBe(200);
    const consentBody = await readJson<{ redirect_to: string }>(consentRes);
    const redirect = new URL(consentBody.redirect_to);
    const code = redirect.searchParams.get("code");
    expect(code).toBeTruthy();
    if (!code) throw new Error("missing auth code");

    const tokenRes = await callOnRequest(
      oauthToken,
      formRequest("http://localhost/api/oauth/token", {
        grant_type: "authorization_code",
        code,
        redirect_uri: redirectUri,
        client_id: dcrBody.client_id,
        code_verifier: codeVerifier,
        resource,
      }),
      env,
    );
    expect(tokenRes.status).toBe(200);
    const tokens = await readJson<{
      access_token: string;
      refresh_token: string;
      token_type: string;
    }>(tokenRes);
    expect(tokens.token_type).toBe("Bearer");
    expect(tokens.access_token).toBeTruthy();
    expect(tokens.refresh_token).toBeTruthy();

    const mcpNoAuth = await callOnRequest(
      mcpOnRequest,
      mcpJsonRequest({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: {
          protocolVersion: "2024-11-05",
          capabilities: {},
          clientInfo: { name: "test", version: "0.0.1" },
        },
      }),
      env,
    );
    expect(mcpNoAuth.status).toBe(401);
    expect(mcpNoAuth.headers.get("WWW-Authenticate") || "").toMatch(/Bearer/);

    const mcpOk = await callOnRequest(
      mcpOnRequest,
      mcpJsonRequest(
        {
          jsonrpc: "2.0",
          id: 1,
          method: "initialize",
          params: {
            protocolVersion: "2024-11-05",
            capabilities: {},
            clientInfo: { name: "test", version: "0.0.1" },
          },
        },
        tokens.access_token,
      ),
      env,
    );
    expect(mcpOk.status).toBe(200);

    const refreshRes = await callOnRequest(
      oauthToken,
      formRequest("http://localhost/api/oauth/token", {
        grant_type: "refresh_token",
        refresh_token: tokens.refresh_token,
        client_id: dcrBody.client_id,
        resource,
      }),
      env,
    );
    expect(refreshRes.status).toBe(200);
    const refreshed = await readJson<{
      access_token: string;
      refresh_token: string;
    }>(refreshRes);
    expect(refreshed.access_token).toBeTruthy();

    const revokeRes = await callOnRequest(
      oauthRevoke,
      formRequest("http://localhost/api/oauth/revoke", {
        token: refreshed.access_token,
        client_id: dcrBody.client_id,
      }),
      env,
    );
    expect(revokeRes.status).toBe(200);

    const mcpSessionOnly = await callOnRequest(
      mcpOnRequest,
      mcpJsonRequest(
        {
          jsonrpc: "2.0",
          id: 2,
          method: "initialize",
          params: {
            protocolVersion: "2024-11-05",
            capabilities: {},
            clientInfo: { name: "test", version: "0.0.1" },
          },
        },
        undefined,
        sessionCookie,
      ),
      env,
    );
    expect(mcpSessionOnly.status).toBe(401);
  });

  it("tools/call without required scope → HTTP 403 insufficient_scope", async () => {
    const email = "oauth-scope@example.com";
    const password = "password123";

    const regRes = await callOnRequest(
      register,
      jsonRequest("http://localhost/api/auth/register", "POST", {
        email,
        password,
        nickname: "ScopeOnly",
      }),
      env,
    );
    expect(regRes.status).toBe(200);
    const sessionCookie = cookieFromSetCookie(regRes.headers.get("Set-Cookie"));

    const redirectUri = "http://127.0.0.1:9999/callback";
    const dcr = await callOnRequest(
      oauthRegister,
      jsonRequest("http://localhost/api/oauth/register", "POST", {
        client_name: "Read Only Client",
        redirect_uris: [redirectUri],
      }),
      env,
    );
    const { client_id } = await readJson<{ client_id: string }>(dcr);

    const codeVerifier = "b".repeat(64);
    const codeChallenge = await pkceChallengeS256(codeVerifier);
    const resource = "http://localhost/api/mcp";

    const consentRes = await callOnRequest(
      oauthConsent,
      jsonRequest(
        "http://localhost/api/oauth/consent",
        "POST",
        {
          client_id,
          redirect_uri: redirectUri,
          scope: "finance:read",
          state: "s",
          code_challenge: codeChallenge,
          code_challenge_method: "S256",
          resource,
          approve: true,
        },
        sessionCookie,
      ),
      env,
    );
    const code = new URL(
      (await readJson<{ redirect_to: string }>(consentRes)).redirect_to,
    ).searchParams.get("code");
    expect(code).toBeTruthy();
    if (!code) throw new Error("missing auth code");

    const tokenRes = await callOnRequest(
      oauthToken,
      formRequest("http://localhost/api/oauth/token", {
        grant_type: "authorization_code",
        code,
        redirect_uri: redirectUri,
        client_id,
        code_verifier: codeVerifier,
        resource,
      }),
      env,
    );
    const { access_token } = await readJson<{ access_token: string }>(tokenRes);

    const createCall = await callOnRequest(
      mcpOnRequest,
      mcpJsonRequest(
        {
          jsonrpc: "2.0",
          id: 3,
          method: "tools/call",
          params: {
            name: "create_personal_transaction",
            arguments: {
              date: "2026-08-01",
              amount: 10,
              source_funding_id: "x",
              category_id: "y",
            },
          },
        },
        access_token,
      ),
      env,
    );
    expect(createCall.status).toBe(403);
    expect(createCall.headers.get("WWW-Authenticate")).toBe(
      'Bearer realm="fin-tank", error="insufficient_scope", scope="finance:read finance:transactions:create", resource_metadata="http://localhost/.well-known/oauth-protected-resource"',
    );
    expect(await readJson<{ error: string }>(createCall)).toEqual({
      error: "insufficient_scope",
    });
  });

  it("deny uses only a registered redirect; a bad PKCE verifier does not burn the code", async () => {
    const regRes = await callOnRequest(
      register,
      jsonRequest("http://localhost/api/auth/register", "POST", {
        email: "oauth-deny@example.com",
        password: "password123",
        nickname: "Deny",
      }),
      env,
    );
    const sessionCookie = cookieFromSetCookie(regRes.headers.get("Set-Cookie"));
    const redirectUri = "http://127.0.0.1:9999/callback";
    const dcr = await callOnRequest(
      oauthRegister,
      jsonRequest("http://localhost/api/oauth/register", "POST", {
        client_name: "Deny Client",
        redirect_uris: [redirectUri],
      }),
      env,
    );
    const { client_id } = await readJson<{ client_id: string }>(dcr);
    const codeVerifier = "b".repeat(64);
    const codeChallenge = await pkceChallengeS256(codeVerifier);

    const evil = await callOnRequest(
      oauthConsent,
      jsonRequest(
        "http://localhost/api/oauth/consent",
        "POST",
        {
          client_id,
          redirect_uri: "https://evil.example/phish",
          code_challenge: codeChallenge,
          code_challenge_method: "S256",
          approve: false,
        },
        sessionCookie,
      ),
      env,
    );
    expect(evil.status).toBe(400);
    expect(await readJson<{ error: string }>(evil)).toEqual({
      error: "redirect_uri mismatch",
    });

    const deny = await callOnRequest(
      oauthConsent,
      jsonRequest(
        "http://localhost/api/oauth/consent",
        "POST",
        {
          client_id,
          redirect_uri: redirectUri,
          state: "st",
          code_challenge: codeChallenge,
          code_challenge_method: "S256",
          approve: false,
        },
        sessionCookie,
      ),
      env,
    );
    expect(deny.status).toBe(200);
    const denyBody = await readJson<{ redirect_to: string }>(deny);
    const denyUrl = new URL(denyBody.redirect_to);
    expect(denyUrl.origin).toBe("http://127.0.0.1:9999");
    expect(denyUrl.searchParams.get("error")).toBe("access_denied");
    expect(denyUrl.searchParams.get("code")).toBeNull();

    const consentRes = await callOnRequest(
      oauthConsent,
      jsonRequest(
        "http://localhost/api/oauth/consent",
        "POST",
        {
          client_id,
          redirect_uri: redirectUri,
          code_challenge: codeChallenge,
          code_challenge_method: "S256",
          approve: true,
        },
        sessionCookie,
      ),
      env,
    );
    const code = new URL(
      (await readJson<{ redirect_to: string }>(consentRes)).redirect_to,
    ).searchParams.get("code");
    expect(code).toBeTruthy();

    const burned = await callOnRequest(
      oauthToken,
      formRequest("http://localhost/api/oauth/token", {
        grant_type: "authorization_code",
        code: code || "",
        redirect_uri: redirectUri,
        client_id,
        code_verifier: "not-the-verifier",
      }),
      env,
    );
    expect(burned.status).toBe(400);

    const ok = await callOnRequest(
      oauthToken,
      formRequest("http://localhost/api/oauth/token", {
        grant_type: "authorization_code",
        code: code || "",
        redirect_uri: redirectUri,
        client_id,
        code_verifier: codeVerifier,
      }),
      env,
    );
    expect(ok.status).toBe(200);
  });

  it("GET /api/oauth/client returns bank_name and currency and excludes deleted banks", async () => {
    const regRes = await callOnRequest(
      register,
      jsonRequest("http://localhost/api/auth/register", "POST", {
        email: "oauth-client-meta@example.com",
        password: "password123",
        nickname: "OauthMeta",
      }),
      env,
    );
    expect(regRes.status).toBe(200);
    const sessionCookie = cookieFromSetCookie(regRes.headers.get("Set-Cookie"));
    if (!sessionCookie) {
      throw new Error("Expected session cookie");
    }
    const regBody = await readJson<{ user: { id: string } }>(regRes);
    const userId = regBody.user.id;

    const dcr = await callOnRequest(
      oauthRegister,
      jsonRequest("http://localhost/api/oauth/register", "POST", {
        client_name: "Meta Client",
        redirect_uris: ["http://127.0.0.1:9999/cb"],
        token_endpoint_auth_method: "none",
      }),
      env,
    );
    const { client_id } = await readJson<{ client_id: string }>(dcr);

    const now = Date.now();
    await env.DB.batch([
      env.DB.prepare(
        "INSERT INTO banks (user_id, id, name, updated_at, is_deleted) VALUES (?, 'b1', '國泰世華', ?, 0)",
      ).bind(userId, now),
      env.DB.prepare(
        "INSERT INTO banks (user_id, id, name, updated_at, is_deleted) VALUES (?, 'b-del', '已刪除銀行', ?, 1)",
      ).bind(userId, now),
      env.DB.prepare(
        "INSERT INTO funding_locations (user_id, id, name, kind, bank_id, currency, updated_at, is_deleted) VALUES (?, 'f1', '台幣活存', 'cash', 'b1', 'TWD', ?, 0)",
      ).bind(userId, now),
      env.DB.prepare(
        "INSERT INTO funding_locations (user_id, id, name, kind, bank_id, currency, updated_at, is_deleted) VALUES (?, 'f2', '現金', 'cash', NULL, 'TWD', ?, 0)",
      ).bind(userId, now),
      env.DB.prepare(
        "INSERT INTO funding_locations (user_id, id, name, kind, bank_id, currency, updated_at, is_deleted) VALUES (?, 'f3', '外幣帳戶', 'cash', 'b-del', 'USD', ?, 0)",
      ).bind(userId, now),
    ]);

    const res = await callOnRequest(
      oauthClient,
      new Request(
        `http://localhost/api/oauth/client?client_id=${encodeURIComponent(client_id)}`,
        {
          method: "GET",
          headers: { Cookie: sessionCookie },
        },
      ),
      env,
    );
    expect(res.status).toBe(200);
    const body = await readJson<{
      available_resources: {
        funding_locations: Array<{
          id: string;
          name: string;
          kind: string;
          currency: string | null;
          bank_name: string | null;
        }>;
      };
    }>(res);

    expect(body.available_resources.funding_locations).toEqual([
      {
        id: "f3",
        name: "外幣帳戶",
        kind: "cash",
        currency: "USD",
        bank_name: null,
      },
      {
        id: "f2",
        name: "現金",
        kind: "cash",
        currency: "TWD",
        bank_name: null,
      },
      {
        id: "f1",
        name: "台幣活存",
        kind: "cash",
        currency: "TWD",
        bank_name: "國泰世華",
      },
    ]);
  });
});
