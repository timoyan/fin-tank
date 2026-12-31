/** Confirmed writers for personal investment buy/sell/dividend drafts. */
import type { ChatDraftKind } from "#fn/chatWrites/types";
import { listFundingLocations } from "#fn/mcp/catalog";
import { todayTaipeiYmd } from "#fn/mcp/projections";
import {
  bumpFundingStatement,
  type ConfirmWriteContext,
  type ConfirmWriteResult,
  feeStatements,
  loadFeeCategoryId,
  notifyPersonalSafe,
  runAtomicBatch,
} from "./helpers";

type PositionRow = {
  id: string;
  quantity: number;
  cost_basis: number;
  is_deleted: number;
};

type InvestParams = {
  db: D1Database;
  userId: string;
  kind: ChatDraftKind;
  fields: Record<string, unknown>;
  instrumentId: string;
  tankId: string;
  date: string;
  position: PositionRow | null;
  qty: number;
  amount: number;
  fee: number;
  nowMs: number;
};

async function loadInvestTarget(
  db: D1Database,
  userId: string,
  instrumentId: string,
  tankId: string,
): Promise<
  | { ok: true; position: PositionRow | null }
  | { ok: false; message: string; status: number }
> {
  if (!instrumentId || !tankId) {
    return { ok: false, message: "請補齊標的與可投資水箱", status: 400 };
  }
  const inst = await db
    .prepare(
      "SELECT id FROM instruments WHERE user_id = ? AND id = ? AND is_deleted = 0",
    )
    .bind(userId, instrumentId)
    .first<{ id: string }>();
  if (!inst) {
    return {
      ok: false,
      message: "找不到既有標的，聊聊不能新增標的",
      status: 409,
    };
  }
  const tanks = await listFundingLocations(db, userId);
  const tank = tanks.find((row) => row.id === tankId);
  // 與 UI listInvestmentFunding 相同：只接受現金或銀行帳戶，不含信用卡。非 TWD 另排除，避免台幣金額扣外幣水箱。
  if (
    !tank ||
    (tank.kind !== "cash" && tank.kind !== "bank_account") ||
    (tank.currency || "TWD").toUpperCase() !== "TWD"
  ) {
    return { ok: false, message: "可投資水箱不存在或已變更", status: 409 };
  }
  const position = await db
    .prepare(
      `SELECT id, quantity, cost_basis, is_deleted FROM positions
        WHERE user_id = ? AND instrument_id = ?
        ORDER BY is_deleted ASC
        LIMIT 1`,
    )
    .bind(userId, instrumentId)
    .first<PositionRow>();
  return { ok: true, position: position ?? null };
}

async function resolveFeeCategory(
  db: D1Database,
  userId: string,
  fee: number,
): Promise<
  | { ok: true; id: string | null }
  | { ok: false; message: string; status: number }
> {
  if (!(fee > 0)) return { ok: true, id: null };
  const feeCategoryId = await loadFeeCategoryId(db, userId);
  if (!feeCategoryId) {
    return { ok: false, message: "沒有可用的手續費科目", status: 409 };
  }
  return { ok: true, id: feeCategoryId };
}

