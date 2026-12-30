/** @vitest-environment node */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { issueSession } from "#fn/authn";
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
} from "../../test/harness";
import { onRequestGet as meGet, onRequestPatch as mePatch } from "./me";

async function seedUser(env: WorkersTestEnv, email: string) {
  const now = Date.now();
  const userId = `usr_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
  await env.DB.prepare(
    `INSERT INTO users (id, email, nickname, email_verified, status, created_at)
     VALUES (?, ?, 'Tester', 1, 'active', ?)`,
  )
    .bind(userId, email, now)
    .run();

  const req = new Request("http://localhost/api/auth/login", {
    method: "POST",
    headers: { "User-Agent": "ThemeTestDevice" },
  });
  const issued = await issueSession(env.DB, userId, req, { now });
  if (!issued.ok) throw new Error("Failed to issue session");
  const cookie = cookieFromSetCookie(issued.setCookie);
  if (!cookie) throw new Error("Missing session cookie");
  return { userId, cookie };
}

describe("Workers API: 170-theme-presets (/api/auth/me)", () => {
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

  it("returns 401 when unauthenticated for GET and PATCH", async () => {
    const getRes = await callOnRequest(
      meGet,
      bareRequest("http://localhost/api/auth/me", "GET"),
      env,
    );
    expect(getRes.status).toBe(401);

    const patchRes = await callOnRequest(
      mePatch,
      jsonRequest("http://localhost/api/auth/me", "PATCH", {
        theme: "warm-paper",
      }),
      env,
    );
    expect(patchRes.status).toBe(401);
  });

  it("returns default water-drop theme on GET and persists valid PATCH updates", async () => {
    const { userId, cookie } = await seedUser(env, "theme@example.com");

    const initialRes = await callOnRequest(
      meGet,
      bareRequest("http://localhost/api/auth/me", "GET", cookie),
      env,
    );
    expect(initialRes.status).toBe(200);
    const initialBody = await readJson<{
      user: { id: string; email: string; nickname: string; theme: string };
    }>(initialRes);
    expect(initialBody.user.id).toBe(userId);
    expect(initialBody.user.theme).toBe("water-drop");

    const patchRes = await callOnRequest(
      mePatch,
      jsonRequest(
        "http://localhost/api/auth/me",
        "PATCH",
        { theme: "deep-reservoir" },
        cookie,
      ),
      env,
    );
    expect(patchRes.status).toBe(200);
    const patchBody = await readJson<{ user: { theme: string } }>(patchRes);
    expect(patchBody.user.theme).toBe("deep-reservoir");

    const afterGetRes = await callOnRequest(
      meGet,
      bareRequest("http://localhost/api/auth/me", "GET", cookie),
      env,
    );
    const afterGetBody = await readJson<{ user: { theme: string } }>(
      afterGetRes,
    );
    expect(afterGetBody.user.theme).toBe("deep-reservoir");

    const warmRes = await callOnRequest(
      mePatch,
      jsonRequest(
        "http://localhost/api/auth/me",
        "PATCH",
        { theme: "warm-paper" },
        cookie,
      ),
      env,
    );
    expect(warmRes.status).toBe(200);
    const warmBody = await readJson<{ user: { theme: string } }>(warmRes);
    expect(warmBody.user.theme).toBe("warm-paper");
  });

  it("rejects invalid, missing, or malformed PATCH payloads with 400 INVALID_THEME", async () => {
    const { cookie } = await seedUser(env, "invalid-theme@example.com");

    const unknownRes = await callOnRequest(
      mePatch,
      jsonRequest(
        "http://localhost/api/auth/me",
        "PATCH",
        { theme: "neon-purple" },
        cookie,
      ),
      env,
    );
    expect(unknownRes.status).toBe(400);
    const unknownBody = await readJson<{ code?: string }>(unknownRes);
    expect(unknownBody.code).toBe("INVALID_THEME");

    const missingRes = await callOnRequest(
      mePatch,
      jsonRequest("http://localhost/api/auth/me", "PATCH", {}, cookie),
      env,
    );
    expect(missingRes.status).toBe(400);
    const missingBody = await readJson<{ code?: string }>(missingRes);
    expect(missingBody.code).toBe("INVALID_THEME");

    const malformedRes = await callOnRequest(
      mePatch,
      new Request("http://localhost/api/auth/me", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Cookie: cookie,
        },
        body: "{bad json",
      }),
      env,
    );
    expect(malformedRes.status).toBe(400);
    const malformedBody = await readJson<{ code?: string }>(malformedRes);
    expect(malformedBody.code).toBe("INVALID_THEME");
  });
});
