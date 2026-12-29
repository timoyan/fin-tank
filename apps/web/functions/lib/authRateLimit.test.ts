/** @vitest-environment node */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { onRequest as onMcpRequest } from "../api/mcp";
import { onRequestPost as onDcrPost } from "../api/oauth/register";
import {
  disposeWorkersTestPlatform,
  resetWorkersTestDb,
  startWorkersTestPlatform,
  type WorkersTestEnv,
} from "../test/harness";
import {
  checkRateLimit,
  DCR_IP_RATE_MAX,
  MCP_GRANT_RATE_MAX,
  rateLimitExceededResponse,
} from "./authRateLimit";
import { createGrant, insertClient, issueTokenPair } from "./oauth/store";

describe("authRateLimit (checkRateLimit + MCP/DCR)", () => {
  let env: WorkersTestEnv;

  beforeAll(async () => {
    env = await startWorkersTestPlatform();
  });

  afterAll(async () => {
    await disposeWorkersTestPlatform();
  });

  beforeEach(async () => {
    await resetWorkersTestDb(env);
  });

  it("allows up to max hits, blocks with Retry-After, and resets after window rollover", async () => {
    const t0 = 1_700_000_000_000;
    const r1 = await checkRateLimit(env.DB, {
      key: "test:k1",
      max: 2,
      windowMs: 60_000,
      now: t0,
    });
    expect(r1.allowed).toBe(true);
    expect(r1.remaining).toBe(1);

    const r2 = await checkRateLimit(env.DB, {
      key: "test:k1",
      max: 2,
      windowMs: 60_000,
      now: t0 + 1000,
    });
    expect(r2.allowed).toBe(true);
    expect(r2.remaining).toBe(0);

    const r3 = await checkRateLimit(env.DB, {
      key: "test:k1",
      max: 2,
      windowMs: 60_000,
      now: t0 + 2000,
    });
    expect(r3.allowed).toBe(false);
    expect(r3.retryAfterSec).toBe(58);

    const res429 = rateLimitExceededResponse(r3.retryAfterSec);
    expect(res429.status).toBe(429);
    expect(res429.headers.get("Retry-After")).toBe("58");
    expect(await res429.json()).toEqual({
      error: "rate_limit_exceeded",
      retry_after: 58,
    });

    // Window rollover recovers immediately
    const r4 = await checkRateLimit(env.DB, {
      key: "test:k1",
      max: 2,
      windowMs: 60_000,
      now: t0 + 60_000,
    });
    expect(r4.allowed).toBe(true);
    expect(r4.remaining).toBe(1);
  });

  it("returns 429 + Retry-After on POST /api/oauth/register burst", async () => {
    const makeReq = () =>
      new Request("https://app.example/api/oauth/register", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "CF-Connecting-IP": "203.0.113.10",
        },
        body: JSON.stringify({
          client_name: "Burst",
          redirect_uris: ["https://burst.example/cb"],
        }),
      });

    for (let i = 0; i < DCR_IP_RATE_MAX; i++) {
      const res = await onDcrPost({
        request: makeReq(),
        env: { DB: env.DB },
      } as unknown as Parameters<typeof onDcrPost>[0]);
      expect(res.status).toBe(200);
    }

    const blocked = await onDcrPost({
      request: makeReq(),
      env: { DB: env.DB },
    } as unknown as Parameters<typeof onDcrPost>[0]);
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get("Retry-After"))).toBeGreaterThan(0);
    expect(await blocked.json()).toMatchObject({
      error: "rate_limit_exceeded",
    });
  });

  it("returns 401 before rate limit on unauthenticated /api/mcp requests", async () => {
    const res = await onMcpRequest({
      request: new Request("https://app.example/api/mcp", { method: "POST" }),
      env: { DB: env.DB },
    } as unknown as Parameters<typeof onMcpRequest>[0]);
    expect(res.status).toBe(401);
  });

  it("returns 429 + Retry-After on /api/mcp when a valid grant exceeds its rate limit", async () => {
    const now = Date.now();
    await env.DB.prepare(
      "INSERT INTO users (id, email, nickname, email_verified, created_at) VALUES ('u_rl', 'rl@t.example', 'RL', 1, ?)",
    )
      .bind(now)
      .run();
    const client = await insertClient(env.DB, {
      name: "RL Client",
      redirect_uris: ["https://rl.example/cb"],
    });
    const grant = await createGrant(env.DB, {
      userId: "u_rl",
      clientId: client.client_id,
      scopes: "finance:read",
    });
    const tokens = await issueTokenPair(env.DB, {
      userId: "u_rl",
      clientId: client.client_id,
      grantId: grant.id,
      scopes: "finance:read",
      resource: "https://app.example/api/mcp",
    });

    const { hashToken } = await import("#fn/auth");
    const grantHash = await hashToken(`mcp\ngrant\n${grant.id}`);
    await env.DB.prepare(
      "INSERT INTO auth_rate_buckets (bucket_key, window_start, hit_count) VALUES (?, ?, ?)",
    )
      .bind(`mcp:grant:${grantHash}`, now, MCP_GRANT_RATE_MAX)
      .run();

    const blocked = await onMcpRequest({
      request: new Request("https://app.example/api/mcp", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${tokens.access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
      }),
      env: { DB: env.DB },
    } as unknown as Parameters<typeof onMcpRequest>[0]);

    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get("Retry-After"))).toBeGreaterThan(0);
    expect(await blocked.json()).toMatchObject({
      error: "rate_limit_exceeded",
    });
  });
});
