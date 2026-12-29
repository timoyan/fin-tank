/**
 * MCP reads for shared ledgers. Personal snapshot stays in projections.ts.
 */

import { authorize, type OAuthGrantPrincipal } from "#fn/authz";
import {
  hydrateSplits,
  type MoneySplit,
  primaryPayerUserId,
} from "#fn/ledgerSplits";
import { type LedgerRole, normalizeLedgerStatus } from "#fn/ledgers";
import { resolveLedgerAccess } from "#fn/mcp/ledgerAccess";
import {
  type LedgerBookTotals,
  type LedgerSettlementResult,
  ledgerBookTotals,
  ledgerSettlement,
} from "#fn/mcp/ledgerSettlement";
import type { McpToolResult } from "#fn/mcp/types";
import { decodeExpenseCursor, encodeExpenseCursor } from "#fn/sharedReads";

export const LEDGER_EXPENSE_LIMIT_DEFAULT = 50;
export const LEDGER_EXPENSE_LIMIT_MAX = 100;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export type McpSharedLedger = {
  id: string;
  name: string;
  start_date: string;
  end_date: string | null;
  note: string | null;
  status: "open" | "closed";
  sharing_paused: boolean;
  role: LedgerRole;
};

export type McpLedgerCategory = { id: string; name: string };

export type McpLedgerMember = {
  user_id: string;
  role: LedgerRole;
  nickname: string | null;
};

export type McpLedgerParticipant = { id: string; display_name: string };

export type McpLedgerParties = {
  members: McpLedgerMember[];
  participants: McpLedgerParticipant[];
};

export type McpLedgerExpense = {
  id: string;
  date: string;
  entry_type: "expense" | "income";
  amount_twd: number;
  amount_foreign: number;
  foreign_currency: string | null;
  fee_twd: number;
  category_id: string;
  description: string | null;
  pay_splits: MoneySplit[];
  cost_shares: MoneySplit[];
  payer_user_id: string | null;
};

export type McpLedgerExpensePage = {
  expenses: McpLedgerExpense[];
  next_cursor?: string;
};

type LedgerListRow = {
  id: string;
  name: string;
  start_date: string;
  end_date: string | null;
  note: string | null;
  status: string | null;
  sharing_paused: number | null;
  allow_mcp_access: number | null;
  owner_user_id: string;
  member_role: string | null;
};

function asRole(role: string | null, isOwner: boolean): LedgerRole | null {
  if (role === "owner" || role === "editor" || role === "viewer") return role;
  if (isOwner) return "owner";
  return null;
}

function nullableText(value: unknown): string | null {
  if (value == null) return null;
  const text = String(value);
  return text === "" ? null : text;
}

export function clampLedgerExpenseLimit(raw: number | undefined): number {
  if (raw == null || !Number.isFinite(raw)) return LEDGER_EXPENSE_LIMIT_DEFAULT;
  return Math.min(LEDGER_EXPENSE_LIMIT_MAX, Math.max(1, Math.trunc(raw)));
}

export async function listSharedLedgers(
  db: D1Database,
  userIdOrPrincipal: string | OAuthGrantPrincipal,
): Promise<McpToolResult<McpSharedLedger[]>> {
  const userId =
    typeof userIdOrPrincipal === "string"
      ? userIdOrPrincipal
      : userIdOrPrincipal.userId;
  const { results } = await db
    .prepare(
      `SELECT l.id AS id, l.name AS name, l.start_date AS start_date,
              l.end_date AS end_date, l.note AS note, l.status AS status,
              l.sharing_paused AS sharing_paused,
              l.allow_mcp_access AS allow_mcp_access,
              l.user_id AS owner_user_id,
              m.role AS member_role
         FROM ledgers l
         LEFT JOIN ledger_members m
           ON m.ledger_id = l.id AND m.user_id = ?
        WHERE l.is_deleted = 0
          AND (l.user_id = ? OR m.user_id IS NOT NULL)
        ORDER BY l.start_date DESC, l.id`,
    )
    .bind(userId, userId)
    .all<LedgerListRow>();

  const ledgers: McpSharedLedger[] = [];
  for (const row of results || []) {
    const isOwner = row.owner_user_id === userId;
    const role = asRole(row.member_role, isOwner);
    if (!role) continue;
    if (typeof userIdOrPrincipal !== "string") {
      const decision = authorize(userIdOrPrincipal, "ledger.read", {
        kind: "shared_container",
        containerKind: "ledger",
        containerId: row.id,
        role,
        status: row.status,
        sharingPaused: row.sharing_paused,
        allowExternalAgent: row.allow_mcp_access !== 0,
      });
      if (!decision.allow) continue;
    }
    ledgers.push({
      id: row.id,
      name: row.name,
      start_date: row.start_date,
      end_date: nullableText(row.end_date),
      note: nullableText(row.note),
      status: normalizeLedgerStatus(row.status),
      sharing_paused: row.sharing_paused === 1,
      role,
    });
  }
  return { ok: true, data: ledgers };
}

