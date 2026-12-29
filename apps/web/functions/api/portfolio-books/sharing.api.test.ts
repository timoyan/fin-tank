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
} from "../../test/harness";
import { onRequestPost as register } from "../auth/register";
import { onRequestGet as portfolioBooksGet } from "../portfolio-books/index";
import { onRequestPost as acceptInvite } from "../portfolio-invites/accept";
import { onRequestGet as syncGet, onRequestPost as syncPost } from "../sync";
import { onRequestPost as createInvite } from "./[bookId]/invites";
import { onRequestPost as revokeInvite } from "./[bookId]/invites/[inviteId]/revoke";
import {
  onRequestGet as listMembers,
  onRequestDelete as removeMember,
  onRequestPatch as updateMemberRole,
} from "./[bookId]/members";

async function registerUser(
  env: WorkersTestEnv,
  email: string,
  nickname: string,
) {
  const res = await callOnRequest(
    register,
    jsonRequest("http://localhost/api/auth/register", "POST", {
      email,
      password: "password123",
      nickname,
    }),
    env,
  );
  expect(res.status).toBe(200);
  const body = await readJson<{ user: { id: string } }>(res);
  const cookie = cookieFromSetCookie(res.headers.get("Set-Cookie"));
  if (!cookie) throw new Error("expected Set-Cookie");
  return { userId: body.user.id, cookie, email };
}

function capitalRow(
  bookId: string,
  id: string,
  memberUserId: string,
  updatedAt: number,
) {
  return {
    id,
    book_id: bookId,
    kind: "contribute",
    member_user_id: memberUserId,
    participant_id: null,
    amount: 100,
    currency: "USD",
    note: "A-portfolio smoke",
    created_by: memberUserId,
    date: "2026-08-05",
    updated_at: updatedAt,
    is_deleted: 0,
  };
}

