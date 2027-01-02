import type {
  SyncInvalidateDomain,
  SyncInvalidateProbe,
  SyncInvalidateScope,
} from "#fn/syncInvalidate";

async function maxUpdatedAt(
  db: D1Database,
  sql: string,
  params: unknown[],
): Promise<number | null> {
  const row = await db
    .prepare(sql)
    .bind(...params)
    .first<{ m: number | null }>();
  const m = row?.m;
  return typeof m === "number" && Number.isFinite(m) ? m : null;
}

function pushMax(
  probes: SyncInvalidateProbe[],
  domain: SyncInvalidateDomain,
  maxUpdatedAt: number | null,
) {
  probes.push({ domain, maxUpdatedAt });
}

function domainMax(
  probes: SyncInvalidateProbe[],
  domain: SyncInvalidateDomain,
): number | null {
  let best: number | null = null;
  for (const p of probes) {
    if (p.domain !== domain || p.maxUpdatedAt == null) continue;
    if (best == null || p.maxUpdatedAt > best) best = p.maxUpdatedAt;
  }
  return best;
}

/**
 * High-water probes for covered tables (P4＋105＋114). Soft-deleted／updated
 * member＆participant rows are probed so omit-from-pull still refreshes RQ.
 * Hard member deletes should bump the container `updated_at` (see members DELETE).
 */
