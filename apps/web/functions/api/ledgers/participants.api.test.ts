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
import { onRequestGet as syncGet, onRequestPost as syncPost } from "../sync";
import {
  onRequestPost as createParticipant,
  onRequestGet as listParticipants,
} from "./[ledgerId]/participants";
import {
  onRequestDelete as deleteParticipant,
  onRequestPatch as patchParticipant,
} from "./[ledgerId]/participants/[pid]";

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
  return { userId: body.user.id, cookie };
}

async function seedLedger(
  env: WorkersTestEnv,
  ownerId: string,
  ledgerId: string,
) {
  const now = Date.now();
  await env.DB.prepare(
    `INSERT INTO ledgers
       (user_id, id, name, start_date, end_date, note, status,
        sharing_paused, sharing_paused_at, updated_at, is_deleted)
     VALUES (?, ?, 'Test Ledger', '2026-01-01', NULL, NULL, 'open',
             0, NULL, ?, 0)`,
  )
    .bind(ownerId, ledgerId, now)
    .run();
  await env.DB.prepare(
    `INSERT INTO ledger_members (ledger_id, user_id, role, updated_at)
     VALUES (?, ?, 'owner', ?)`,
  )
    .bind(ledgerId, ownerId, now)
    .run();
}

describe("ledger participants API", () => {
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

  it("owner CRUD; non-owner 403; sync pull + guest split push", async () => {
    const owner = await registerUser(env, "owner-p@example.com", "Owner");
    const editor = await registerUser(env, "editor-p@example.com", "Editor");
    const ledgerId = "led-part-1";
    await seedLedger(env, owner.userId, ledgerId);

    // editor membership (not owner)
    await env.DB.prepare(
      `INSERT INTO ledger_members (ledger_id, user_id, role, updated_at)
       VALUES (?, ?, 'editor', ?)`,
    )
      .bind(ledgerId, editor.userId, Date.now())
      .run();

    const createForbidden = await callOnRequest(
      createParticipant,
      jsonRequest(
        `http://localhost/api/ledgers/${ledgerId}/participants`,
        "POST",
        { display_name: "訪客" },
        editor.cookie,
      ),
      env,
      { ledgerId },
    );
    expect(createForbidden.status).toBe(403);

    const created = await callOnRequest(
      createParticipant,
      jsonRequest(
        `http://localhost/api/ledgers/${ledgerId}/participants`,
        "POST",
        { display_name: "  訪客阿明  " },
        owner.cookie,
      ),
      env,
      { ledgerId },
    );
    expect(created.status).toBe(201);
    const createdBody = await readJson<{
      participant: { id: string; display_name: string };
    }>(created);
    expect(createdBody.participant.display_name).toBe("訪客阿明");
    const pid = createdBody.participant.id;
    expect(pid.startsWith("lp_")).toBe(true);

    const listed = await callOnRequest(
      listParticipants,
      bareRequest(
        `http://localhost/api/ledgers/${ledgerId}/participants`,
        "GET",
        editor.cookie,
      ),
      env,
      { ledgerId },
    );
    expect(listed.status).toBe(200);
    const listBody = await readJson<{ participants: { id: string }[] }>(listed);
    expect(listBody.participants.map((p) => p.id)).toContain(pid);

    const renamed = await callOnRequest(
      patchParticipant,
      jsonRequest(
        `http://localhost/api/ledgers/${ledgerId}/participants/${pid}`,
        "PATCH",
        { display_name: "阿明改名" },
        owner.cookie,
      ),
      env,
      { ledgerId, pid },
    );
    expect(renamed.status).toBe(200);

    const syncPull = await callOnRequest(
      syncGet,
      bareRequest(
        "http://localhost/api/sync?scope=ledgers&since=0",
        "GET",
        owner.cookie,
      ),
      env,
    );
    expect(syncPull.status).toBe(200);
    const pullBody = await readJson<{
      data: { ledgerParticipants: { id: string; display_name: string }[] };
    }>(syncPull);
    // 105＋113: participants omitted from sync pull; dedicated GET is truth
    expect(pullBody.data.ledgerParticipants).toBeUndefined();

    // Push expense with guest in cost_shares
    const pushRes = await callOnRequest(
      syncPost,
      jsonRequest(
        "http://localhost/api/sync?scope=ledgers",
        "POST",
        {
          lastSyncTime: 0,
          changes: {
            ledgerExpenses: [
              {
                id: "exp-guest-1",
                ledger_id: ledgerId,
                date: "2026-08-01",
                category_id: "cat1",
                entry_type: "expense",
                amount_twd: 100,
                amount_foreign: 0,
                foreign_currency: null,
                fee_twd: 0,
                description: null,
                payer: null,
                payer_user_id: owner.userId,
                pay_splits: [{ user_id: owner.userId, amount_twd: 100 }],
                cost_shares: [{ user_id: pid, amount_twd: 100 }],
                created_by: owner.userId,
                receipts: [],
                receipt_url: null,
                voice_note_url: null,
                source: "manual",
                settled_tx_id: null,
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
    expect(pushRes.status).toBe(200);
    const pushBody = await readJson<{
      rejected?: { id: string; reason: string }[];
    }>(pushRes);
    const rejectedExp = (pushBody.rejected || []).filter(
      (r) => r.id === "exp-guest-1",
    );
    expect(rejectedExp).toEqual([]);

    const del = await callOnRequest(
      deleteParticipant,
      bareRequest(
        `http://localhost/api/ledgers/${ledgerId}/participants/${pid}`,
        "DELETE",
        owner.cookie,
      ),
      env,
      { ledgerId, pid },
    );
    expect(del.status).toBe(200);

    const afterDel = await callOnRequest(
      listParticipants,
      bareRequest(
        `http://localhost/api/ledgers/${ledgerId}/participants`,
        "GET",
        owner.cookie,
      ),
      env,
      { ledgerId },
    );
    const afterBody = await readJson<{
      participants: { id: string; is_deleted?: number }[];
    }>(afterDel);
    const tombstone = afterBody.participants.find((p) => p.id === pid);
    expect(tombstone).toBeDefined();
    expect(tombstone?.is_deleted).toBe(1);
  }, 60_000);
});
