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
import { onRequestPost as acceptInvite } from "../ledger-invites/accept";
import { onRequestGet as ledgersGet } from "../ledgers/index";
import { onRequestGet as syncGet, onRequestPost as syncPost } from "../sync";
import { onRequestPost as createInvite } from "./[ledgerId]/invites";
import { onRequestPost as revokeInvite } from "./[ledgerId]/invites/[inviteId]/revoke";
import {
  onRequestGet as listMembers,
  onRequestDelete as removeMember,
  onRequestPatch as updateMemberRole,
} from "./[ledgerId]/members";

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

function expenseRow(
  ledgerId: string,
  categoryId: string,
  id: string,
  updatedAt: number,
  actorUserId: string,
) {
  return {
    id,
    ledger_id: ledgerId,
    date: "2026-08-02",
    category_id: categoryId,
    amount_twd: 200,
    amount_foreign: 0,
    foreign_currency: null,
    fee_twd: 0,
    description: "午餐",
    payer: null,
    payer_user_id: actorUserId,
    created_by: actorUserId,
    receipt_url: null,
    receipts: [],
    voice_note_url: null,
    source: "manual",
    settled_tx_id: null,
    entry_type: "expense",
    pay_splits: [{ user_id: actorUserId, amount_twd: 200 }],
    cost_shares: [{ user_id: actorUserId, amount_twd: 200 }],
    updated_at: updatedAt,
    is_deleted: 0,
  };
}