export async function probeCoveredInvalidate(opts: {
  db: D1Database;
  userId: string;
  since: number;
  scope: SyncInvalidateScope;
  ledgerIds: string[];
  bookIds: string[];
}): Promise<SyncInvalidateProbe[]> {
  const { db, userId, since, scope, ledgerIds, bookIds } = opts;
  const probes: SyncInvalidateProbe[] = [];
  const wantPersonal = scope === "personal" || scope === "all";
  const wantLedgers = scope === "ledgers" || scope === "all";

  if (wantPersonal) {
    const personalChecks: Array<{
      domain: SyncInvalidateDomain;
      sql: string;
      params: unknown[];
    }> = [
      {
        domain: "funding",
        sql: "SELECT MAX(updated_at) AS m FROM banks WHERE user_id = ? AND updated_at > ?",
        params: [userId, since],
      },
      {
        domain: "funding",
        sql: "SELECT MAX(updated_at) AS m FROM funding_locations WHERE user_id = ? AND updated_at > ?",
        params: [userId, since],
      },
      {
        domain: "funding",
        sql: "SELECT MAX(updated_at) AS m FROM tank_types WHERE user_id = ? AND updated_at > ?",
        params: [userId, since],
      },
      {
        domain: "categories",
        sql: "SELECT MAX(updated_at) AS m FROM category_groups WHERE user_id = ? AND updated_at > ?",
        params: [userId, since],
      },
      {
        domain: "categories",
        sql: "SELECT MAX(updated_at) AS m FROM categories WHERE user_id = ? AND updated_at > ?",
        params: [userId, since],
      },
      {
        domain: "categories",
        sql: "SELECT MAX(updated_at) AS m FROM ledger_category_templates WHERE user_id = ? AND updated_at > ?",
        params: [userId, since],
      },
      {
        domain: "instruments",
        sql: "SELECT MAX(updated_at) AS m FROM instruments WHERE user_id = ? AND updated_at > ?",
        params: [userId, since],
      },
      {
        domain: "instruments",
        sql: "SELECT MAX(updated_at) AS m FROM positions WHERE user_id = ? AND updated_at > ?",
        params: [userId, since],
      },
      {
        domain: "schedules",
        sql: "SELECT MAX(updated_at) AS m FROM schedules WHERE user_id = ? AND updated_at > ?",
        params: [userId, since],
      },
      {
        domain: "loans",
        sql: "SELECT MAX(updated_at) AS m FROM loans WHERE user_id = ? AND updated_at > ?",
        params: [userId, since],
      },
      {
        domain: "loans",
        sql: "SELECT MAX(updated_at) AS m FROM loan_rate_periods WHERE user_id = ? AND updated_at > ?",
        params: [userId, since],
      },
      {
        domain: "billPayments",
        sql: "SELECT MAX(updated_at) AS m FROM bank_bill_payments WHERE user_id = ? AND updated_at > ?",
        params: [userId, since],
      },
      {
        domain: "retirement",
        sql: "SELECT MAX(updated_at) AS m FROM retirement_plans WHERE user_id = ? AND updated_at > ?",
        params: [userId, since],
      },
      {
        domain: "retirement",
        sql: "SELECT MAX(updated_at) AS m FROM retirement_external_assets WHERE user_id = ? AND updated_at > ?",
        params: [userId, since],
      },
      {
        domain: "retirement",
        sql: "SELECT MAX(updated_at) AS m FROM retirement_cashflow_events WHERE user_id = ? AND updated_at > ?",
        params: [userId, since],
      },
      {
        domain: "transactions",
        sql: "SELECT MAX(updated_at) AS m FROM transactions WHERE user_id = ? AND updated_at > ?",
        params: [userId, since],
      },
      {
        domain: "stats",
        sql: "SELECT MAX(updated_at) AS m FROM transactions WHERE user_id = ? AND updated_at > ?",
        params: [userId, since],
      },
    ];
    for (const c of personalChecks) {
      pushMax(probes, c.domain, await maxUpdatedAt(db, c.sql, c.params));
    }
  }

  if (wantLedgers) {
    const inList = (ids: string[]) => ids.map(() => "?").join(", ");

    if (ledgerIds.length > 0) {
      const ph = inList(ledgerIds);
      pushMax(
        probes,
        "ledgers",
        await maxUpdatedAt(
          db,
          `SELECT MAX(updated_at) AS m FROM ledgers WHERE id IN (${ph}) AND updated_at > ?`,
          [...ledgerIds, since],
        ),
      );
      if (domainMax(probes, "ledgers") == null) {
        pushMax(
          probes,
          "ledgers",
          await maxUpdatedAt(
            db,
            `SELECT MAX(updated_at) AS m FROM ledger_expenses WHERE ledger_id IN (${ph}) AND updated_at > ?`,
            [...ledgerIds, since],
          ),
        );
      }
      if (domainMax(probes, "ledgers") == null) {
        pushMax(
          probes,
          "ledgers",
          await maxUpdatedAt(
            db,
            `SELECT MAX(updated_at) AS m FROM ledger_categories WHERE ledger_id IN (${ph}) AND updated_at > ?`,
            [...ledgerIds, since],
          ),
        );
      }
      if (domainMax(probes, "ledgers") == null) {
        pushMax(
          probes,
          "ledgers",
          await maxUpdatedAt(
            db,
            `SELECT MAX(updated_at) AS m FROM ledger_members WHERE ledger_id IN (${ph}) AND updated_at > ?`,
            [...ledgerIds, since],
          ),
        );
      }
      if (domainMax(probes, "ledgers") == null) {
        pushMax(
          probes,
          "ledgers",
          await maxUpdatedAt(
            db,
            `SELECT MAX(updated_at) AS m FROM ledger_participants WHERE ledger_id IN (${ph}) AND updated_at > ?`,
            [...ledgerIds, since],
          ),
        );
      }
    } else {
      pushMax(probes, "ledgers", null);
    }

    if (bookIds.length > 0) {
      const ph = inList(bookIds);
      pushMax(
        probes,
        "portfolio",
        await maxUpdatedAt(
          db,
          `SELECT MAX(updated_at) AS m FROM portfolio_books WHERE id IN (${ph}) AND updated_at > ?`,
          [...bookIds, since],
        ),
      );
      if (domainMax(probes, "portfolio") == null) {
        pushMax(
          probes,
          "portfolio",
          await maxUpdatedAt(
            db,
            `SELECT MAX(updated_at) AS m FROM portfolio_capital_events WHERE book_id IN (${ph}) AND updated_at > ?`,
            [...bookIds, since],
          ),
        );
      }
      if (domainMax(probes, "portfolio") == null) {
        pushMax(
          probes,
          "portfolio",
          await maxUpdatedAt(
            db,
            `SELECT MAX(updated_at) AS m FROM portfolio_members WHERE book_id IN (${ph}) AND updated_at > ?`,
            [...bookIds, since],
          ),
        );
      }
      if (domainMax(probes, "portfolio") == null) {
        pushMax(
          probes,
          "portfolio",
          await maxUpdatedAt(
            db,
            `SELECT MAX(updated_at) AS m FROM portfolio_participants WHERE book_id IN (${ph}) AND updated_at > ?`,
            [...bookIds, since],
          ),
        );
      }
      if (domainMax(probes, "portfolio") == null) {
        pushMax(
          probes,
          "portfolio",
          await maxUpdatedAt(
            db,
            `SELECT MAX(updated_at) AS m FROM portfolio_instruments WHERE book_id IN (${ph}) AND updated_at > ?`,
            [...bookIds, since],
          ),
        );
      }
      if (domainMax(probes, "portfolio") == null) {
        pushMax(
          probes,
          "portfolio",
          await maxUpdatedAt(
            db,
            `SELECT MAX(updated_at) AS m FROM portfolio_positions WHERE book_id IN (${ph}) AND updated_at > ?`,
            [...bookIds, since],
          ),
        );
      }
      if (domainMax(probes, "portfolio") == null) {
        pushMax(
          probes,
          "portfolio",
          await maxUpdatedAt(
            db,
            `SELECT MAX(updated_at) AS m FROM portfolio_trades WHERE book_id IN (${ph}) AND updated_at > ?`,
            [...bookIds, since],
          ),
        );
      }
    } else {
      pushMax(probes, "portfolio", null);
    }
  }

  return probes;
}