export async function listLedgerCategories(
  db: D1Database,
  userIdOrPrincipal: string | OAuthGrantPrincipal,
  ledgerId: string,
): Promise<McpToolResult<McpLedgerCategory[]>> {
  const access = await resolveLedgerAccess(db, ledgerId, userIdOrPrincipal);
  if (!access.ok) return access;
  const { results } = await db
    .prepare(
      `SELECT id, name
         FROM ledger_categories
        WHERE ledger_id = ? AND is_deleted = 0
        ORDER BY name COLLATE NOCASE, id`,
    )
    .bind(access.data.ledger.id)
    .all<{ id: string; name: string }>();
  return {
    ok: true,
    data: (results || []).map((row) => ({ id: row.id, name: row.name })),
  };
}

export async function listLedgerParties(
  db: D1Database,
  userIdOrPrincipal: string | OAuthGrantPrincipal,
  ledgerId: string,
): Promise<McpToolResult<McpLedgerParties>> {
  const access = await resolveLedgerAccess(db, ledgerId, userIdOrPrincipal);
  if (!access.ok) return access;
  const id = access.data.ledger.id;

  const membersResult = await db
    .prepare(
      `SELECT m.user_id AS user_id, m.role AS role, u.nickname AS nickname
         FROM ledger_members m
         LEFT JOIN users u ON u.id = m.user_id
        WHERE m.ledger_id = ?
        ORDER BY CASE m.role WHEN 'owner' THEN 0 WHEN 'editor' THEN 1 ELSE 2 END,
                 u.nickname COLLATE NOCASE, m.user_id`,
    )
    .bind(id)
    .all<{ user_id: string; role: string; nickname: string | null }>();

  const members: McpLedgerMember[] = [];
  const seen = new Set<string>();
  for (const row of membersResult.results || []) {
    const role = asRole(row.role, false);
    if (!role) continue;
    seen.add(row.user_id);
    members.push({
      user_id: row.user_id,
      role,
      nickname: nullableText(row.nickname),
    });
  }

  if (!seen.has(access.data.ledger.user_id)) {
    const owner = await db
      .prepare("SELECT nickname FROM users WHERE id = ?")
      .bind(access.data.ledger.user_id)
      .first<{ nickname: string | null }>();
    members.unshift({
      user_id: access.data.ledger.user_id,
      role: "owner",
      nickname: nullableText(owner?.nickname),
    });
  }

  const participantsResult = await db
    .prepare(
      `SELECT id, display_name
         FROM ledger_participants
        WHERE ledger_id = ? AND is_deleted = 0
        ORDER BY display_name COLLATE NOCASE, id`,
    )
    .bind(id)
    .all<{ id: string; display_name: string }>();

  return {
    ok: true,
    data: {
      members,
      participants: (participantsResult.results || []).map((row) => ({
        id: row.id,
        display_name: row.display_name,
      })),
    },
  };
}

export type ListLedgerExpensesInput = {
  from?: string;
  to?: string;
  limit?: number;
  cursor?: string;
};

type ExpenseRow = {
  id: string;
  date: string;
  entry_type: string | null;
  amount_twd: number;
  amount_foreign: number;
  foreign_currency: string | null;
  fee_twd: number;
  category_id: string;
  description: string | null;
  payer_user_id: string | null;
  pay_splits_json: string | null;
  cost_shares_json: string | null;
};

