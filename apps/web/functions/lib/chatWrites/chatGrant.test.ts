/** @vitest-environment node */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { onRequestPost as register } from "../../api/auth/register";
import {
  callOnRequest,
  disposeWorkersTestPlatform,
  jsonRequest,
  readJson,
  resetWorkersTestDb,
  startWorkersTestPlatform,
  type WorkersTestEnv,
} from "../../test/harness";
import { listActiveGrantsForUser } from "../oauth/store";
import { ensureChatGrant } from "./confirm";

async function registerUser(env: WorkersTestEnv, email: string) {
  const res = await callOnRequest(
    register,
    jsonRequest("http://localhost/api/auth/register", "POST", {
      email,
      password: "password123",
      nickname: "Grant",
    }),
    env,
  );
  expect(res.status).toBe(200);
  const body = await readJson<{ user: { id: string } }>(res);
  return body.user.id;
}

describe("chat internal oauth grant", () => {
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

  it("is idempotent, hidden from the grants list, and recreates after revoke", async () => {
    const userId = await registerUser(env, "chat-grant@example.com");
    const first = await ensureChatGrant(env.DB, userId);
    const second = await ensureChatGrant(env.DB, userId);
    expect(second).toBe(first);

    const listed = await listActiveGrantsForUser(env.DB, userId);
    expect(listed.some((row) => row.client_id === "chat-session")).toBe(false);
    expect(listed.some((row) => row.client_name === "聊聊內部寫入")).toBe(
      false,
    );

    await env.DB.prepare("UPDATE oauth_grants SET revoked_at = ? WHERE id = ?")
      .bind(Date.now(), first)
      .run();
    const third = await ensureChatGrant(env.DB, userId);
    expect(third).not.toBe(first);
    const active = await env.DB.prepare(
      "SELECT id, revoked_at FROM oauth_grants WHERE id = ?",
    )
      .bind(third)
      .first<{ id: string; revoked_at: number | null }>();
    expect(active?.revoked_at).toBeNull();
    const revoked = await env.DB.prepare(
      "SELECT revoked_at FROM oauth_grants WHERE id = ?",
    )
      .bind(first)
      .first<{ revoked_at: number | null }>();
    expect(revoked?.revoked_at).not.toBeNull();
  });

  it("returns the same active grant when two first creates race", async () => {
    const userId = await registerUser(env, "chat-grant-race@example.com");
    const [first, second] = await Promise.all([
      ensureChatGrant(env.DB, userId),
      ensureChatGrant(env.DB, userId),
    ]);
    expect(first).toBe(second);
    const active = await env.DB.prepare(
      `SELECT COUNT(*) AS n FROM oauth_grants
        WHERE user_id = ? AND client_id = 'chat-session' AND revoked_at IS NULL`,
    )
      .bind(userId)
      .first<{ n: number }>();
    expect(Number(active?.n || 0)).toBe(1);
  });
});
