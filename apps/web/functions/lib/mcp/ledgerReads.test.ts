/** @vitest-environment node */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { OAuthGrantPrincipal } from "#fn/authz";
import {
  SCOPE_FINANCE_LEDGERS_READ,
  SCOPE_FINANCE_READ,
} from "#fn/oauth/scopes";
import {
  disposeWorkersTestPlatform,
  resetWorkersTestDb,
  startWorkersTestPlatform,
  type WorkersTestEnv,
} from "../../test/harness";
import { LEDGER_NOT_FOUND_MESSAGE } from "./ledgerAccess";
import {
  getLedgerSettlementView,
  listLedgerCategories,
  listLedgerExpenses,
  listLedgerParties,
  listSharedLedgers,
} from "./ledgerReads";
import { getPersonalSnapshot } from "./projections";
import { requiredScopeForTool } from "./server";

const NOW = 1_700_000_000_000;

async function user(db: D1Database, id: string, nickname = id) {
  await db
    .prepare(
      `INSERT INTO users (id, email, nickname, email_verified, created_at)
       VALUES (?, ?, ?, 1, ?)`,
    )
    .bind(id, `${id}@t.example`, nickname, NOW)
    .run();
}

describe("ledger reads", () => {
  let env: WorkersTestEnv;

  beforeAll(async () => {
    env = await startWorkersTestPlatform();
  });

  afterAll(async () => {
    await disposeWorkersTestPlatform();
  });

  beforeEach(async () => {
    await resetWorkersTestDb(env);
    await user(env.DB, "owner", "主人");
    await user(env.DB, "editor", "編輯");
    await user(env.DB, "outsider", "路人");
    await env.DB.prepare(
      `INSERT INTO ledgers (
        user_id, id, name, start_date, end_date, note, status,
        sharing_paused, sharing_paused_at, updated_at, is_deleted
      ) VALUES ('owner', 'L1', '旅遊', '2026-01-01', NULL, '北海道', 'settled', 1, NULL, ?, 0)`,
    )
      .bind(NOW)
      .run();
    await env.DB.prepare(
      `INSERT INTO ledger_members (ledger_id, user_id, role, updated_at)
       VALUES ('L1', 'editor', 'editor', ?)`,
    )
      .bind(NOW)
      .run();
    await env.DB.prepare(
      `INSERT INTO ledger_categories (user_id, ledger_id, id, name, updated_at, is_deleted)
       VALUES ('owner', 'L1', 'food', '餐', ?, 0),
              ('owner', 'L1', 'old', '舊', ?, 1)`,
    )
      .bind(NOW, NOW)
      .run();
    await env.DB.prepare(
      `INSERT INTO ledger_participants (ledger_id, id, display_name, linked_user_id, updated_at, is_deleted)
       VALUES ('L1', 'p1', '小明', NULL, ?, 0),
              ('L1', 'gone', '已刪', NULL, ?, 1)`,
    )
      .bind(NOW, NOW)
      .run();
  });

  it("lists the member ledger with closed status and boolean pause", async () => {
    const listed = await listSharedLedgers(env.DB, "editor");
    expect(listed.ok).toBe(true);
    if (!listed.ok) return;
    expect(listed.data).toEqual([
      {
        id: "L1",
        name: "旅遊",
        start_date: "2026-01-01",
        end_date: null,
        note: "北海道",
        status: "closed",
        sharing_paused: true,
        role: "editor",
      },
    ]);

    const categories = await listLedgerCategories(env.DB, "editor", "L1");
    expect(categories.ok).toBe(true);
    if (categories.ok)
      expect(categories.data).toEqual([{ id: "food", name: "餐" }]);

    const parties = await listLedgerParties(env.DB, "editor", "L1");
    expect(parties.ok).toBe(true);
    if (!parties.ok) return;
    expect(parties.data.members).toEqual([
      { user_id: "owner", role: "owner", nickname: "主人" },
      { user_id: "editor", role: "editor", nickname: "編輯" },
    ]);
    expect(parties.data.participants).toEqual([
      { id: "p1", display_name: "小明" },
    ]);
  });

  it("pages expenses, hides deleted rows, and settles like the product fixture", async () => {
    const pay = JSON.stringify([{ user_id: "a", amount_twd: 100 }]);
    const share = JSON.stringify([{ user_id: "b", amount_twd: 100 }]);
    for (let i = 0; i < 51; i++) {
      const id = `e${String(i).padStart(3, "0")}`;
      await env.DB.prepare(
        `INSERT INTO ledger_expenses (
          user_id, id, ledger_id, date, category_id, amount_twd, amount_foreign,
          foreign_currency, fee_twd, description, payer, payer_user_id, created_by,
          receipt_url, receipts_json, voice_note_url, source, settled_tx_id,
          entry_type, pay_splits_json, cost_shares_json, updated_at, is_deleted
        ) VALUES ('owner', ?, 'L1', '2026-02-01', 'food', 100, 0, NULL, 0, NULL, NULL, 'a', 'editor',
                  'http://secret', '[]', 'http://voice', 'manual', 'tx-secret',
                  'expense', ?, ?, ?, 0)`,
      )
        .bind(id, pay, share, NOW + i)
        .run();
    }
    await env.DB.prepare(
      `INSERT INTO ledger_expenses (
        user_id, id, ledger_id, date, category_id, amount_twd, amount_foreign,
        foreign_currency, fee_twd, description, payer, payer_user_id, created_by,
        receipt_url, receipts_json, voice_note_url, source, settled_tx_id,
        entry_type, pay_splits_json, cost_shares_json, updated_at, is_deleted
      ) VALUES
        ('owner', 'gone', 'L1', '2026-03-01', 'food', 9, 0, NULL, 0, '刪', NULL, 'a', 'editor', NULL, NULL, NULL, 'manual', NULL, 'expense', ?, ?, ?, 1),
        ('owner', 'income', 'L1', '2026-02-02', 'food', 50, 0, NULL, 0, NULL, NULL, 'a', 'editor', NULL, NULL, NULL, 'manual', NULL, 'income', ?, NULL, ?, 0),
        ('owner', 'legacy', 'L1', '2026-02-03', 'food', 400, 0, NULL, 0, NULL, NULL, 'a', 'editor', NULL, NULL, NULL, 'manual', NULL, 'expense', ?, NULL, ?, 0)`,
    )
      .bind(pay, share, NOW, pay, NOW, pay, NOW)
      .run();

    const first = await listLedgerExpenses(env.DB, "editor", "L1");
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(first.data.expenses).toHaveLength(50);
    expect(first.data.expenses.some((row) => row.id === "gone")).toBe(false);
    expect(first.data.expenses[0]?.id).toBe("legacy");
    expect(first.data.expenses[0]).not.toHaveProperty("receipt_url");
    expect(first.data.expenses[0]).not.toHaveProperty("voice_note_url");
    expect(first.data.next_cursor).toBeTruthy();

    const second = await listLedgerExpenses(env.DB, "editor", "L1", {
      cursor: first.data.next_cursor,
    });
    expect(second.ok).toBe(true);
    if (!second.ok) return;
    expect(second.data.expenses.map((row) => row.id)).not.toContain("gone");
    expect(second.data.next_cursor).toBeUndefined();
    const ids = [...first.data.expenses, ...second.data.expenses].map(
      (row) => row.id,
    );
    expect(ids).toHaveLength(53);
    expect(new Set(ids).size).toBe(53);

    const settlement = await getLedgerSettlementView(env.DB, "editor", "L1");
    expect(settlement.ok).toBe(true);
    if (!settlement.ok) return;
    expect(settlement.data.rows).toEqual([
      { user_id: "a", paid: 5100, share: 0, net: 5100 },
      { user_id: "b", paid: 0, share: 5100, net: -5100 },
    ]);
    expect(settlement.data.skipped_legacy_count).toBe(1);
    expect(settlement.data.expense_count).toBe(51);
  });

  it("returns the same not-found error to an outsider and a missing id", async () => {
    const outsider = await listLedgerExpenses(env.DB, "outsider", "L1");
    const missing = await getLedgerSettlementView(env.DB, "editor", "missing");
    const categories = await listLedgerCategories(env.DB, "outsider", "L1");
    for (const result of [outsider, missing, categories]) {
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.message).toBe(LEDGER_NOT_FOUND_MESSAGE);
    }
    const before = await env.DB.prepare(
      "SELECT COUNT(*) AS c FROM ledger_members",
    ).first<{ c: number }>();
    await listLedgerParties(env.DB, "outsider", "L1");
    const after = await env.DB.prepare(
      "SELECT COUNT(*) AS c FROM ledger_members",
    ).first<{ c: number }>();
    expect(after?.c).toBe(before?.c);
  });

  it("keeps the personal snapshot free of shared ledgers for a personal-only scope", async () => {
    expect(requiredScopeForTool("get_personal_snapshot")).toBe(
      SCOPE_FINANCE_READ,
    );
    expect(requiredScopeForTool("get_personal_transaction")).toBe(
      SCOPE_FINANCE_READ,
    );
    expect(requiredScopeForTool("list_shared_ledgers")).toBe(
      SCOPE_FINANCE_LEDGERS_READ,
    );
    expect(requiredScopeForTool("list_shared_ledgers")).not.toBe(
      SCOPE_FINANCE_READ,
    );

    const snap = await getPersonalSnapshot(env.DB, "editor", NOW);
    expect(snap.net_worth_twd).toBe(0);
    expect(snap.recent_transactions).toEqual([]);
    expect(JSON.stringify(snap)).not.toContain("L1");
    expect(JSON.stringify(snap)).not.toContain("旅遊");
  });

  it("filters listSharedLedgers by oauth_grant resourceConstraints.ledgerIds", async () => {
    await env.DB.prepare(
      `INSERT INTO ledgers (
        user_id, id, name, start_date, end_date, note, status,
        sharing_paused, sharing_paused_at, updated_at, is_deleted
      ) VALUES ('owner', 'L2', '隱藏', '2026-02-01', NULL, NULL, 'open', 0, NULL, ?, 0)`,
    )
      .bind(NOW)
      .run();
    await env.DB.prepare(
      `INSERT INTO ledger_members (ledger_id, user_id, role, updated_at)
       VALUES ('L2', 'editor', 'editor', ?)`,
    )
      .bind(NOW)
      .run();

    const grant: OAuthGrantPrincipal = {
      kind: "oauth_grant",
      userId: "editor",
      clientId: "c1",
      grantId: "g1",
      scopes: [SCOPE_FINANCE_LEDGERS_READ],
      resource: null,
      resourceConstraints: { ledgerIds: ["L1"] },
    };

    const res = await listSharedLedgers(env.DB, grant);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.map((l) => l.id)).toEqual(["L1"]);
    }
  });
});