function toExpense(row: ExpenseRow): McpLedgerExpense {
  const { entryType, pay, shares } = hydrateSplits(row);
  const legacyPayer = nullableText(row.payer_user_id);
  return {
    id: row.id,
    date: row.date,
    entry_type: entryType,
    amount_twd: Number(row.amount_twd) || 0,
    amount_foreign: Number(row.amount_foreign) || 0,
    foreign_currency: nullableText(row.foreign_currency),
    fee_twd: entryType === "income" ? 0 : Number(row.fee_twd) || 0,
    category_id: row.category_id,
    description: nullableText(row.description),
    pay_splits: pay,
    cost_shares: shares,
    payer_user_id: primaryPayerUserId(pay) || legacyPayer,
  };
}

export async function listLedgerExpenses(
  db: D1Database,
  userIdOrPrincipal: string | OAuthGrantPrincipal,
  ledgerId: string,
  input: ListLedgerExpensesInput = {},
): Promise<McpToolResult<McpLedgerExpensePage>> {
  const access = await resolveLedgerAccess(db, ledgerId, userIdOrPrincipal);
  if (!access.ok) return access;

  const from = input.from?.trim() || "";
  const to = input.to?.trim() || "";
  if (from && !DATE_RE.test(from)) {
    return {
      ok: false,
      code: "invalid_input",
      message: "from 須為 YYYY-MM-DD",
    };
  }
  if (to && !DATE_RE.test(to)) {
    return { ok: false, code: "invalid_input", message: "to 須為 YYYY-MM-DD" };
  }
  if (from && to && from > to) {
    return { ok: false, code: "invalid_input", message: "from 不可晚於 to" };
  }

  let cursor: { d: string; id: string } | null = null;
  if (input.cursor?.trim()) {
    const decoded = decodeExpenseCursor(input.cursor.trim());
    if (!decoded) {
      return { ok: false, code: "invalid_input", message: "cursor 無效" };
    }
    cursor = decoded;
  }

  const limit = clampLedgerExpenseLimit(input.limit);
  const clauses = ["ledger_id = ?", "is_deleted = 0"];
  const params: unknown[] = [access.data.ledger.id];
  if (from) {
    clauses.push("date >= ?");
    params.push(from);
  }
  if (to) {
    clauses.push("date <= ?");
    params.push(to);
  }
  if (cursor) {
    clauses.push("(date < ? OR (date = ? AND id < ?))");
    params.push(cursor.d, cursor.d, cursor.id);
  }

  const { results } = await db
    .prepare(
      `SELECT id, date, entry_type, amount_twd, amount_foreign, foreign_currency,
              fee_twd, category_id, description, payer_user_id,
              pay_splits_json, cost_shares_json
         FROM ledger_expenses
        WHERE ${clauses.join(" AND ")}
        ORDER BY date DESC, id DESC
        LIMIT ?`,
    )
    .bind(...params, limit + 1)
    .all<ExpenseRow>();

  const rows = results || [];
  const hasMore = rows.length > limit;
  const expenses = rows.slice(0, limit).map(toExpense);
  const last = expenses[expenses.length - 1];
  if (!hasMore || !last) return { ok: true, data: { expenses } };
  return {
    ok: true,
    data: {
      expenses,
      next_cursor: encodeExpenseCursor({ v: 1, d: last.date, id: last.id }),
    },
  };
}

export async function getLedgerSettlementView(
  db: D1Database,
  userIdOrPrincipal: string | OAuthGrantPrincipal,
  ledgerId: string,
): Promise<McpToolResult<LedgerSettlementResult & { book: LedgerBookTotals }>> {
  const access = await resolveLedgerAccess(db, ledgerId, userIdOrPrincipal);
  if (!access.ok) return access;
  const { results } = await db
    .prepare(
      `SELECT ledger_id, entry_type, is_deleted, amount_twd, fee_twd,
              payer_user_id, pay_splits_json, cost_shares_json
         FROM ledger_expenses
        WHERE ledger_id = ? AND is_deleted = 0`,
    )
    .bind(access.data.ledger.id)
    .all<{
      ledger_id: string;
      entry_type: string | null;
      is_deleted: number;
      amount_twd: number | null;
      fee_twd: number | null;
      payer_user_id: string | null;
      pay_splits_json: string | null;
      cost_shares_json: string | null;
    }>();
  const rows = results || [];
  return {
    ok: true,
    data: {
      ...ledgerSettlement(rows, access.data.ledger.id),
      book: ledgerBookTotals(rows, access.data.ledger.id),
    },
  };
}