async function writePersonalInvestSell(
  p: InvestParams,
): Promise<ConfirmWriteResult> {
  const {
    db,
    userId,
    kind,
    fields,
    tankId,
    date,
    position,
    qty,
    amount,
    fee,
    nowMs,
  } = p;
  if (!(qty > 0) || !(amount > 0)) {
    return { ok: false, message: "賣出數量與金額須大於 0", status: 400 };
  }
  if (!position || position.is_deleted === 1 || position.quantity < qty) {
    return { ok: false, message: "持倉不足，無法賣出", status: 409 };
  }
  const realizedCategoryId = String(fields.realized_category_id || "");
  const realizedCat = realizedCategoryId
    ? await db
        .prepare(
          `SELECT id FROM categories
            WHERE user_id = ? AND id = ? AND is_deleted = 0`,
        )
        .bind(userId, realizedCategoryId)
        .first<{ id: string }>()
    : null;
  if (!realizedCat) {
    return { ok: false, message: "請選擇已實現損益科目", status: 400 };
  }
  const feeCat = await resolveFeeCategory(db, userId, fee);
  if (!feeCat.ok) return feeCat;

  const costReleased = (position.cost_basis * qty) / position.quantity;
  const realized = amount - costReleased;
  const nextQty = position.quantity - qty;
  const nextCost = Math.max(0, position.cost_basis - costReleased);
  const sellId = `sell-${position.id}-${nowMs}`;
  const realizedId = `realized-${position.id}-${nowMs}`;
  await runAtomicBatch(db, [
    db
      .prepare(
        `UPDATE positions SET quantity = ?, cost_basis = ?, updated_at = ?
          WHERE user_id = ? AND id = ?`,
      )
      .bind(nextQty, nextCost, nowMs, userId, position.id),
    db
      .prepare(
        `INSERT INTO transactions
           (user_id, id, date, category_id, amount, source_funding_id, dest_funding_id,
            description, currency, exchange_rate, updated_at, is_deleted, kind, position_id, quantity)
         VALUES (?, ?, ?, 'system-sell', ?, ?, NULL, '賣出投資', 'TWD', 1, ?, 0, 'sell', ?, ?)`,
      )
      .bind(userId, sellId, date, amount, tankId, nowMs, position.id, qty),
    db
      .prepare(
        `INSERT INTO transactions
           (user_id, id, date, category_id, amount, source_funding_id, dest_funding_id,
            description, currency, exchange_rate, updated_at, is_deleted, kind, position_id, quantity)
         VALUES (?, ?, ?, ?, ?, ?, NULL, ?, 'TWD', 1, ?, 0, 'realized', ?, ?)`,
      )
      .bind(
        userId,
        realizedId,
        date,
        realizedCat.id,
        realized,
        tankId,
        realized >= 0 ? "已實現利益" : "已實現損失",
        nowMs,
        position.id,
        qty,
      ),
    // 已實現損益列不影響水箱餘額，現金只加賣出金額。
    bumpFundingStatement(db, userId, tankId, amount, nowMs),
    ...(fee > 0 && feeCat.id
      ? feeStatements(
          db,
          userId,
          position.id,
          tankId,
          date,
          fee,
          feeCat.id,
          nowMs,
        )
      : []),
  ]);
  return { ok: true, ref: { kind, id: sellId, view_path: "/personal" } };
}

async function writePersonalInvestBuy(
  p: InvestParams,
): Promise<ConfirmWriteResult> {
  const {
    db,
    userId,
    kind,
    instrumentId,
    tankId,
    date,
    position,
    qty,
    amount,
    fee,
    nowMs,
  } = p;
  if (!(qty > 0) || !(amount > 0)) {
    return { ok: false, message: "買進數量與金額須大於 0", status: 400 };
  }
  const feeCat = await resolveFeeCategory(db, userId, fee);
  if (!feeCat.ok) return feeCat;

  const live = position && position.is_deleted === 0 ? position : null;
  const positionId = live?.id || position?.id || `pos_${instrumentId}`;
  const nextQty = (live?.quantity || 0) + qty;
  const nextCost = (live?.cost_basis || 0) + amount;
  const buyId = `buy-${instrumentId}-${nowMs}`;
  await runAtomicBatch(db, [
    db
      .prepare(
        `INSERT INTO positions (user_id, id, instrument_id, quantity, cost_basis, updated_at, is_deleted)
         VALUES (?, ?, ?, ?, ?, ?, 0)
         ON CONFLICT(user_id, id) DO UPDATE SET
           instrument_id = excluded.instrument_id,
           quantity = excluded.quantity,
           cost_basis = excluded.cost_basis,
           updated_at = excluded.updated_at,
           is_deleted = 0`,
      )
      .bind(userId, positionId, instrumentId, nextQty, nextCost, nowMs),
    db
      .prepare(
        `INSERT INTO transactions
           (user_id, id, date, category_id, amount, source_funding_id, dest_funding_id,
            description, currency, exchange_rate, updated_at, is_deleted, kind, position_id, quantity)
         VALUES (?, ?, ?, 'system-buy', ?, ?, NULL, '買入投資', 'TWD', 1, ?, 0, 'buy', ?, ?)`,
      )
      .bind(userId, buyId, date, -amount, tankId, nowMs, positionId, qty),
    bumpFundingStatement(db, userId, tankId, -amount, nowMs),
    ...(fee > 0 && feeCat.id
      ? feeStatements(
          db,
          userId,
          positionId,
          tankId,
          date,
          fee,
          feeCat.id,
          nowMs,
        )
      : []),
  ]);
  return { ok: true, ref: { kind, id: buyId, view_path: "/personal" } };
}

