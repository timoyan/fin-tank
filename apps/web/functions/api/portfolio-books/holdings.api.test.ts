/** @vitest-environment node */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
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
import { onRequestPost as register } from "../auth/register";
import { onRequestPost as acceptInvite } from "../portfolio-invites/accept";
import { onRequestPost as syncPost } from "../sync";
import { onRequestGet as holdingsGet } from "./[bookId]/holdings";
import { onRequestPost as createInvite } from "./[bookId]/invites";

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

describe("Workers API portfolio book holdings (174)", () => {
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

  it("enforces member authz on GET /holdings and role/paused/closed guards on sync push", async () => {
    const owner = await registerUser(env, "h-owner@example.com", "Owner");
    const editor = await registerUser(env, "h-editor@example.com", "Editor");
    const viewer = await registerUser(env, "h-viewer@example.com", "Viewer");
    const outsider = await registerUser(env, "h-out@example.com", "Outsider");
    const bookId = "pbook_holdings_174";
    const now = Date.now();

    // Owner creates book + instrument + position + trade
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
                name: "共同持股簿",
                currency: "TWD",
                status: "open",
                sharing_paused: 0,
                updated_at: now,
                is_deleted: 0,
              },
            ],
            portfolioInstruments: [
              {
                id: "pinstr-0050",
                book_id: bookId,
                symbol: "0050",
                name: "元大台灣50",
                currency: "TWD",
                asset_class: "etf",
                last_price: 200,
                last_price_at: now,
                data_source_provider: "tw_stock",
                data_source_code: "0050",
                last_synced_nav_date: "2027-01-02",
                updated_at: now,
                is_deleted: 0,
              },
            ],
            portfolioPositions: [
              {
                id: "ppos-pinstr-0050",
                book_id: bookId,
                instrument_id: "pinstr-0050",
                quantity: 100,
                cost_basis: 18000,
                updated_at: now,
                is_deleted: 0,
              },
            ],
            portfolioTrades: [
              {
                id: "ptrade-1",
                book_id: bookId,
                instrument_id: "pinstr-0050",
                kind: "buy",
                date: "2027-01-02",
                quantity: 100,
                unit_price: 180,
                amount: 18000,
                fee: 0,
                realized_pnl: null,
                currency: "TWD",
                note: "Initial buy",
                created_by: owner.userId,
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
    const createBody = await readJson<{
      processed_count: number;
      rejected: unknown[];
    }>(createRes);
    expect(createBody.processed_count).toBe(4);
    expect(createBody.rejected).toEqual([]);

    // Invite editor & viewer
    const invEdRes = await callOnRequest(
      createInvite,
      jsonRequest(
        `http://localhost/api/portfolio-books/${bookId}/invites`,
        "POST",
        { role: "editor" },
        owner.cookie,
      ),
      env,
      { bookId },
    );
    expect(invEdRes.status).toBe(200);
    const invEd = await readJson<{ token: string }>(invEdRes);
    const accEd = await callOnRequest(
      acceptInvite,
      jsonRequest(
        "http://localhost/api/portfolio-invites/accept",
        "POST",
        { token: invEd.token },
        editor.cookie,
      ),
      env,
    );
    expect(accEd.status).toBe(200);

    const invVwRes = await callOnRequest(
      createInvite,
      jsonRequest(
        `http://localhost/api/portfolio-books/${bookId}/invites`,
        "POST",
        { role: "viewer" },
        owner.cookie,
      ),
      env,
      { bookId },
    );
    expect(invVwRes.status).toBe(200);
    const invVw = await readJson<{ token: string }>(invVwRes);
    const accVw = await callOnRequest(
      acceptInvite,
      jsonRequest(
        "http://localhost/api/portfolio-invites/accept",
        "POST",
        { token: invVw.token },
        viewer.cookie,
      ),
      env,
    );
    expect(accVw.status).toBe(200);

    // GET /holdings: member 200, outsider 403, missing 404
    const ownerGet = await callOnRequest(
      holdingsGet,
      new Request(`http://localhost/api/portfolio-books/${bookId}/holdings`, {
        headers: { Cookie: owner.cookie },
      }),
      env,
      { bookId },
    );
    expect(ownerGet.status).toBe(200);
    const hBody = await readJson<{
      instruments: Array<{ id: string }>;
      positions: Array<{ quantity: number }>;
      trades: Array<{ id: string }>;
    }>(ownerGet);
    expect(hBody.instruments).toHaveLength(1);
    expect(hBody.positions[0]?.quantity).toBe(100);
    expect(hBody.trades).toHaveLength(1);

    const viewerGet = await callOnRequest(
      holdingsGet,
      new Request(`http://localhost/api/portfolio-books/${bookId}/holdings`, {
        headers: { Cookie: viewer.cookie },
      }),
      env,
      { bookId },
    );
    expect(viewerGet.status).toBe(200);

    const outsiderGet = await callOnRequest(
      holdingsGet,
      new Request(`http://localhost/api/portfolio-books/${bookId}/holdings`, {
        headers: { Cookie: outsider.cookie },
      }),
      env,
      { bookId },
    );
    expect(outsiderGet.status).toBe(403);

    const missingGet = await callOnRequest(
      holdingsGet,
      new Request(
        "http://localhost/api/portfolio-books/nonexistent_book/holdings",
        { headers: { Cookie: owner.cookie } },
      ),
      env,
      { bookId: "nonexistent_book" },
    );
    expect(missingGet.status).toBe(404);

    // Viewer push rejected
    const viewerPush = await callOnRequest(
      syncPost,
      jsonRequest(
        "http://localhost/api/sync?scope=ledgers",
        "POST",
        {
          changes: {
            portfolioTrades: [
              {
                id: "ptrade-vw",
                book_id: bookId,
                instrument_id: "pinstr-0050",
                kind: "buy",
                date: "2027-01-03",
                quantity: 10,
                unit_price: 200,
                amount: 2000,
                fee: 0,
                realized_pnl: null,
                currency: "TWD",
                updated_at: now + 100,
                is_deleted: 0,
              },
            ],
          },
        },
        viewer.cookie,
      ),
      env,
    );
    expect(viewerPush.status).toBe(200);
    const vwBody = await readJson<{
      processed_count: number;
      rejected: Array<{ entity: string; id: string }>;
    }>(viewerPush);
    expect(vwBody.processed_count).toBe(0);
    const afterVwGet = await callOnRequest(
      holdingsGet,
      new Request(`http://localhost/api/portfolio-books/${bookId}/holdings`, {
        headers: { Cookie: owner.cookie },
      }),
      env,
      { bookId },
    );
    const afterVwBody = await readJson<{ trades: Array<{ id: string }> }>(
      afterVwGet,
    );
    expect(afterVwBody.trades.some((t) => t.id === "ptrade-vw")).toBe(false);

    // Editor push succeeds
    const editorPush = await callOnRequest(
      syncPost,
      jsonRequest(
        "http://localhost/api/sync?scope=ledgers",
        "POST",
        {
          changes: {
            portfolioTrades: [
              {
                id: "ptrade-ed",
                book_id: bookId,
                instrument_id: "pinstr-0050",
                kind: "buy",
                date: "2027-01-03",
                quantity: 50,
                unit_price: 200,
                amount: 10000,
                fee: 0,
                realized_pnl: null,
                currency: "TWD",
                updated_at: now + 200,
                is_deleted: 0,
              },
            ],
          },
        },
        editor.cookie,
      ),
      env,
    );
    expect(editorPush.status).toBe(200);
    const edBody = await readJson<{
      processed_count: number;
      rejected: unknown[];
    }>(editorPush);
    expect(edBody.processed_count).toBe(1);
    expect(edBody.rejected).toEqual([]);

    // Owner pauses sharing -> editor write rejected
    const pauseAt = Date.now() + 1000;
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
                name: "共同持股簿",
                currency: "TWD",
                status: "open",
                sharing_paused: 1,
                sharing_paused_at: pauseAt,
                updated_at: pauseAt,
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

    const pausedEdPush = await callOnRequest(
      syncPost,
      jsonRequest(
        "http://localhost/api/sync?scope=ledgers",
        "POST",
        {
          changes: {
            portfolioTrades: [
              {
                id: "ptrade-ed-paused",
                book_id: bookId,
                instrument_id: "pinstr-0050",
                kind: "buy",
                date: "2027-01-04",
                quantity: 10,
                unit_price: 200,
                amount: 2000,
                fee: 0,
                realized_pnl: null,
                currency: "TWD",
                updated_at: pauseAt + 100,
                is_deleted: 0,
              },
            ],
          },
        },
        editor.cookie,
      ),
      env,
    );
    expect(pausedEdPush.status).toBe(200);
    const pausedBody = await readJson<{
      processed_count: number;
      rejected: Array<{ id: string; reason: string }>;
    }>(pausedEdPush);
    expect(pausedBody.processed_count).toBe(0);
    expect(
      pausedBody.rejected.some(
        (r) => r.id === "ptrade-ed-paused" && /paused/i.test(r.reason),
      ),
    ).toBe(true);

    // Owner closes book -> even owner trade write rejected
    const closeAt = pauseAt + 500;
    const closeRes = await callOnRequest(
      syncPost,
      jsonRequest(
        "http://localhost/api/sync?scope=ledgers",
        "POST",
        {
          changes: {
            portfolioBooks: [
              {
                id: bookId,
                name: "共同持股簿",
                currency: "TWD",
                status: "closed",
                sharing_paused: 0,
                sharing_paused_at: null,
                updated_at: closeAt,
                is_deleted: 0,
              },
            ],
          },
        },
        owner.cookie,
      ),
      env,
    );
    expect(closeRes.status).toBe(200);

    const closedOwnerPush = await callOnRequest(
      syncPost,
      jsonRequest(
        "http://localhost/api/sync?scope=ledgers",
        "POST",
        {
          changes: {
            portfolioTrades: [
              {
                id: "ptrade-owner-closed",
                book_id: bookId,
                instrument_id: "pinstr-0050",
                kind: "buy",
                date: "2027-01-05",
                quantity: 10,
                unit_price: 200,
                amount: 2000,
                fee: 0,
                realized_pnl: null,
                currency: "TWD",
                updated_at: closeAt + 100,
                is_deleted: 0,
              },
            ],
          },
        },
        owner.cookie,
      ),
      env,
    );
    expect(closedOwnerPush.status).toBe(200);
    const closedBody = await readJson<{
      processed_count: number;
      rejected: Array<{ id: string; reason: string }>;
    }>(closedOwnerPush);
    expect(closedBody.processed_count).toBe(0);
    expect(
      closedBody.rejected.some(
        (r) => r.id === "ptrade-owner-closed" && /closed/i.test(r.reason),
      ),
    ).toBe(true);
  });
});
