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
import { onRequestGet as banksGet } from "./banks";
import { onRequestGet as categoriesGet } from "./categories";
import { onRequestGet as fundingGet } from "./funding";
import { onRequestPost as syncPost } from "./sync";
import { onRequestGet as tankTypesGet } from "./tank-types";

async function registerUser(env: WorkersTestEnv, email: string) {
  const res = await callOnRequest(
    register,
    jsonRequest("http://localhost/api/auth/register", "POST", {
      email,
      password: "password123",
      nickname: "Catalog",
    }),
    env,
  );
  expect(res.status).toBe(200);
  const cookie = cookieFromSetCookie(res.headers.get("Set-Cookie"));
  if (!cookie) throw new Error("expected Set-Cookie");
  return { cookie };
}

function personalChanges(
  env: WorkersTestEnv,
  cookie: string,
  changes: unknown,
) {
  return callOnRequest(
    syncPost,
    jsonRequest(
      "http://localhost/api/sync?scope=personal",
      "POST",
      { changes },
      cookie,
    ),
    env,
  );
}

const NOW = 1758700000000;

function seedFor(name: string) {
  return {
    banks: [
      {
        id: `bank_${name}`,
        name: `銀行 ${name}`,
        typical_statement_day: 15,
        updated_at: NOW,
        is_deleted: 0,
      },
      {
        id: `bank_${name}_gone`,
        name: `舊銀行 ${name}`,
        typical_statement_day: null,
        updated_at: NOW,
        is_deleted: 1,
      },
    ],
    fundingLocations: [
      {
        id: `fl_${name}`,
        name: `活存 ${name}`,
        kind: "bank_account",
        bank_id: `bank_${name}`,
        currency: "TWD",
        balance: 1250.5,
        card_last4: null,
        can_pay: 1,
        updated_at: NOW,
        is_deleted: 0,
      },
    ],
    groups: [
      { id: `g_${name}`, name: `群組 ${name}`, updated_at: NOW, is_deleted: 0 },
    ],
    categories: [
      {
        id: `cat_${name}`,
        group_id: `g_${name}`,
        name: `科目 ${name}`,
        type: "expense",
        updated_at: NOW,
        is_deleted: 0,
      },
    ],
    tankTypes: [
      {
        id: `tt_${name}`,
        name: `類型 ${name}`,
        classification: "liability",
        can_payoff: 1,
        can_use_for_investment: 0,
        updated_at: NOW,
        is_deleted: 0,
      },
    ],
  };
}