async function writePersonalDividend(
  p: InvestParams,
): Promise<ConfirmWriteResult> {
  const { db, userId, kind, tankId, date, position, qty, amount, nowMs } = p;
  if (!(amount > 0)) {
    return { ok: false, message: "配息金額須大於 0", status: 400 };
  }
  if (!position || position.is_deleted === 1) {
    return { ok: false, message: "沒有既有持倉，無法記錄配息", status: 409 };
  }
  const isDrip = kind === "personal_dividend_drip";
  if (isDrip && !(qty > 0)) {
    return { ok: false, message: "再投資股數須大於 0", status: 400 };
  }
  const divCat =
    (await db
      .prepare(
        `SELECT id FROM categories
          WHERE user_id = ? AND is_deleted = 0 AND type = 'income'
          ORDER BY CASE WHEN name LIKE '%配息%' THEN 0 ELSE 1 END
          LIMIT 1`,
      )
      .bind(userId)
      .first<{ id: string }>()) ?? null;
  if (!divCat) {
    return { ok: false, message: "沒有可用的配息收入科目", status: 409 };
  }
  const divId = `div-${position.id}-${nowMs}`;
  const dripId = `drip-${position.id}-${nowMs}`;
  await runAtomicBatch(db, [
    db
      .prepare(
        `INSERT INTO transactions
           (user_id, id, date, category_id, amount, source_funding_id, dest_funding_id,
            description, currency, exchange_rate, updated_at, is_deleted, kind, position_id, quantity)
         VALUES (?, ?, ?, ?, ?, ?, NULL, '配息', 'TWD', 1, ?, 0, 'dividend', ?, NULL)`,
      )
      .bind(userId, divId, date, divCat.id, amount, tankId, nowMs, position.id),
    bumpFundingStatement(db, userId, tankId, amount, nowMs),
    isDrip
      ? db
          .prepare(
            `UPDATE positions SET quantity = ?, cost_basis = ?, updated_at = ?
              WHERE user_id = ? AND id = ?`,
          )
          .bind(
            position.quantity + qty,
            position.cost_basis + amount,
            nowMs,
            userId,
            position.id,
          )
      : null,
    isDrip
      ? db
          .prepare(
            `INSERT INTO transactions
               (user_id, id, date, category_id, amount, source_funding_id, dest_funding_id,
                description, currency, exchange_rate, updated_at, is_deleted, kind, position_id, quantity)
             VALUES (?, ?, ?, 'system-buy', ?, ?, NULL, '配息再投資', 'TWD', 1, ?, 0, 'buy', ?, ?)`,
          )
          .bind(userId, dripId, date, -amount, tankId, nowMs, position.id, qty)
      : null,
    isDrip ? bumpFundingStatement(db, userId, tankId, -amount, nowMs) : null,
  ]);
  return { ok: true, ref: { kind, id: divId, view_path: "/personal" } };
}

export async function writePersonalInvest(
  ctx: ConfirmWriteContext,
): Promise<ConfirmWriteResult> {
  const { env, db, userId, kind, fields, nowMs } = ctx;
  const instrumentId = String(fields.instrument_id || "");
  const tankId = String(fields.cash_funding_id || "");
  const date = String(fields.date || todayTaipeiYmd(nowMs));
  const target = await loadInvestTarget(db, userId, instrumentId, tankId);
  if (!target.ok) return target;

  const params: InvestParams = {
    db,
    userId,
    kind,
    fields,
    instrumentId,
    tankId,
    date,
    position: target.position,
    qty: Number(fields.quantity || fields.reinvest_quantity || 0),
    amount: Number(fields.amount || 0),
    fee: Number(fields.fee || 0),
    nowMs,
  };
  let written: ConfirmWriteResult;
  if (kind === "personal_invest_sell") {
    written = await writePersonalInvestSell(params);
  } else if (kind === "personal_invest_buy") {
    written = await writePersonalInvestBuy(params);
  } else {
    written = await writePersonalDividend(params);
  }
  if (written.ok) {
    await notifyPersonalSafe(
      env,
      userId,
      ["transactions", "funding", "instruments", "stats"],
      nowMs,
    );
  }
  return written;
}
