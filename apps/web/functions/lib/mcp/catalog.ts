/**
 * MCP catalog loaders: categories + funding locations with projected balances.
 */
import currency from "currency.js";

export type McpCategoryGroup = {
  id: string;
  name: string;
};

export type McpCategory = {
  id: string;
  name: string;
  type: "income" | "expense";
  group_id: string;
  group_name: string;
};

export type McpFundingLocation = {
  id: string;
  name: string;
  currency: string;
  balance_native: number;
  balance_twd?: number;
  kind: string;
  can_payoff: number;
  can_use_for_investment: number;
  bank_name: string | null;
  /** tank_types.classification；淨資產只用 asset */
  classification: "asset" | "liability";
};

export type BalanceTx = {
  id: string;
  amount: number;
  currency: string;
  exchange_rate: number | null;
  source_funding_id: string;
  dest_funding_id: string | null;
  is_deleted: number;
  kind: string | null;
};

/** Align with client `affectsTankBalance`: skip soft-delete and kind=realized. */
export function affectsTankBalance(tx: BalanceTx): boolean {
  if (tx.is_deleted === 1) return false;
  const kind = tx.kind || "cash";
  return kind !== "realized";
}

/** Apply native-currency delta to one funding row (089 materialized balance). */
export async function bumpFundingBalance(
  db: D1Database,
  userId: string,
  fundingId: string,
  deltaNative: number,
  nowMs: number,
): Promise<void> {
  if (!Number.isFinite(deltaNative) || deltaNative === 0) return;
  await db
    .prepare(
      `UPDATE funding_locations
       SET balance = balance + ?, updated_at = ?
       WHERE user_id = ? AND id = ? AND is_deleted = 0`,
    )
    .bind(deltaNative, nowMs, userId, fundingId)
    .run();
}

/** FX: foreign units per 1 TWD; divide by rate. Local copy to avoid import cycles. */
export function amountToTwd(
  amount: number,
  fromCurrency: string,
  rates: Record<string, number>,
  lockedRate?: number | null,
): number {
  if (fromCurrency === "TWD") return amount;
  const rate =
    lockedRate != null && lockedRate !== 0 ? lockedRate : rates[fromCurrency];
  if (!rate || rate === 0) return amount;
  return currency(amount).divide(rate).value;
}

/** Native-currency delta for a tank (same-currency avoids FX round-trip). */
export function txNativeDelta(
  tx: BalanceTx,
  tankCurrency: string,
  rates: Record<string, number>,
): number {
  if ((tx.currency || "TWD") === (tankCurrency || "TWD")) {
    return tx.amount;
  }
  const val = amountToTwd(
    tx.amount,
    tx.currency || "TWD",
    rates,
    tx.exchange_rate,
  );
  if (tankCurrency === "TWD") return val;
  return currency(val).multiply(rates[tankCurrency] || 1.0).value;
}

/**
 * Project native balances for funding ids.
 * Transfers: subtract source, add dest.
 * Expense/income (no dest): source gets amount as stored (signed).
 */
export function projectNativeBalances(
  funding: ReadonlyArray<{ id: string; currency: string }>,
  transactions: ReadonlyArray<BalanceTx>,
  rates: Record<string, number> = {},
): Map<string, number> {
  const balances = new Map<string, number>();
  for (const f of funding) balances.set(f.id, 0);

  const currencyById = new Map(funding.map((f) => [f.id, f.currency || "TWD"]));

  for (const tx of transactions) {
    if (!affectsTankBalance(tx)) continue;

    if (balances.has(tx.source_funding_id)) {
      const tankCcy = currencyById.get(tx.source_funding_id) || "TWD";
      const nativeVal = txNativeDelta(tx, tankCcy, rates);
      const prev = balances.get(tx.source_funding_id) || 0;
      if (tx.dest_funding_id != null) {
        balances.set(
          tx.source_funding_id,
          currency(prev).subtract(nativeVal).value,
        );
      } else {
        balances.set(tx.source_funding_id, currency(prev).add(nativeVal).value);
      }
    }

    if (tx.dest_funding_id != null && balances.has(tx.dest_funding_id)) {
      const tankCcy = currencyById.get(tx.dest_funding_id) || "TWD";
      const nativeVal = txNativeDelta(tx, tankCcy, rates);
      const prev = balances.get(tx.dest_funding_id) || 0;
      balances.set(tx.dest_funding_id, currency(prev).add(nativeVal).value);
    }
  }

  return balances;
}

/** Map funding_locations.kind → tank_types.id for behaviour flags. */
export function tankTypeIdForKind(kind: string): string {
  return kind === "credit_card" ? "credit_card" : "cash";
}

/**
 * Net-worth classification. `kind === credit_card` is always liability even when
 * the default `credit_card` tank_types row was deleted/renamed (else CC debt
 * wrongly lands in 「資產」).
 */
export function classificationForFunding(
  kind: string,
  tt: { classification: string } | undefined,
): "asset" | "liability" {
  if (kind === "credit_card") return "liability";
  return tt?.classification === "liability" ? "liability" : "asset";
}