describe("Workers API portfolio book sharing", () => {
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

  it("create via sync → invite → accept; editor capital; paused reject", async () => {
    const owner = await registerUser(env, "pf-owner@example.com", "Owner");
    const editor = await registerUser(env, "pf-editor@example.com", "Editor");
    const bookId = "pbook_a_share";
    const now = Date.now();

    const createRes = await callOnRequest(
      syncPost,
      jsonRequest(
        "http://localhost/api/sync?scope=ledgers",
        "POST",
        {
          changes: {
            portfolioBooks: [
              {
                id: bookId,
                name: "美股測試",
                currency: "USD",
                status: "open",
                sharing_paused: 0,
                sharing_paused_at: null,
                updated_at: now,
                is_deleted: 0,
              },
            ],
          },
        },
        owner.cookie,
      ),
      env,
    );
    expect(createRes.status).toBe(200);
    const created = await readJson<{
      success: boolean;
      rejected: unknown[];
    }>(createRes);
    expect(created.success).toBe(true);
    expect(created.rejected).toEqual([]);

    const inviteRes = await callOnRequest(
      createInvite,
      jsonRequest(
        `http://localhost/api/portfolio-books/${bookId}/invites`,
        "POST",
        { email: editor.email, role: "editor", max_uses: 1 },
        owner.cookie,
      ),
      env,
      { bookId },
    );
    expect(inviteRes.status).toBe(200);
    const inviteBody = await readJson<{ token: string }>(inviteRes);
    expect(inviteBody.token.length).toBeGreaterThanOrEqual(32);

    const acceptRes = await callOnRequest(
      acceptInvite,
      jsonRequest(
        "http://localhost/api/portfolio-invites/accept",
        "POST",
        { token: inviteBody.token },
        editor.cookie,
      ),
      env,
    );
    expect(acceptRes.status).toBe(200);

    const editorPull = await callOnRequest(
      syncGet,
      bareRequest(
        "http://localhost/api/sync?scope=ledgers&since=0",
        "GET",
        editor.cookie,
      ),
      env,
    );
    expect(editorPull.status).toBe(200);
    const pullBody = await readJson<{
      invalidate: string[];
      data: {
        portfolioBooks: { id: string }[];
        portfolioMembers: { book_id: string; user_id: string }[];
      };
    }>(editorPull);
    // P4＋105＋113: books／members omitted (no empty-array keys); roster via GET
    expect(pullBody.data.portfolioBooks).toBeUndefined();
    expect(pullBody.data.portfolioMembers).toBeUndefined();
    expect(pullBody.invalidate).toEqual(expect.arrayContaining(["portfolio"]));

    const membersRes = await callOnRequest(
      listMembers,
      bareRequest(
        `http://localhost/api/portfolio-books/${bookId}/members`,
        "GET",
        editor.cookie,
      ),
      env,
      { bookId },
    );
    expect(membersRes.status).toBe(200);
    const membersBody = await readJson<{
      members: { book_id: string; user_id: string }[];
    }>(membersRes);
    expect(
      membersBody.members.some(
        (m) => m.book_id === bookId && m.user_id === editor.userId,
      ),
    ).toBe(true);

    const listRes = await callOnRequest(
      portfolioBooksGet,
      bareRequest("http://localhost/api/portfolio-books", "GET", editor.cookie),
      env,
    );
    expect(listRes.status).toBe(200);
    const listBody = await readJson<{
      portfolioBooks: { id: string }[];
    }>(listRes);
    expect(listBody.portfolioBooks.some((b) => b.id === bookId)).toBe(true);

    const capOk = await callOnRequest(
      syncPost,
      jsonRequest(
        "http://localhost/api/sync?scope=ledgers",
        "POST",
        {
          changes: {
            portfolioCapitalEvents: [
              capitalRow(bookId, "pcap_ok", editor.userId, Date.now()),
            ],
          },
        },
        editor.cookie,
      ),
      env,
    );
    expect(capOk.status).toBe(200);
    const okBody = await readJson<{
      rejected: { id: string; reason: string }[];
      processed_count: number;
    }>(capOk);
    expect(okBody.rejected).toEqual([]);
    expect(okBody.processed_count).toBeGreaterThanOrEqual(1);

    const pauseRes = await callOnRequest(
      syncPost,
      jsonRequest(
        "http://localhost/api/sync?scope=ledgers",
        "POST",
        {
          changes: {
            portfolioBooks: [
              {
                id: bookId,
                name: "美股測試",
                currency: "USD",
                status: "open",
                sharing_paused: 1,
                sharing_paused_at: Date.now(),
                updated_at: Date.now(),
                is_deleted: 0,
              },
            ],
          },
        },
        owner.cookie,
      ),
      env,
    );
    expect(pauseRes.status).toBe(200);

    const capPaused = await callOnRequest(
      syncPost,
      jsonRequest(
        "http://localhost/api/sync?scope=ledgers",
        "POST",
        {
          changes: {
            portfolioCapitalEvents: [
              capitalRow(bookId, "pcap_paused", editor.userId, Date.now()),
            ],
          },
        },
        editor.cookie,
      ),
      env,
    );
    expect(capPaused.status).toBe(200);
    const pausedBody = await readJson<{
      rejected: { id: string; reason: string }[];
    }>(capPaused);
    expect(
      pausedBody.rejected.some(
        (r) => r.id === "pcap_paused" && /paused/i.test(r.reason),
      ),
    ).toBe(true);
  });

  it("A4: manages portfolio members role/delete and invite revoke with owner guards", async () => {
    const owner = await registerUser(env, "pf-a4-owner@example.com", "Owner");
    const editor = await registerUser(
      env,
      "pf-a4-editor@example.com",
      "Editor",
    );
    const bookId = "pbook_a4_members";
    const t0 = Date.now();

    const createRes = await callOnRequest(
      syncPost,
      jsonRequest(
        "http://localhost/api/sync?scope=ledgers",
        "POST",
        {
          changes: {
            portfolioBooks: [
              {
                id: bookId,
                name: "A4 投資簿",
                currency: "USD",
                status: "open",
                sharing_paused: 0,
                sharing_paused_at: null,
                updated_at: t0,
                is_deleted: 0,
              },
            ],
          },
        },
        owner.cookie,
      ),
      env,
    );
    expect(createRes.status).toBe(200);

    const inv1 = await readJson<{ token: string }>(
      await callOnRequest(
        createInvite,
        jsonRequest(
          `http://localhost/api/portfolio-books/${bookId}/invites`,
          "POST",
          { role: "editor", max_uses: 1 },
          owner.cookie,
        ),
        env,
        { bookId },
      ),
    );
    await callOnRequest(
      acceptInvite,
      jsonRequest(
        "http://localhost/api/portfolio-invites/accept",
        "POST",
        { token: inv1.token },
        editor.cookie,
      ),
      env,
    );

    const forbiddenPatch = await callOnRequest(
      updateMemberRole,
      jsonRequest(
        `http://localhost/api/portfolio-books/${bookId}/members`,
        "PATCH",
        { user_id: editor.userId, role: "viewer" },
        editor.cookie,
      ),
      env,
      { bookId },
    );
    expect(forbiddenPatch.status).toBe(403);

    const nullBodyPatch = await callOnRequest(
      updateMemberRole,
      jsonRequest(
        `http://localhost/api/portfolio-books/${bookId}/members`,
        "PATCH",
        null,
        owner.cookie,
      ),
      env,
      { bookId },
    );
    expect(nullBodyPatch.status).toBe(400);

    const nonStringPatch = await callOnRequest(
      updateMemberRole,
      jsonRequest(
        `http://localhost/api/portfolio-books/${bookId}/members`,
        "PATCH",
        { user_id: editor.userId, role: 123 },
        owner.cookie,
      ),
      env,
      { bookId },
    );
    expect(nonStringPatch.status).toBe(400);

    const patchRes = await callOnRequest(
      updateMemberRole,
      jsonRequest(
        `http://localhost/api/portfolio-books/${bookId}/members`,
        "PATCH",
        { user_id: editor.userId, role: "viewer" },
        owner.cookie,
      ),
      env,
      { bookId },
    );
    expect(patchRes.status).toBe(200);
    expect(
      await readJson<{ member: { book_id: string; role: string } }>(patchRes),
    ).toMatchObject({
      member: { book_id: bookId, role: "viewer" },
    });

    const inv2 = await readJson<{ invite: { id: string } }>(
      await callOnRequest(
        createInvite,
        jsonRequest(
          `http://localhost/api/portfolio-books/${bookId}/invites`,
          "POST",
          { role: "viewer", max_uses: 1 },
          owner.cookie,
        ),
        env,
        { bookId },
      ),
    );
    const missingRevoke = await callOnRequest(
      revokeInvite,
      bareRequest(
        `http://localhost/api/portfolio-books/${bookId}/invites/missing/revoke`,
        "POST",
        owner.cookie,
      ),
      env,
      { bookId, inviteId: "missing" },
    );
    expect(missingRevoke.status).toBe(404);

    const okRevoke = await callOnRequest(
      revokeInvite,
      bareRequest(
        `http://localhost/api/portfolio-books/${bookId}/invites/${inv2.invite.id}/revoke`,
        "POST",
        owner.cookie,
      ),
      env,
      { bookId, inviteId: inv2.invite.id },
    );
    expect(okRevoke.status).toBe(200);
    expect(await readJson<{ status: string }>(okRevoke)).toMatchObject({
      status: "revoked",
    });

    const repeatRevoke = await callOnRequest(
      revokeInvite,
      bareRequest(
        `http://localhost/api/portfolio-books/${bookId}/invites/${inv2.invite.id}/revoke`,
        "POST",
        owner.cookie,
      ),
      env,
      { bookId, inviteId: inv2.invite.id },
    );
    expect(repeatRevoke.status).toBe(400);

    const delRes = await callOnRequest(
      removeMember,
      bareRequest(
        `http://localhost/api/portfolio-books/${bookId}/members?user_id=${encodeURIComponent(editor.userId)}`,
        "DELETE",
        owner.cookie,
      ),
      env,
      { bookId },
    );
    expect(delRes.status).toBe(200);

    const afterMembers = await readJson<{
      members: { user_id: string }[];
    }>(
      await callOnRequest(
        listMembers,
        bareRequest(
          `http://localhost/api/portfolio-books/${bookId}/members`,
          "GET",
          owner.cookie,
        ),
        env,
        { bookId },
      ),
    );
    expect(afterMembers.members.map((m) => m.user_id)).toEqual([owner.userId]);
  });
});
