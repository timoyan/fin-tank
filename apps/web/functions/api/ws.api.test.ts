/** @vitest-environment node */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  bareRequest,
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
import { onRequestGet as wsGet } from "./ws";

describe("Workers API /api/ws (P1 gate)", () => {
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

  async function registerCookie(): Promise<string> {
    const res = await callOnRequest(
      register,
      jsonRequest("http://localhost/api/auth/register", "POST", {
        email: "ws-p1@example.com",
        password: "password123",
        nickname: "WsP1",
      }),
      env,
    );
    expect(res.status).toBe(200);
    const cookie = cookieFromSetCookie(res.headers.get("Set-Cookie"));
    expect(cookie).toBeTruthy();
    return cookie as string;
  }

  it("returns 401 without session", async () => {
    const res = await callOnRequest(
      wsGet,
      bareRequest("http://localhost/api/ws", "GET"),
      env,
    );
    expect(res.status).toBe(401);
  });

  it("returns 426 when authenticated but Upgrade is missing", async () => {
    const cookie = await registerCookie();
    const res = await callOnRequest(
      wsGet,
      bareRequest("http://localhost/api/ws", "GET", cookie),
      env,
    );
    expect(res.status).toBe(426);
    const body = await readJson<{ error: string }>(res);
    expect(body.error).toMatch(/websocket/i);
  });

  it("returns 503 when Upgrade ok but USER_PRESENCE unbound", async () => {
    const cookie = await registerCookie();
    const req = new Request("http://localhost/api/ws", {
      method: "GET",
      headers: {
        Cookie: cookie,
        Upgrade: "websocket",
        Connection: "Upgrade",
      },
    });
    const res = await callOnRequest(wsGet, req, env);
    expect(res.status).toBe(503);
    const body = await readJson<{ error: string }>(res);
    expect(body.error).toMatch(/unavailable/i);
  });
});