describe("personal catalog read routes", () => {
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

  it("rejects every route without a session", async () => {
    const routes = [
      [banksGet, "http://localhost/api/banks"],
      [fundingGet, "http://localhost/api/funding"],
      [categoriesGet, "http://localhost/api/categories"],
      [tankTypesGet, "http://localhost/api/tank-types"],
    ] as const;

    for (const [handler, url] of routes) {
      const res = await callOnRequest(handler, bareRequest(url), env);
      expect(res.status).toBe(401);
    }
  });

  it("returns sync-shaped envelopes including soft-deleted rows", async () => {
    const u1 = await registerUser(env, "catalog-u1@example.com");
    expect((await personalChanges(env, u1.cookie, seedFor("u1"))).status).toBe(
      200,
    );

    const banksRes = await callOnRequest(
      banksGet,
      bareRequest("http://localhost/api/banks", "GET", u1.cookie),
      env,
    );
    expect(banksRes.status).toBe(200);
    const banksBody = await readJson<{
      banks: Array<{
        id: string;
        name: string;
        typical_statement_day: number | null;
        updated_at: number;
        is_deleted: number;
        user_id?: string;
      }>;
    }>(banksRes);
    expect(Object.keys(banksBody)).toEqual(["banks"]);
    const active = banksBody.banks.find((b) => b.id === "bank_u1");
    expect(active).toEqual({
      id: "bank_u1",
      name: "銀行 u1",
      typical_statement_day: 15,
      updated_at: NOW,
      is_deleted: 0,
    });
    expect(
      banksBody.banks.find((b) => b.id === "bank_u1_gone")?.is_deleted,
    ).toBe(1);
    expect(active).not.toHaveProperty("user_id");

    const fundingRes = await callOnRequest(
      fundingGet,
      bareRequest("http://localhost/api/funding", "GET", u1.cookie),
      env,
    );
    const fundingBody = await readJson<{
      fundingLocations: Array<Record<string, unknown>>;
    }>(fundingRes);
    expect(Object.keys(fundingBody)).toEqual(["fundingLocations"]);
    expect(Object.keys(fundingBody.fundingLocations[0]).sort()).toEqual([
      "balance",
      "bank_id",
      "can_pay",
      "card_last4",
      "currency",
      "id",
      "is_deleted",
      "kind",
      "name",
      "updated_at",
    ]);
    // Sync push reconciles materialized balance from the ledger; with no txs
    // the stored balance snaps to 0 and updated_at advances.
    expect(fundingBody.fundingLocations[0]).toMatchObject({
      id: "fl_u1",
      name: "活存 u1",
      kind: "bank_account",
      bank_id: "bank_u1",
      currency: "TWD",
      balance: 0,
      card_last4: null,
      can_pay: 1,
      is_deleted: 0,
    });
    expect(fundingBody.fundingLocations[0].updated_at).toBeGreaterThanOrEqual(
      NOW,
    );

    const categoriesRes = await callOnRequest(
      categoriesGet,
      bareRequest("http://localhost/api/categories", "GET", u1.cookie),
      env,
    );
    const categoriesBody = await readJson<{
      groups: Array<{ id: string }>;
      categories: Array<{ id: string; group_id: string }>;
    }>(categoriesRes);
    expect(Object.keys(categoriesBody).sort()).toEqual([
      "categories",
      "groups",
    ]);
    expect(categoriesBody.groups.map((g) => g.id)).toContain("g_u1");
    expect(categoriesBody.categories.map((c) => c.id)).toContain("cat_u1");

    const tankTypesRes = await callOnRequest(
      tankTypesGet,
      bareRequest("http://localhost/api/tank-types", "GET", u1.cookie),
      env,
    );
    const tankTypesBody = await readJson<{
      tankTypes: Array<Record<string, unknown>>;
    }>(tankTypesRes);
    expect(Object.keys(tankTypesBody)).toEqual(["tankTypes"]);
    expect(tankTypesBody.tankTypes).toContainEqual({
      id: "tt_u1",
      name: "類型 u1",
      classification: "liability",
      can_payoff: 1,
      can_use_for_investment: 0,
      updated_at: NOW,
      is_deleted: 0,
    });
  });

  it("never leaks another user's catalog rows", async () => {
    const u1 = await registerUser(env, "catalog-iso-u1@example.com");
    const u2 = await registerUser(env, "catalog-iso-u2@example.com");
    await personalChanges(env, u1.cookie, seedFor("u1"));
    await personalChanges(env, u2.cookie, seedFor("u2"));

    const banksRes = await callOnRequest(
      banksGet,
      bareRequest("http://localhost/api/banks", "GET", u2.cookie),
      env,
    );
    const banks = await readJson<{ banks: Array<{ id: string }> }>(banksRes);
    expect(banks.banks.map((b) => b.id)).toContain("bank_u2");
    expect(banks.banks.map((b) => b.id)).not.toContain("bank_u1");

    const fundingRes = await callOnRequest(
      fundingGet,
      bareRequest("http://localhost/api/funding", "GET", u2.cookie),
      env,
    );
    const funding = await readJson<{
      fundingLocations: Array<{ id: string }>;
    }>(fundingRes);
    expect(funding.fundingLocations.map((f) => f.id)).toEqual(["fl_u2"]);

    const categoriesRes = await callOnRequest(
      categoriesGet,
      bareRequest("http://localhost/api/categories", "GET", u2.cookie),
      env,
    );
    const categories = await readJson<{
      groups: Array<{ id: string }>;
      categories: Array<{ id: string }>;
    }>(categoriesRes);
    expect(categories.groups.map((g) => g.id)).not.toContain("g_u1");
    expect(categories.categories.map((c) => c.id)).not.toContain("cat_u1");

    const tankTypesRes = await callOnRequest(
      tankTypesGet,
      bareRequest("http://localhost/api/tank-types", "GET", u2.cookie),
      env,
    );
    const tankTypes = await readJson<{ tankTypes: Array<{ id: string }> }>(
      tankTypesRes,
    );
    expect(tankTypes.tankTypes.map((t) => t.id)).not.toContain("tt_u1");
  });
});