type FundingRow = {
  id: string;
  name: string;
  kind: string;
  currency: string;
  balance: number;
  bank_name: string | null;
};

type TankTypeRow = {
  id: string;
  classification: string;
  can_payoff: number;
  can_use_for_investment: number;
};

export async function listCategoryGroups(
  db: D1Database,
  userId: string,
  opts?: { includeDeleted?: boolean },
): Promise<McpCategoryGroup[]> {
  const includeDeleted = opts?.includeDeleted === true;
  const sql = includeDeleted
    ? `SELECT id, name
       FROM category_groups
       WHERE user_id = ?
       ORDER BY name COLLATE NOCASE`
    : `SELECT id, name
       FROM category_groups
       WHERE user_id = ? AND is_deleted = 0
       ORDER BY name COLLATE NOCASE`;

  const { results } = await db.prepare(sql).bind(userId).all<{
    id: string;
    name: string;
  }>();

  return (results || []).map((r) => ({
    id: r.id,
    name: r.name,
  }));
}

export async function listCategories(
  db: D1Database,
  userId: string,
  opts?: { includeDeleted?: boolean },
): Promise<McpCategory[]> {
  const includeDeleted = opts?.includeDeleted === true;
  const sql = includeDeleted
    ? `SELECT c.id, c.name, c.type, c.group_id, g.name AS group_name
       FROM categories c
       LEFT JOIN category_groups g ON g.user_id = c.user_id AND g.id = c.group_id
       WHERE c.user_id = ?
       ORDER BY g.name COLLATE NOCASE, c.name COLLATE NOCASE`
    : `SELECT c.id, c.name, c.type, c.group_id, g.name AS group_name
       FROM categories c
       LEFT JOIN category_groups g
         ON g.user_id = c.user_id AND g.id = c.group_id AND g.is_deleted = 0
       WHERE c.user_id = ? AND c.is_deleted = 0
       ORDER BY g.name COLLATE NOCASE, c.name COLLATE NOCASE`;

  const { results } = await db.prepare(sql).bind(userId).all<{
    id: string;
    name: string;
    type: string;
    group_id: string;
    group_name: string | null;
  }>();

  return (results || []).map((r) => ({
    id: r.id,
    name: r.name,
    type: r.type === "income" ? "income" : "expense",
    group_id: r.group_id,
    group_name: r.group_name || "",
  }));
}

export async function listFundingLocations(
  db: D1Database,
  userId: string,
  rates: Record<string, number> = {},
  opts?: { includeDeleted?: boolean; allowedFundingIds?: readonly string[] },
): Promise<McpFundingLocation[]> {
  const allowedFundingIds = opts?.allowedFundingIds;
  if (allowedFundingIds !== undefined && allowedFundingIds.length === 0) {
    return [];
  }
  const includeDeleted = opts?.includeDeleted === true;
  const binds: unknown[] = [userId];
  let allowedClause = "";
  if (allowedFundingIds !== undefined) {
    const placeholders = allowedFundingIds.map(() => "?").join(",");
    allowedClause = ` AND f.id IN (${placeholders})`;
    binds.push(...allowedFundingIds);
  }
  const fundingSql = includeDeleted
    ? `SELECT f.id, f.name, f.kind, f.currency, f.balance, b.name AS bank_name
       FROM funding_locations f
       LEFT JOIN banks b ON b.user_id = f.user_id AND b.id = f.bank_id
       WHERE f.user_id = ?${allowedClause}
       ORDER BY f.name COLLATE NOCASE`
    : `SELECT f.id, f.name, f.kind, f.currency, f.balance, b.name AS bank_name
       FROM funding_locations f
       LEFT JOIN banks b
         ON b.user_id = f.user_id AND b.id = f.bank_id AND b.is_deleted = 0
       WHERE f.user_id = ? AND f.is_deleted = 0${allowedClause}
       ORDER BY f.name COLLATE NOCASE`;

  const [{ results: fundingRows }, { results: typeRows }] = await Promise.all([
    db
      .prepare(fundingSql)
      .bind(...binds)
      .all<FundingRow>(),
    db
      .prepare(
        `SELECT id, classification, can_payoff, can_use_for_investment
         FROM tank_types WHERE user_id = ? AND is_deleted = 0`,
      )
      .bind(userId)
      .all<TankTypeRow>(),
  ]);

  const funding = fundingRows || [];
  const typeMap = new Map((typeRows || []).map((t) => [t.id, t]));

  return funding.map((f) => {
    const typeId = tankTypeIdForKind(f.kind);
    const tt = typeMap.get(typeId);
    const balance_native = Number(f.balance) || 0;
    const classification = classificationForFunding(f.kind, tt);
    const ccy = f.currency || "TWD";
    return {
      id: f.id,
      name: f.name,
      currency: ccy,
      balance_native,
      kind: f.kind,
      can_payoff: tt?.can_payoff ? 1 : 0,
      can_use_for_investment: tt?.can_use_for_investment ? 1 : 0,
      bank_name: f.bank_name,
      classification,
      balance_twd: amountToTwd(balance_native, ccy, rates),
    };
  });
}
