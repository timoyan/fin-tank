/** @vitest-environment node */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { onRequestPost as register } from "../../api/auth/register";
import {
  callOnRequest,
  cookieFromSetCookie,
  disposeWorkersTestPlatform,
  jsonRequest,
  readJson,
  resetWorkersTestDb,
  startWorkersTestPlatform,
  type WorkersTestEnv,
} from "../../test/harness";
import {
  countPendingDrafts,
  createDraft,
  expireStaleDrafts,
  loadOwnedDraft,
  markDraftStatus,
  updateDraftPayload,
} from "./drafts";
import { DRAFT_PENDING_CAP } from "./types";

async function registerUser(env: WorkersTestEnv, email: string) {
  const res = await callOnRequest(
    register,
    jsonRequest("http://localhost/api/auth/register", "POST", {
      email,
      password: "password123",
      nickname: "Draft",
    }),
    env,
  );
  expect(res.status).toBe(200);
  const body = await readJson<{ user: { id: string } }>(res);
  const cookie = cookieFromSetCookie(res.headers.get("Set-Cookie"));
  if (!cookie) throw new Error("expected Set-Cookie");
  return { userId: body.user.id, cookie };
}

describe("chat event drafts", () => {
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

  it("expires pending drafts and hides another user's draft", async () => {
    const a = await registerUser(env, "draft-a@example.com");
    const b = await registerUser(env, "draft-b@example.com");
    const now = 1_800_000_000_000;
    const draft = await createDraft(env.DB, {
      userId: a.userId,
      kind: "personal_cash",
      payload: { fields: { amount: 120 }, missing: [], choices: {} },
      nowMs: now,
    });
    expect(await loadOwnedDraft(env.DB, b.userId, draft.id, now)).toBeNull();

    await expireStaleDrafts(env.DB, a.userId, now + 31 * 60 * 1000);
    const expired = await loadOwnedDraft(
      env.DB,
      a.userId,
      draft.id,
      now + 31 * 60 * 1000,
    );
    expect(expired?.status).toBe("expired");
  });

  it("caps pending drafts and deletes old settled rows", async () => {
    const a = await registerUser(env, "draft-cap@example.com");
    const now = 1_800_000_000_000;
    for (let i = 0; i < DRAFT_PENDING_CAP; i += 1) {
      await createDraft(env.DB, {
        userId: a.userId,
        kind: "personal_cash",
        payload: { fields: { amount: i + 1 }, missing: [], choices: {} },
        nowMs: now,
      });
    }
    expect(await countPendingDrafts(env.DB, a.userId, now)).toBe(
      DRAFT_PENDING_CAP,
    );
    await expect(
      createDraft(env.DB, {
        userId: a.userId,
        kind: "personal_cash",
        payload: { fields: { amount: 99 }, missing: [], choices: {} },
        nowMs: now,
      }),
    ).rejects.toThrow("draft pending cap");

    const old = await env.DB.prepare(
      "SELECT id FROM chat_event_drafts WHERE user_id = ? LIMIT 1",
    )
      .bind(a.userId)
      .first<{ id: string }>();
    expect(old?.id).toBeTruthy();
    if (!old) return;
    await markDraftStatus(env.DB, a.userId, old.id, "cancelled", null, now);
    await env.DB.prepare(
      "UPDATE chat_event_drafts SET created_at = ? WHERE id = ?",
    )
      .bind(now - 8 * 24 * 60 * 60 * 1000, old.id)
      .run();
    await expireStaleDrafts(env.DB, a.userId, now);
    expect(await loadOwnedDraft(env.DB, a.userId, old.id, now)).toBeNull();
  });

  it("cannot confirm after cancel", async () => {
    const a = await registerUser(env, "draft-cancel@example.com");
    const draft = await createDraft(env.DB, {
      userId: a.userId,
      kind: "personal_cash",
      payload: { fields: { amount: 80 }, missing: [], choices: {} },
    });
    await markDraftStatus(env.DB, a.userId, draft.id, "cancelled", null);
    const row = await loadOwnedDraft(env.DB, a.userId, draft.id);
    expect(row?.status).toBe("cancelled");
  });

  it("updates only pending unexpired owned drafts via updateDraftPayload", async () => {
    const a = await registerUser(env, "draft-update-a@example.com");
    const b = await registerUser(env, "draft-update-b@example.com");
    const now = 1_800_000_000_000;
    const draft = await createDraft(env.DB, {
      userId: a.userId,
      kind: "personal_cash",
      payload: { fields: { amount: 100 }, missing: [], choices: {} },
      nowMs: now,
    });

    const updated = await updateDraftPayload(
      env.DB,
      a.userId,
      draft.id,
      {
        fields: { amount: 250, description: "晚餐" },
        missing: [],
        choices: {},
      },
      now + 1000,
    );
    expect(updated?.fields).toEqual({ amount: 250, description: "晚餐" });

    expect(
      await updateDraftPayload(
        env.DB,
        b.userId,
        draft.id,
        { fields: { amount: 999 }, missing: [], choices: {} },
        now + 2000,
      ),
    ).toBeNull();

    expect(
      await updateDraftPayload(
        env.DB,
        a.userId,
        draft.id,
        { fields: { amount: 300 }, missing: [], choices: {} },
        now + 31 * 60 * 1000,
      ),
    ).toBeNull();

    await markDraftStatus(env.DB, a.userId, draft.id, "cancelled", null, now);
    expect(
      await updateDraftPayload(
        env.DB,
        a.userId,
        draft.id,
        { fields: { amount: 400 }, missing: [], choices: {} },
        now + 2000,
      ),
    ).toBeNull();
  });
});
