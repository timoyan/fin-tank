import type { ChangeRow, SyncPushContext } from "#fn/syncPush/types";

export function pushBanks(ctx: SyncPushContext, rows: ChangeRow[]): void {
  for (const b of rows) {
    ctx.statements.push(
      ctx.db
        .prepare(
          `INSERT INTO banks (user_id, id, name, typical_statement_day, updated_at, is_deleted)
           VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT(user_id, id) DO UPDATE SET
             name = excluded.name,
             typical_statement_day = excluded.typical_statement_day,
             updated_at = excluded.updated_at,
             is_deleted = excluded.is_deleted
           WHERE excluded.updated_at > banks.updated_at`,
        )
        .bind(
          ctx.userId,
          b.id,
          b.name || "未命名銀行",
          b.typical_statement_day != null &&
            Number.isFinite(Number(b.typical_statement_day))
            ? Math.floor(Number(b.typical_statement_day))
            : null,
          b.updated_at,
          b.is_deleted || 0,
        ),
    );
    ctx.processedCount++;
  }
}

export function pushFundingLocations(
  ctx: SyncPushContext,
  rows: ChangeRow[],
): void {
  for (const f of rows) {
    ctx.statements.push(
      ctx.db
        .prepare(
          `INSERT INTO funding_locations (
            user_id, id, name, kind, bank_id, currency, balance, card_last4, can_pay, updated_at, is_deleted
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(user_id, id) DO UPDATE SET
             name = excluded.name, kind = excluded.kind, bank_id = excluded.bank_id,
             currency = excluded.currency, balance = excluded.balance,
             card_last4 = excluded.card_last4, can_pay = excluded.can_pay,
             updated_at = excluded.updated_at, is_deleted = excluded.is_deleted
           WHERE excluded.updated_at > funding_locations.updated_at`,
        )
        .bind(
          ctx.userId,
          f.id,
          f.name || f.id,
          f.kind || "other",
          f.bank_id ?? null,
          f.currency || "TWD",
          f.balance || 0,
          f.card_last4 != null && String(f.card_last4).trim() !== ""
            ? String(f.card_last4).replace(/\D/g, "").slice(-4) || null
            : null,
          f.can_pay ? 1 : 0,
          f.updated_at,
          f.is_deleted || 0,
        ),
    );
    ctx.processedCount++;
  }
}

export function pushTankTypes(ctx: SyncPushContext, rows: ChangeRow[]): void {
  for (const d of rows) {
    ctx.statements.push(
      ctx.db
        .prepare(
          `INSERT INTO tank_types
           (user_id, id, name, classification, can_payoff, can_use_for_investment, updated_at, is_deleted)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(user_id, id) DO UPDATE SET
             name = excluded.name, classification = excluded.classification,
             can_payoff = excluded.can_payoff, can_use_for_investment = excluded.can_use_for_investment,
             updated_at = excluded.updated_at, is_deleted = excluded.is_deleted
           WHERE excluded.updated_at > tank_types.updated_at`,
        )
        .bind(
          ctx.userId,
          d.id,
          d.name,
          d.classification || "asset",
          d.can_payoff ? 1 : 0,
          d.can_use_for_investment ? 1 : 0,
          d.updated_at,
          d.is_deleted || 0,
        ),
    );
    ctx.processedCount++;
  }
}

export function pushCategoryGroups(
  ctx: SyncPushContext,
  rows: ChangeRow[],
): void {
  for (const g of rows) {
    ctx.statements.push(
      ctx.db
        .prepare(
          `INSERT INTO category_groups (user_id, id, name, updated_at, is_deleted)
           VALUES (?, ?, ?, ?, ?)
           ON CONFLICT(user_id, id) DO UPDATE SET
             name = excluded.name, updated_at = excluded.updated_at, is_deleted = excluded.is_deleted
           WHERE excluded.updated_at > category_groups.updated_at`,
        )
        .bind(ctx.userId, g.id, g.name, g.updated_at, g.is_deleted || 0),
    );
    ctx.processedCount++;
  }
}

export function pushCategories(ctx: SyncPushContext, rows: ChangeRow[]): void {
  for (const c of rows) {
    ctx.statements.push(
      ctx.db
        .prepare(
          `INSERT INTO categories (user_id, id, group_id, name, type, updated_at, is_deleted)
           VALUES (?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(user_id, id) DO UPDATE SET
             group_id = excluded.group_id, name = excluded.name, type = excluded.type,
             updated_at = excluded.updated_at, is_deleted = excluded.is_deleted
           WHERE excluded.updated_at > categories.updated_at`,
        )
        .bind(
          ctx.userId,
          c.id,
          c.group_id,
          c.name,
          c.type || "expense",
          c.updated_at,
          c.is_deleted || 0,
        ),
    );
    ctx.processedCount++;
  }
}

export function pushLedgerCategoryTemplates(
  ctx: SyncPushContext,
  rows: ChangeRow[],
): void {
  for (const t of rows) {
    const namesJson = Array.isArray(t.names)
      ? JSON.stringify(t.names)
      : typeof t.names_json === "string"
        ? t.names_json
        : "[]";
    ctx.statements.push(
      ctx.db
        .prepare(
          `INSERT INTO ledger_category_templates
           (user_id, id, name, names_json, updated_at, is_deleted)
           VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT(user_id, id) DO UPDATE SET
             name = excluded.name,
             names_json = excluded.names_json,
             updated_at = excluded.updated_at,
             is_deleted = excluded.is_deleted
           WHERE excluded.updated_at > ledger_category_templates.updated_at`,
        )
        .bind(
          ctx.userId,
          t.id,
          t.name || "未命名範本",
          namesJson,
          t.updated_at,
          t.is_deleted || 0,
        ),
    );
    ctx.processedCount++;
  }
}

export function pushTransactions(
  ctx: SyncPushContext,
  rows: ChangeRow[],
): void {
  for (const tx of rows) {
    ctx.statements.push(
      ctx.db
        .prepare(
          `INSERT INTO transactions
           (user_id, id, date, category_id, amount, source_funding_id, dest_funding_id, description,
            currency, exchange_rate, updated_at, is_deleted, kind, position_id, quantity)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(user_id, id) DO UPDATE SET
             date = excluded.date, category_id = excluded.category_id, amount = excluded.amount,
             source_funding_id = excluded.source_funding_id, dest_funding_id = excluded.dest_funding_id,
             description = excluded.description, currency = excluded.currency,
             exchange_rate = excluded.exchange_rate, updated_at = excluded.updated_at,
             is_deleted = excluded.is_deleted, kind = excluded.kind,
             position_id = excluded.position_id, quantity = excluded.quantity
           WHERE excluded.updated_at > transactions.updated_at`,
        )
        .bind(
          ctx.userId,
          tx.id,
          tx.date,
          tx.category_id,
          tx.amount,
          tx.source_funding_id,
          tx.dest_funding_id || null,
          tx.description || null,
          tx.currency || "TWD",
          tx.exchange_rate || 1.0,
          tx.updated_at,
          tx.is_deleted || 0,
          tx.kind || "cash",
          tx.position_id || null,
          tx.quantity ?? null,
        ),
    );
    ctx.processedCount++;
  }
}
