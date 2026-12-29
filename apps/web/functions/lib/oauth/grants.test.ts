/** @vitest-environment node */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  SCOPE_FINANCE_LEDGERS_READ,
  SCOPE_FINANCE_READ,
  SCOPE_FINANCE_TX_CREATE,
} from "#fn/oauth/scopes";
import {
  disposeWorkersTestPlatform,
  resetWorkersTestDb,
  startWorkersTestPlatform,
  type WorkersTestEnv,
} from "../../test/harness";
import { replaceGrantOnReconsent } from "./grants";
import { findValidAccessToken, insertClient, issueTokenPair } from "./store";

const NOW = 1_700_000_000_000;

describe("replaceGrantOnReconsent (union scope merge)", () => {
  let env: WorkersTestEnv;

  beforeAll(async () => {
    env = await startWorkersTestPlatform();
  });

  afterAll(async () => {
    await disposeWorkersTestPlatform();
  });

  beforeEach(async () => {
    await resetWorkersTestDb(env);
    await env.DB.prepare(
      "INSERT INTO users (id, email, nickname, email_verified, created_at) VALUES (?, ?, ?, 1, ?)",
    )
      .bind("u_1", "u1@t.example", "U1", NOW)
      .run();
  });

  it("unions existing active scopes with newly approved scopes, updates constraints, and revokes old tokens", async () => {
    const client = await insertClient(env.DB, {
      name: "Agent",
      redirect_uris: ["https://agent.example/cb"],
    });

    const g1 = await replaceGrantOnReconsent(env.DB, {
      userId: "u_1",
      clientId: client.client_id,
      scopes: [SCOPE_FINANCE_READ, SCOPE_FINANCE_LEDGERS_READ],
      resourceConstraints: { ledgerIds: ["l_1"] },
    });

    const tokens1 = await issueTokenPair(env.DB, {
      userId: "u_1",
      clientId: client.client_id,
      grantId: g1.id,
      scopes: g1.scopes,
      resource: "https://app.example/api/mcp",
    });

    expect(
      await findValidAccessToken(env.DB, tokens1.access_token),
    ).not.toBeNull();

    const g2 = await replaceGrantOnReconsent(env.DB, {
      userId: "u_1",
      clientId: client.client_id,
      scopes: [SCOPE_FINANCE_TX_CREATE],
      resourceConstraints: { fundingIds: ["f_1"] },
    });

    expect(g2.id).not.toBe(g1.id);
    const merged = new Set(g2.scopes.split(" "));
    expect(merged.has(SCOPE_FINANCE_READ)).toBe(true);
    expect(merged.has(SCOPE_FINANCE_LEDGERS_READ)).toBe(true);
    expect(merged.has(SCOPE_FINANCE_TX_CREATE)).toBe(true);
    expect(g2.resource_constraints).toBe(
      JSON.stringify({ fundingIds: ["f_1"] }),
    );
    expect(await findValidAccessToken(env.DB, tokens1.access_token)).toBeNull();
  });
});