describe("Workers API A3 ledger sharing", () => {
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

  it("create via sync → invite → accept; editor expense; paused/closed reject", async () => {
    const owner = await registerUser(env, "led-a3-owner@example.com", "Owner");
    const editor = await registerUser(
      env,
      "led-a3-editor@example.com",
      "Editor",
    );
    const ledgerId = "led_a3_share";
    const catId = "ledcat_a3";
    const now = Date.now();

    const createRes = await callOnRequest(
      syncPost,
      jsonRequest(
        "http://localhost/api/sync?scope=ledgers",
        "POST",
        {
          changes: {
            ledgers: [
              {
                id: ledgerId,
                name: "沖繩 A3",
                start_date: "2026-08-01",
                end_date: null,
                note: null,
                status: "open",
                sharing_paused: 0,
                sharing_paused_at: null,
                updated_at: now,
                is_deleted: 0,
              },
            ],
            ledgerCategories: [
              {
                id: catId,
                ledger_id: ledgerId,
                name: "餐飲",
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
        `http://localhost/api/ledgers/${ledgerId}/invites`,
        "POST",
        { email: editor.email, role: "editor", max_uses: 1 },
        owner.cookie,
      ),
      env,
      { ledgerId },
    );
    expect(inviteRes.status).toBe(200);
    const inviteBody = await readJson<{ token: string }>(inviteRes);
    expect(inviteBody.token.length).toBeGreaterThanOrEqual(32);

    const acceptRes = await callOnRequest(
      acceptInvite,
      jsonRequest(
        "http://localhost/api/ledger-invites/accept",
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
        ledgers: { id: string }[];
        ledgerMembers: { ledger_id: string; user_id: string }[];
      };
    }>(editorPull);
    // P4＋105＋113: ledger books／members omitted (no empty-array keys)
    expect(pullBody.data.ledgers).toBeUndefined();
    expect(pullBody.data.ledgerMembers).toBeUndefined();
    expect(pullBody.invalidate).toEqual(expect.arrayContaining(["ledgers"]));

    const membersRes = await callOnRequest(
      listMembers,
      bareRequest(
        `http://localhost/api/ledgers/${ledgerId}/members`,
        "GET",
        editor.cookie,
      ),
      env,
      { ledgerId },
    );
    expect(membersRes.status).toBe(200);
    const membersBody = await readJson<{
      members: { ledger_id: string; user_id: string }[];
    }>(membersRes);
    expect(
      membersBody.members.some(
        (m) => m.ledger_id === ledgerId && m.user_id === editor.userId,
      ),
    ).toBe(true);

    const listRes = await callOnRequest(
      ledgersGet,
      bareRequest("http://localhost/api/ledgers", "GET", editor.cookie),
      env,
    );
    expect(listRes.status).toBe(200);
    const listBody = await readJson<{ ledgers: { id: string }[] }>(listRes);
    expect(listBody.ledgers.some((l) => l.id === ledgerId)).toBe(true);

    const expOk = await callOnRequest(
      syncPost,
      jsonRequest(
        "http://localhost/api/sync?scope=ledgers",
        "POST",
        {
          changes: {
            ledgerExpenses: [
              expenseRow(
                ledgerId,
                catId,
                "lexp_a3_ok",
                Date.now(),
                editor.userId,
              ),
            ],
          },
        },
        editor.cookie,
      ),
      env,
    );
    expect(expOk.status).toBe(200);
    const okBody = await readJson<{
      rejected: { id: string; reason: string }[];
      processed_count: number;
    }>(expOk);
    expect(okBody.rejected).toEqual([]);
    expect(okBody.processed_count).toBeGreaterThanOrEqual(1);

    // Owner pauses sharing → editor expense rejected
    const pauseRes = await callOnRequest(
      syncPost,
      jsonRequest(
        "http://localhost/api/sync?scope=ledgers",
        "POST",
        {
          changes: {
            ledgers: [
              {
                id: ledgerId,
                name: "沖繩 A3",
                start_date: "2026-08-01",
                end_date: null,
                note: null,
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

    const pausedExp = await callOnRequest(
      syncPost,
      jsonRequest(
        "http://localhost/api/sync?scope=ledgers",
        "POST",
        {
          changes: {
            ledgerExpenses: [
              expenseRow(
                ledgerId,
                catId,
                "lexp_a3_paused",
                Date.now(),
                editor.userId,
              ),
            ],
          },
        },
        editor.cookie,
      ),
      env,
    );
    expect(pausedExp.status).toBe(200);
    const pausedBody = await readJson<{
      rejected: { id: string; reason: string }[];
    }>(pausedExp);
    expect(
      pausedBody.rejected.some(
        (r) => r.id === "lexp_a3_paused" && /paused|暫停/i.test(r.reason),
      ),
    ).toBe(true);

    // Unpause then close → editor expense rejected
    await callOnRequest(
      syncPost,
      jsonRequest(
        "http://localhost/api/sync?scope=ledgers",
        "POST",
        {
          changes: {
            ledgers: [
              {
                id: ledgerId,
                name: "沖繩 A3",
                start_date: "2026-08-01",
                end_date: null,
                note: null,
                status: "closed",
                sharing_paused: 0,
                sharing_paused_at: null,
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

    const closedExp = await callOnRequest(
      syncPost,
      jsonRequest(
        "http://localhost/api/sync?scope=ledgers",
        "POST",
        {
          changes: {
            ledgerExpenses: [
              expenseRow(
                ledgerId,
                catId,
                "lexp_a3_closed",
                Date.now(),
                editor.userId,
              ),
            ],
          },
        },
        editor.cookie,
      ),
      env,
    );
    expect(closedExp.status).toBe(200);
    const closedBody = await readJson<{
      rejected: { id: string; reason: string }[];
    }>(closedExp);
    expect(
      closedBody.rejected.some(
        (r) => r.id === "lexp_a3_closed" && /closed/i.test(r.reason),
      ),
    ).toBe(true);
  }, 60_000);

  it("A4: manages members role/delete and invite revoke with owner guards", async () => {
    const owner = await registerUser(env, "led-a4-owner@example.com", "Owner");
    const editor = await registerUser(
      env,
      "led-a4-editor@example.com",
      "Editor",
    );
    const ledgerId = "led_a4_members";
    const t0 = Date.now();

    const createRes = await callOnRequest(
      syncPost,
      jsonRequest(
        "http://localhost/api/sync?scope=ledgers",
        "POST",
        {
          changes: {
            ledgers: [
              {
                id: ledgerId,
                name: "A4 帳本",
                start_date: "2026-09-01",
                end_date: null,
                note: null,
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

    const inv1 = await readJson<{ token: string; invite: { id: string } }>(
      await callOnRequest(
        createInvite,
        jsonRequest(
          `http://localhost/api/ledgers/${ledgerId}/invites`,
          "POST",
          { email: editor.email, role: "editor", max_uses: 1 },
          owner.cookie,
        ),
        env,
        { ledgerId },
      ),
    );
    await callOnRequest(
      acceptInvite,
      jsonRequest(
        "http://localhost/api/ledger-invites/accept",
        "POST",
        { token: inv1.token },
        editor.cookie,
      ),
      env,
    );

    // Non-owner cannot change member roles or revoke invites
    const forbiddenPatch = await callOnRequest(
      updateMemberRole,
      jsonRequest(
        `http://localhost/api/ledgers/${ledgerId}/members`,
        "PATCH",
        { user_id: editor.userId, role: "viewer" },
        editor.cookie,
      ),
      env,
      { ledgerId },
    );
    expect(forbiddenPatch.status).toBe(403);

    // Malformed / non-object / non-string PATCH body returns 400 instead of 500
    const nullBodyPatch = await callOnRequest(
      updateMemberRole,
      jsonRequest(
        `http://localhost/api/ledgers/${ledgerId}/members`,
        "PATCH",
        null,
        owner.cookie,
      ),
      env,
      { ledgerId },
    );
    expect(nullBodyPatch.status).toBe(400);

    const badTypesPatch = await callOnRequest(
      updateMemberRole,
      jsonRequest(
        `http://localhost/api/ledgers/${ledgerId}/members`,
        "PATCH",
        { user_id: 123, role: "viewer" },
        owner.cookie,
      ),
      env,
      { ledgerId },
    );
    expect(badTypesPatch.status).toBe(400);

    // Cannot downgrade owner
    const ownerGuard = await callOnRequest(
      updateMemberRole,
      jsonRequest(
        `http://localhost/api/ledgers/${ledgerId}/members`,
        "PATCH",
        { user_id: owner.userId, role: "viewer" },
        owner.cookie,
      ),
      env,
      { ledgerId },
    );
    expect(ownerGuard.status).toBe(400);

    // Owner updates editor -> viewer
    const patchRes = await callOnRequest(
      updateMemberRole,
      jsonRequest(
        `http://localhost/api/ledgers/${ledgerId}/members`,
        "PATCH",
        { user_id: editor.userId, role: "viewer" },
        owner.cookie,
      ),
      env,
      { ledgerId },
    );
    expect(patchRes.status).toBe(200);
    const patchBody = await readJson<{
      success: boolean;
      member: { ledger_id: string; user_id: string; role: string };
    }>(patchRes);
    expect(patchBody.member).toMatchObject({
      ledger_id: ledgerId,
      user_id: editor.userId,
      role: "viewer",
    });

    // Pending invite revoke lifecycle (missing -> 404, non-owner -> 403, ok -> 200, repeat -> 400)
    const inv2Res = await callOnRequest(
      createInvite,
      jsonRequest(
        `http://localhost/api/ledgers/${ledgerId}/invites`,
        "POST",
        { email: "pending@example.com", role: "viewer", max_uses: 1 },
        owner.cookie,
      ),
      env,
      { ledgerId },
    );
    const inv2 = await readJson<{ invite: { id: string } }>(inv2Res);

    const missingRevoke = await callOnRequest(
      revokeInvite,
      bareRequest(
        `http://localhost/api/ledgers/${ledgerId}/invites/nonexistent/revoke`,
        "POST",
        owner.cookie,
      ),
      env,
      { ledgerId, inviteId: "nonexistent" },
    );
    expect(missingRevoke.status).toBe(404);

    const editorRevoke = await callOnRequest(
      revokeInvite,
      bareRequest(
        `http://localhost/api/ledgers/${ledgerId}/invites/${inv2.invite.id}/revoke`,
        "POST",
        editor.cookie,
      ),
      env,
      { ledgerId, inviteId: inv2.invite.id },
    );
    expect(editorRevoke.status).toBe(403);

    const okRevoke = await callOnRequest(
      revokeInvite,
      bareRequest(
        `http://localhost/api/ledgers/${ledgerId}/invites/${inv2.invite.id}/revoke`,
        "POST",
        owner.cookie,
      ),
      env,
      { ledgerId, inviteId: inv2.invite.id },
    );
    expect(okRevoke.status).toBe(200);
    expect(await readJson<{ status: string }>(okRevoke)).toMatchObject({
      status: "revoked",
    });

    const repeatRevoke = await callOnRequest(
      revokeInvite,
      bareRequest(
        `http://localhost/api/ledgers/${ledgerId}/invites/${inv2.invite.id}/revoke`,
        "POST",
        owner.cookie,
      ),
      env,
      { ledgerId, inviteId: inv2.invite.id },
    );
    expect(repeatRevoke.status).toBe(400);

    // Hard member removal removes row and bumps container updated_at
    const delRes = await callOnRequest(
      removeMember,
      bareRequest(
        `http://localhost/api/ledgers/${ledgerId}/members?user_id=${encodeURIComponent(editor.userId)}`,
        "DELETE",
        owner.cookie,
      ),
      env,
      { ledgerId },
    );
    expect(delRes.status).toBe(200);
    expect(await readJson<{ removed: string }>(delRes)).toMatchObject({
      removed: editor.userId,
    });

    const afterMembers = await readJson<{
      members: { user_id: string }[];
    }>(
      await callOnRequest(
        listMembers,
        bareRequest(
          `http://localhost/api/ledgers/${ledgerId}/members`,
          "GET",
          owner.cookie,
        ),
        env,
        { ledgerId },
      ),
    );
    expect(afterMembers.members.map((m) => m.user_id)).toEqual([owner.userId]);
  }, 60_000);
});
