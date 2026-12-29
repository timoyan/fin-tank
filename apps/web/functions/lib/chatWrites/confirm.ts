/** Confirm / patch / cancel chat drafts. Writes D1 only after the owner confirms. */
import { jsonError, jsonOk } from "#fn/auth";
import { authorize, type Principal, userSessionFromAuthUser } from "#fn/authz";
import { listFundingLocations } from "#fn/mcp/catalog";
import { createLedgerExpense } from "#fn/mcp/createLedgerExpense";
import {
  createPersonalTransaction,
  isPayableFunding,
  personalTxEditPath,
} from "#fn/mcp/createTransaction";
import { todayTaipeiYmd } from "#fn/mcp/projections";
import { notifyPersonalDirty } from "#fn/personalNotify";
import {
  findPortfolioBookById,
  getPortfolioMembership,
} from "#fn/portfolioBooks";
import { notifyPortfolioBookDirty } from "#fn/portfolioNotify";
import {
  isMutableDraft,
  loadOwnedDraft,
  markDraftStatus,
  parseConfirmedRef,
  toDraftView,
  updateDraftPayload,
} from "./drafts";
import { reresolveDraft } from "./propose";
import {
  clampDescription,
  descriptionTooLong,
  loadPersonalCatalog,
  payableTanks,
} from "./resolve";
import type { ChatDraftKind, ConfirmedRef } from "./types";

const CHAT_OAUTH_CLIENT_ID = "chat-session";
const RESTRICTED_PATCH_KEYS = new Set([
  "id",
  "user_id",
  "kind",
  "status",
  "confirmed_ref",
  "missing",
  "choices",
]);

type EnvBits = { DB: D1Database; USER_PRESENCE?: unknown };

function fail(message: string, status: number, code?: string): Response {
  return jsonError(message, status, code);
}

function loanPrepayTxId(
  loanId: string,
  prepayId: string,
  part: "principal" | "fee",
): string {
  return `loantx-${loanId}-prepay-${prepayId}-${part}`;
}

function bumpFundingStatement(
  db: D1Database,
  userId: string,
  fundingId: string,
  deltaNative: number,
  nowMs: number,
): D1PreparedStatement | null {
  if (!Number.isFinite(deltaNative) || deltaNative === 0) return null;
  return db
    .prepare(
      `UPDATE funding_locations
       SET balance = balance + ?, updated_at = ?
       WHERE user_id = ? AND id = ? AND is_deleted = 0`,
    )
    .bind(deltaNative, nowMs, userId, fundingId);
}

async function runAtomicBatch(
  db: D1Database,
  statements: Array<D1PreparedStatement | null>,
): Promise<void> {
  const ready = statements.filter(
    (statement): statement is D1PreparedStatement => statement != null,
  );
  if (ready.length === 0) return;
  await db.batch(ready);
}

async function notifyPersonalSafe(
  env: EnvBits,
  userId: string,
  domains: readonly string[],
  nowMs: number,
): Promise<void> {
  try {
    await notifyPersonalDirty(
      { USER_PRESENCE: env.USER_PRESENCE as never },
      userId,
      domains,
      nowMs,
    );
  } catch {
    // 財務寫入已提交；通知失敗不回滾，避免草稿回到 pending 後重寫。
  }
}

async function notifyPortfolioSafe(
  env: EnvBits,
  bookId: string,
  nowMs: number,
): Promise<void> {
  try {
    await notifyPortfolioBookDirty(
      { DB: env.DB, USER_PRESENCE: env.USER_PRESENCE as never },
      bookId,
      nowMs,
    );
  } catch {
    // 財務寫入已提交；通知失敗不回滾，避免草稿回到 pending 後重寫。
  }
}

async function loadFeeCategoryId(
  db: D1Database,
  userId: string,
): Promise<string | null> {
  const row = await db
    .prepare(
      `SELECT id FROM categories
        WHERE user_id = ? AND is_deleted = 0 AND type = 'expense'
        ORDER BY CASE WHEN name LIKE '%手續費%' THEN 0 ELSE 1 END
        LIMIT 1`,
    )
    .bind(userId)
    .first<{ id: string }>();
  return row?.id ?? null;
}

function feeStatements(
  db: D1Database,
  userId: string,
  positionId: string,
  tankId: string,
  date: string,
  fee: number,
  feeCategoryId: string,
  nowMs: number,
): Array<D1PreparedStatement | null> {
  const feeId = `fee-${positionId}-${nowMs}`;
  return [
    db
      .prepare(
        `INSERT INTO transactions
           (user_id, id, date, category_id, amount, source_funding_id, dest_funding_id,
            description, currency, exchange_rate, updated_at, is_deleted, kind, position_id, quantity)
         VALUES (?, ?, ?, ?, ?, ?, NULL, '投資手續費', 'TWD', 1, ?, 0, 'fee', ?, NULL)`,
      )
      .bind(
        userId,
        feeId,
        date,
        feeCategoryId,
        -Math.abs(fee),
        tankId,
        nowMs,
        positionId,
      ),
    bumpFundingStatement(db, userId, tankId, -Math.abs(fee), nowMs),
  ];
}

async function insertPersonalInvest(
  db: D1Database,
  userId: string,
  kind: ChatDraftKind,
  fields: Record<string, unknown>,
  nowMs: number,
): Promise<
  | { ok: true; ref: ConfirmedRef }
  | { ok: false; message: string; status: number }
> {
  const instrumentId = String(fields.instrument_id || "");
  const tankId = String(fields.cash_funding_id || "");
  const date = String(fields.date || todayTaipeiYmd(nowMs));
  if (!instrumentId || !tankId) {
    return { ok: false, message: "請補齊標的與可投資水箱", status: 400 };
  }
  const inst = await db
    .prepare(
      "SELECT id FROM instruments WHERE user_id = ? AND id = ? AND is_deleted = 0",
    )
    .bind(userId, instrumentId)
    .first<{ id: string }>();
  if (!inst)
    return {
      ok: false,
      message: "找不到既有標的，聊聊不能新增標的",
      status: 409,
    };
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
    .first<{
      id: string;
      quantity: number;
      cost_basis: number;
      is_deleted: number;
    }>();

  const qty = Number(fields.quantity || fields.reinvest_quantity || 0);
  const amount = Number(fields.amount || 0);
  const fee = Number(fields.fee || 0);

  if (kind === "personal_invest_sell") {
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
    let feeCategoryId: string | null = null;
    if (fee > 0) {
      feeCategoryId = await loadFeeCategoryId(db, userId);
      if (!feeCategoryId) {
        return { ok: false, message: "沒有可用的手續費科目", status: 409 };
      }
    }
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
      ...(fee > 0 && feeCategoryId
        ? feeStatements(
            db,
            userId,
            position.id,
            tankId,
            date,
            fee,
            feeCategoryId,
            nowMs,
          )
        : []),
    ]);
    return {
      ok: true,
      ref: { kind, id: sellId, view_path: "/personal" },
    };
  }

  if (kind === "personal_invest_buy") {
    if (!(qty > 0) || !(amount > 0)) {
      return { ok: false, message: "買進數量與金額須大於 0", status: 400 };
    }
    let feeCategoryId: string | null = null;
    if (fee > 0) {
      feeCategoryId = await loadFeeCategoryId(db, userId);
      if (!feeCategoryId) {
        return { ok: false, message: "沒有可用的手續費科目", status: 409 };
      }
    }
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
      ...(fee > 0 && feeCategoryId
        ? feeStatements(
            db,
            userId,
            positionId,
            tankId,
            date,
            fee,
            feeCategoryId,
            nowMs,
          )
        : []),
    ]);
    return { ok: true, ref: { kind, id: buyId, view_path: "/personal" } };
  }

  if (!(amount > 0)) {
    return { ok: false, message: "配息金額須大於 0", status: 400 };
  }
  if (!position || position.is_deleted === 1) {
    return { ok: false, message: "沒有既有持倉，無法記錄配息", status: 409 };
  }
  if (kind === "personal_dividend_drip" && !(qty > 0)) {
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
  if (!divCat)
    return { ok: false, message: "沒有可用的配息收入科目", status: 409 };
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
    kind === "personal_dividend_drip"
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
    kind === "personal_dividend_drip"
      ? db
          .prepare(
            `INSERT INTO transactions
               (user_id, id, date, category_id, amount, source_funding_id, dest_funding_id,
                description, currency, exchange_rate, updated_at, is_deleted, kind, position_id, quantity)
             VALUES (?, ?, ?, 'system-buy', ?, ?, NULL, '配息再投資', 'TWD', 1, ?, 0, 'buy', ?, ?)`,
          )
          .bind(userId, dripId, date, -amount, tankId, nowMs, position.id, qty)
      : null,
    kind === "personal_dividend_drip"
      ? bumpFundingStatement(db, userId, tankId, -amount, nowMs)
      : null,
  ]);
  return { ok: true, ref: { kind, id: divId, view_path: "/personal" } };
}

function chatGrantId(userId: string): string {
  return `chat:${userId}`;
}

export async function ensureChatGrant(
  db: D1Database,
  userId: string,
): Promise<string> {
  const nowMs = Date.now();
  await db
    .prepare(
      `INSERT OR IGNORE INTO oauth_clients
         (client_id, name, redirect_uris, is_active, created_at)
       VALUES (?, '聊聊內部寫入', '[]', 0, ?)`,
    )
    .bind(CHAT_OAUTH_CLIENT_ID, nowMs)
    .run();
  const existing = await db
    .prepare(
      `SELECT id FROM oauth_grants
        WHERE user_id = ? AND client_id = ? AND revoked_at IS NULL
        LIMIT 1`,
    )
    .bind(userId, CHAT_OAUTH_CLIENT_ID)
    .first<{ id: string }>();
  if (existing?.id) return existing.id;
  const grantId = `${chatGrantId(userId)}:${crypto.randomUUID()}`;
  // 並發首次確認可能撞上 idx_oauth_grants_user_client_active；忽略後改讀贏家那筆。
  await db
    .prepare(
      `INSERT OR IGNORE INTO oauth_grants
         (id, user_id, client_id, scopes, created_at, revoked_at)
       VALUES (?, ?, ?, ?, ?, NULL)`,
    )
    .bind(
      grantId,
      userId,
      CHAT_OAUTH_CLIENT_ID,
      "finance:transactions:create finance:ledger-expenses:create",
      nowMs,
    )
    .run();
  const active = await db
    .prepare(
      `SELECT id FROM oauth_grants
        WHERE user_id = ? AND client_id = ? AND revoked_at IS NULL
        LIMIT 1`,
    )
    .bind(userId, CHAT_OAUTH_CLIENT_ID)
    .first<{ id: string }>();
  if (!active?.id) throw new Error("chat grant missing");
  return active.id;
}

async function findIdempotentWrite(
  db: D1Database,
  userId: string,
  draftId: string,
): Promise<string | null> {
  const grant = await db
    .prepare(
      `SELECT id FROM oauth_grants
        WHERE user_id = ? AND client_id = ? AND revoked_at IS NULL
        LIMIT 1`,
    )
    .bind(userId, CHAT_OAUTH_CLIENT_ID)
    .first<{ id: string }>();
  if (!grant) return null;
  const row = await db
    .prepare(
      `SELECT transaction_id FROM oauth_idempotency_keys
        WHERE user_id = ? AND grant_id = ? AND idempotency_key = ?`,
    )
    .bind(userId, grant.id, draftId)
    .first<{ transaction_id: string }>();
  return row?.transaction_id ?? null;
}

async function writeConfirmed(
  env: EnvBits,
  userId: string,
  kind: ChatDraftKind,
  fields: Record<string, unknown>,
  nowMs: number,
  draftId: string,
  actor: Principal,
): Promise<
  | { ok: true; ref: ConfirmedRef }
  | { ok: false; message: string; status: number }
> {
  const db = env.DB;
  const description = clampDescription(fields.description);
  if (
    kind !== "ledger_expense" &&
    kind !== "ledger_income" &&
    kind !== "portfolio_capital" &&
    kind !== "portfolio_invest_buy" &&
    kind !== "portfolio_invest_sell" &&
    !authorize(actor, "personal.tx.write", {
      kind: "personal",
      ownerUserId: userId,
    }).allow
  ) {
    return { ok: false, message: "沒有權限執行此操作", status: 403 };
  }
  if (kind === "personal_cash" || kind === "personal_transfer") {
    const catalog = await loadPersonalCatalog(db, userId, kind);
    const sourceId = String(fields.source_funding_id || "");
    const source = catalog.tanks.find((tank) => tank.id === sourceId);
    if (kind === "personal_cash") {
      const cashFlow = fields.cash_flow === "income" ? "income" : "expense";
      const allowed = payableTanks(catalog.tanks, {
        allowCreditCard: cashFlow === "expense",
      });
      if (!source || !allowed.some((tank) => tank.id === source.id)) {
        return { ok: false, message: "水箱不可用於這筆記帳", status: 409 };
      }
      const categoryId = String(fields.category_id || "");
      const category = catalog.categories.find((row) => row.id === categoryId);
      if (!category || category.type !== cashFlow) {
        return { ok: false, message: "科目類型與收支不符", status: 400 };
      }
    } else {
      const allowed = payableTanks(catalog.tanks);
      const destId = String(fields.dest_funding_id || "");
      const dest = catalog.tanks.find((tank) => tank.id === destId);
      if (
        !source ||
        !dest ||
        !allowed.some((tank) => tank.id === source.id) ||
        !allowed.some((tank) => tank.id === dest.id)
      ) {
        return { ok: false, message: "轉帳水箱不可用", status: 409 };
      }
    }
    const grantId = await ensureChatGrant(db, userId);
    let result: Awaited<ReturnType<typeof createPersonalTransaction>>;
    try {
      result = await createPersonalTransaction(
        db,
        userId,
        grantId,
        {
          date: String(fields.date || ""),
          amount: Number(fields.amount),
          source_funding_id: sourceId,
          dest_funding_id:
            kind === "personal_transfer"
              ? String(fields.dest_funding_id || "")
              : null,
          category_id:
            kind === "personal_transfer"
              ? "system-transfer"
              : String(fields.category_id || ""),
          description,
          idempotency_key: draftId,
        },
        {
          nowMs,
          notifyEnv: { USER_PRESENCE: env.USER_PRESENCE as never },
        },
      );
    } catch {
      const landed = await findIdempotentWrite(db, userId, draftId);
      if (landed) {
        return {
          ok: true,
          ref: { kind, id: landed, view_path: personalTxEditPath(landed) },
        };
      }
      throw new Error("確認寫入失敗");
    }
    if (!result.ok) {
      const landed = await findIdempotentWrite(db, userId, draftId);
      if (landed) {
        return {
          ok: true,
          ref: { kind, id: landed, view_path: personalTxEditPath(landed) },
        };
      }
      const status = result.code === "forbidden" ? 403 : 409;
      return { ok: false, message: result.message, status };
    }
    return {
      ok: true,
      ref: {
        kind,
        id: result.data.id,
        view_path: personalTxEditPath(result.data.id),
      },
    };
  }

  if (kind === "bank_bill_pay") {
    const amount = Number(fields.amount);
    const bankId = String(fields.bank_id || "");
    const debit = String(fields.debit_funding_id || "");
    const ym = String(fields.bill_year_month || "");
    if (!(amount > 0) || !bankId || !debit || !/^\d{4}-\d{2}$/.test(ym)) {
      return { ok: false, message: "繳卡草稿欄位不完整", status: 400 };
    }
    const funding = await db
      .prepare(
        `SELECT id, kind, can_pay, currency, is_deleted FROM funding_locations
          WHERE user_id = ? AND id = ? AND is_deleted = 0`,
      )
      .bind(userId, debit)
      .first<{
        id: string;
        kind: string;
        can_pay: number;
        currency: string;
        is_deleted: number;
      }>();
    if (
      !funding ||
      funding.kind === "credit_card" ||
      !isPayableFunding(funding) ||
      (funding.currency || "TWD").toUpperCase() !== "TWD"
    ) {
      return { ok: false, message: "扣款水箱不可用", status: 409 };
    }
    const id = crypto.randomUUID();
    await runAtomicBatch(db, [
      db
        .prepare(
          `INSERT INTO bank_bill_payments
             (user_id, id, bank_id, bill_year_month, amount, currency, debit_funding_id, paid_at, note, updated_at, is_deleted)
           VALUES (?, ?, ?, ?, ?, 'TWD', ?, ?, ?, ?, 0)`,
        )
        .bind(userId, id, bankId, ym, amount, debit, nowMs, description, nowMs),
      bumpFundingStatement(db, userId, debit, -amount, nowMs),
    ]);
    await notifyPersonalSafe(env, userId, ["billPayments", "funding"], nowMs);
    return { ok: true, ref: { kind, id, view_path: "/personal" } };
  }

  if (
    kind === "personal_invest_buy" ||
    kind === "personal_invest_sell" ||
    kind === "personal_dividend_cash" ||
    kind === "personal_dividend_drip"
  ) {
    const written = await insertPersonalInvest(db, userId, kind, fields, nowMs);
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

  if (kind === "ledger_expense" || kind === "ledger_income") {
    const grantId = await ensureChatGrant(db, userId);
    let result: Awaited<ReturnType<typeof createLedgerExpense>>;
    try {
      result = await createLedgerExpense(
        db,
        {
          userId,
          grantId,
          scopes: [],
          principal: actor,
        },
        {
          ledger_id: String(fields.ledger_id || ""),
          date: String(fields.date || ""),
          entry_type: kind === "ledger_income" ? "income" : "expense",
          amount_twd: Number(fields.amount),
          category_id: String(fields.category_id || ""),
          description,
          idempotency_key: draftId,
        },
        {
          nowMs,
          notifyEnv: { DB: db, USER_PRESENCE: env.USER_PRESENCE as never },
        },
      );
    } catch {
      const landed = await findIdempotentWrite(db, userId, draftId);
      if (landed) {
        return { ok: true, ref: { kind, id: landed, view_path: "/share" } };
      }
      throw new Error("確認寫入失敗");
    }
    if (!result.ok) {
      const landed = await findIdempotentWrite(db, userId, draftId);
      if (landed) {
        return { ok: true, ref: { kind, id: landed, view_path: "/share" } };
      }
      const status =
        result.code === "forbidden"
          ? 403
          : result.code === "not_found"
            ? 403
            : 409;
      return { ok: false, message: result.message, status };
    }
    return {
      ok: true,
      ref: { kind, id: result.data.id, view_path: "/share" },
    };
  }

  if (kind === "portfolio_capital") {
    const bookId = String(fields.book_id || "");
    const book = await findPortfolioBookById(db, bookId);
    if (!book || book.is_deleted === 1) {
      return { ok: false, message: "投資簿不存在", status: 409 };
    }
    let member = await getPortfolioMembership(db, bookId, userId);
    if (!member && book.user_id === userId) {
      member = {
        book_id: bookId,
        user_id: userId,
        role: "owner",
        updated_at: nowMs,
      };
    }
    const writeDecision = authorize(actor, "shared.write", {
      kind: "shared_container",
      containerKind: "portfolio_book",
      containerId: bookId,
      role: member?.role ?? null,
      status: book.status,
      sharingPaused: book.sharing_paused,
    });
    if (!writeDecision.allow) {
      return { ok: false, message: "沒有權限在這本投資簿記帳", status: 403 };
    }
    const capitalKind = String(fields.capital_kind || "contribute");
    const amount = Number(fields.amount);
    if (!["contribute", "withdraw", "pnl"].includes(capitalKind)) {
      return { ok: false, message: "資本類型無效", status: 400 };
    }
    if (capitalKind === "pnl") {
      if (!Number.isFinite(amount) || amount === 0) {
        return { ok: false, message: "損益金額無效", status: 400 };
      }
    } else if (!Number.isFinite(amount) || !(amount > 0)) {
      return { ok: false, message: "金額須大於 0", status: 400 };
    }
    const id = `pcap_${nowMs.toString(36)}_${crypto.randomUUID().slice(0, 8)}`;
    await db
      .prepare(
        `INSERT INTO portfolio_capital_events
           (user_id, id, book_id, kind, member_user_id, participant_id, amount, currency, note, created_by, date, updated_at, is_deleted)
         VALUES (?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, 0)`,
      )
      .bind(
        book.user_id,
        id,
        bookId,
        capitalKind,
        userId,
        capitalKind === "pnl" ? amount : Math.abs(amount),
        book.currency || "TWD",
        description,
        userId,
        String(fields.date || todayTaipeiYmd(nowMs)),
        nowMs,
      )
      .run();
    await notifyPortfolioSafe(env, bookId, nowMs);
    return { ok: true, ref: { kind, id, view_path: "/share" } };
  }

  if (kind === "portfolio_invest_buy" || kind === "portfolio_invest_sell") {
    return {
      ok: false,
      message:
        "共享投資簿目前只能新增資本異動，沒有簿內標的買賣，也不能順便把新標的加進該簿。",
      status: 400,
    };
  }

  if (kind === "loan_payoff") {
    const loanId = String(fields.loan_id || "");
    const loan = await db
      .prepare(
        `SELECT id, name, status, balance, debit_funding_id, principal_category_id,
                fee_category_id, interest_category_id, currency
           FROM loans WHERE user_id = ? AND id = ? AND is_deleted = 0`,
      )
      .bind(userId, loanId)
      .first<{
        id: string;
        name: string;
        status: string;
        balance: number;
        debit_funding_id: string;
        principal_category_id: string;
        fee_category_id: string | null;
        interest_category_id: string;
        currency: string;
      }>();
    if (!loan) return { ok: false, message: "找不到貸款", status: 409 };
    if (loan.status === "paid_off") {
      return { ok: false, message: "貸款已還清", status: 409 };
    }
    const principal = Number(fields.principal || fields.amount || 0);
    const fee = Number(fields.fee || 0);
    if (!(principal > 0) || principal > loan.balance + 1e-9) {
      return { ok: false, message: "還本金額無效", status: 400 };
    }
    const date = String(fields.date || todayTaipeiYmd(nowMs));
    const prepayId = `chat-${nowMs}`;
    const principalTxId = loanPrepayTxId(loan.id, prepayId, "principal");
    const feeCat = loan.fee_category_id || loan.interest_category_id;
    const feeTxId = loanPrepayTxId(loan.id, prepayId, "fee");
    const nextBal = Math.max(0, loan.balance - principal);
    await runAtomicBatch(db, [
      db
        .prepare(
          `INSERT INTO transactions
             (user_id, id, date, category_id, amount, source_funding_id, dest_funding_id,
              description, currency, exchange_rate, updated_at, is_deleted, kind)
           VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, 1, ?, 0, 'cash')`,
        )
        .bind(
          userId,
          principalTxId,
          date,
          loan.principal_category_id,
          -principal,
          loan.debit_funding_id,
          `貸款提前清償還本 ${loan.name}`,
          loan.currency || "TWD",
          nowMs,
        ),
      bumpFundingStatement(
        db,
        userId,
        loan.debit_funding_id,
        -principal,
        nowMs,
      ),
      fee > 0
        ? db
            .prepare(
              `INSERT INTO transactions
                 (user_id, id, date, category_id, amount, source_funding_id, dest_funding_id,
                  description, currency, exchange_rate, updated_at, is_deleted, kind)
               VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, 1, ?, 0, 'cash')`,
            )
            .bind(
              userId,
              feeTxId,
              date,
              feeCat,
              -fee,
              loan.debit_funding_id,
              `貸款提前清償手續費 ${loan.name}`,
              loan.currency || "TWD",
              nowMs,
            )
        : null,
      fee > 0
        ? bumpFundingStatement(db, userId, loan.debit_funding_id, -fee, nowMs)
        : null,
      db
        .prepare(
          `UPDATE loans SET balance = ?, status = ?, updated_at = ?
            WHERE user_id = ? AND id = ?`,
        )
        .bind(
          nextBal,
          nextBal <= 0 ? "paid_off" : loan.status,
          nowMs,
          userId,
          loan.id,
        ),
    ]);
    await notifyPersonalSafe(
      env,
      userId,
      ["transactions", "funding", "loans", "stats"],
      nowMs,
    );
    return {
      ok: true,
      ref: {
        kind,
        id: principalTxId,
        view_path: personalTxEditPath(principalTxId),
      },
    };
  }

  return { ok: false, message: "不支援的草稿種類", status: 400 };
}

function tankFilled(
  kind: ChatDraftKind,
  fields: Record<string, unknown>,
): boolean {
  if (
    kind === "personal_invest_buy" ||
    kind === "personal_invest_sell" ||
    kind === "personal_dividend_cash" ||
    kind === "personal_dividend_drip"
  ) {
    return Boolean(fields.cash_funding_id);
  }
  if (kind === "bank_bill_pay") return Boolean(fields.debit_funding_id);
  return Boolean(fields.source_funding_id);
}

export async function patchOwnedDraft(
  db: D1Database,
  userId: string,
  draftId: string,
  fields: Record<string, unknown>,
  nowMs = Date.now(),
): Promise<Response> {
  const row = await loadOwnedDraft(db, userId, draftId, nowMs);
  if (!row) return fail("找不到草稿", 404, "chat_draft_not_found");
  if (row.status === "expired") {
    return fail("草稿已過期", 409, "chat_draft_expired");
  }
  if (!isMutableDraft(row, nowMs)) {
    return fail(
      "草稿已無法改正",
      409,
      row.status === "cancelled" ? "chat_draft_cancelled" : undefined,
    );
  }
  for (const key of Object.keys(fields)) {
    if (RESTRICTED_PATCH_KEYS.has(key)) {
      return fail("不可改正這個欄位", 400);
    }
  }
  if (descriptionTooLong(fields.description)) {
    return fail("說明不可超過 200 字", 400);
  }
  const current = toDraftView(row);
  const merged = { ...current.fields, ...fields };
  const catalog = await loadPersonalCatalog(db, userId, row.kind);
  const resolved = await reresolveDraft(
    db,
    userId,
    row.kind,
    merged,
    nowMs,
    catalog,
  );
  const idKeys = [
    "source_funding_id",
    "dest_funding_id",
    "category_id",
    "instrument_id",
    "cash_funding_id",
    "ledger_id",
    "book_id",
    "loan_id",
    "bank_id",
    "debit_funding_id",
    "realized_category_id",
  ] as const;
  const ledgerKind =
    row.kind === "ledger_expense" || row.kind === "ledger_income";
  const owned = {
    source_funding_id: catalog.tanks.map((t) => t.id),
    dest_funding_id: catalog.tanks.map((t) => t.id),
    cash_funding_id: catalog.tanks.map((t) => t.id),
    debit_funding_id: catalog.tanks.map((t) => t.id),
    category_id: ledgerKind
      ? []
      : [...catalog.categories.map((c) => c.id), "system-transfer"],
    instrument_id: catalog.instruments.map((i) => i.id),
    ledger_id: catalog.ledgers.map((l) => l.id),
    book_id: catalog.books.map((b) => b.id),
    loan_id: catalog.loans.map((l) => l.id),
    bank_id: catalog.banks.map((b) => b.id),
    realized_category_id: catalog.categories.map((c) => c.id),
  } as const;
  for (const key of idKeys) {
    const value = fields[key];
    if (typeof value === "string" && value && owned[key].includes(value)) {
      resolved.fields[key] = value;
    }
  }
  if (
    ledgerKind &&
    typeof fields.category_id === "string" &&
    fields.category_id
  ) {
    const ledgerId =
      typeof resolved.fields.ledger_id === "string"
        ? resolved.fields.ledger_id
        : typeof current.fields.ledger_id === "string"
          ? current.fields.ledger_id
          : "";
    const ledgerCat = ledgerId
      ? await db
          .prepare(
            `SELECT id, name FROM ledger_categories
              WHERE ledger_id = ? AND id = ? AND is_deleted = 0`,
          )
          .bind(ledgerId, fields.category_id)
          .first<{ id: string; name: string }>()
      : null;
    if (!ledgerCat) return fail("科目不屬於這本帳本", 400);
    resolved.fields.category_id = ledgerCat.id;
    resolved.fields.category_name = ledgerCat.name;
  }
  if (
    ledgerKind &&
    typeof resolved.fields.ledger_id === "string" &&
    resolved.fields.category_id
  ) {
    const ledgerCat = await db
      .prepare(
        `SELECT id FROM ledger_categories
          WHERE ledger_id = ? AND id = ? AND is_deleted = 0`,
      )
      .bind(resolved.fields.ledger_id, resolved.fields.category_id)
      .first<{ id: string }>();
    if (!ledgerCat) {
      delete resolved.fields.category_id;
      if (!resolved.missing.includes("category"))
        resolved.missing.push("category");
    }
  }
  if (row.kind === "personal_cash" && resolved.fields.category_id) {
    const cashFlow =
      resolved.fields.cash_flow === "income" ? "income" : "expense";
    const category = catalog.categories.find(
      (item) => item.id === resolved.fields.category_id,
    );
    if (!category || category.type !== cashFlow) {
      delete resolved.fields.category_id;
      delete resolved.fields.category_name;
      if (!resolved.missing.includes("category"))
        resolved.missing.push("category");
    }
  }
  resolved.missing = resolved.missing.filter((label) => {
    if (label === "tank" && tankFilled(row.kind, resolved.fields)) return false;
    if (label === "category" && resolved.fields.category_id) return false;
    if (label === "realized_category" && resolved.fields.realized_category_id)
      return false;
    if (label === "instrument" && resolved.fields.instrument_id) return false;
    if (label === "ledger" && resolved.fields.ledger_id) return false;
    if (label === "book" && resolved.fields.book_id) return false;
    if (label === "loan" && resolved.fields.loan_id) return false;
    if (label === "bank" && resolved.fields.bank_id) return false;
    if (label === "source" && resolved.fields.source_funding_id) return false;
    if (label === "dest" && resolved.fields.dest_funding_id) return false;
    if (label === "quantity" && Number(resolved.fields.quantity) > 0)
      return false;
    if (
      label === "reinvest_quantity" &&
      Number(resolved.fields.reinvest_quantity) > 0
    )
      return false;
    if (
      label === "amount" &&
      (resolved.fields.amount || resolved.fields.principal)
    )
      return false;
    return true;
  });
  const next = await updateDraftPayload(db, userId, draftId, resolved, nowMs);
  if (!next) return fail("草稿已無法改正", 409);
  return jsonOk({ draft: next });
}

export async function cancelOwnedDraft(
  db: D1Database,
  userId: string,
  draftId: string,
  nowMs = Date.now(),
): Promise<Response> {
  const row = await loadOwnedDraft(db, userId, draftId, nowMs);
  if (!row) return fail("找不到草稿", 404, "chat_draft_not_found");
  if (row.status === "cancelled" || row.status === "expired") {
    return jsonOk({ draft: toDraftView(row) });
  }
  if (row.status !== "pending") return fail("草稿已無法取消", 409);
  const next = await markDraftStatus(
    db,
    userId,
    draftId,
    "cancelled",
    null,
    nowMs,
  );
  return jsonOk({ draft: next ? toDraftView(next) : toDraftView(row) });
}

async function rollbackConfirmedDraft(
  db: D1Database,
  userId: string,
  draftId: string,
): Promise<boolean> {
  try {
    await db
      .prepare(
        `UPDATE chat_event_drafts SET status = 'pending'
          WHERE id = ? AND user_id = ? AND status = 'confirmed' AND confirmed_ref IS NULL`,
      )
      .bind(draftId, userId)
      .run();
    return true;
  } catch {
    // 回退失敗時維持 confirmed 且無 ref，重播仍回 409，避免重複寫入。
    return false;
  }
}

async function recoverLandedRef(
  env: EnvBits,
  userId: string,
  draftId: string,
  kind: ChatDraftKind,
): Promise<ConfirmedRef | null> {
  if (
    kind !== "personal_cash" &&
    kind !== "personal_transfer" &&
    kind !== "ledger_expense" &&
    kind !== "ledger_income"
  ) {
    return null;
  }
  const id = await findIdempotentWrite(env.DB, userId, draftId);
  if (!id) return null;
  if (kind === "ledger_expense" || kind === "ledger_income") {
    return { kind, id, view_path: "/share" };
  }
  return { kind, id, view_path: personalTxEditPath(id) };
}

async function finalizeConfirmedDraft(
  env: EnvBits,
  userId: string,
  draftId: string,
  ref: ConfirmedRef,
  nowMs: number,
): Promise<Response> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const confirmed = await markDraftStatus(
        env.DB,
        userId,
        draftId,
        "confirmed",
        JSON.stringify(ref),
        nowMs,
      );
      if (confirmed?.confirmed_ref) {
        return jsonOk({ draft: toDraftView(confirmed), result: ref });
      }
    } catch {
      // 財務寫入已成功，重試寫入 confirmed_ref。
    }
  }
  return fail("財務資料已寫入，請再按一次確認以完成草稿", 500);
}

async function replayConfirmedDraft(
  env: EnvBits,
  userId: string,
  draftId: string,
  row: {
    kind: ChatDraftKind;
    created_at: number;
    confirmed_ref: string | null;
    payload: string;
    status: string;
    id: string;
    user_id: string;
    expires_at: number;
  },
  nowMs: number,
): Promise<Response> {
  const ref = parseConfirmedRef(row.confirmed_ref);
  if (ref) return jsonOk({ draft: toDraftView(row as never), result: ref });
  const recovered = await recoverLandedRef(env, userId, draftId, row.kind);
  if (recovered) {
    return finalizeConfirmedDraft(env, userId, draftId, recovered, nowMs);
  }
  return fail("草稿確認尚未完成", 409);
}

export async function confirmOwnedDraft(
  env: EnvBits,
  userId: string,
  draftId: string,
  nowMs = Date.now(),
  principal?: Principal,
): Promise<Response> {
  const actor =
    principal ??
    userSessionFromAuthUser({ id: userId, email: "", nickname: "" });
  const row = await loadOwnedDraft(env.DB, userId, draftId, nowMs);
  if (!row) return fail("找不到草稿", 404, "chat_draft_not_found");
  if (row.status === "confirmed") {
    return replayConfirmedDraft(env, userId, draftId, row, nowMs);
  }
  if (row.status === "cancelled" || row.status === "expired") {
    return fail(
      row.status === "expired" ? "草稿已過期" : "草稿已取消",
      409,
      row.status === "expired" ? "chat_draft_expired" : "chat_draft_cancelled",
    );
  }
  if (!isMutableDraft(row, nowMs)) {
    return fail("草稿已過期", 409, "chat_draft_expired");
  }
  const view = toDraftView(row);
  if (view.missing.length > 0) {
    return fail("草稿還缺必要欄位，請先改正", 400);
  }
  if (descriptionTooLong(view.fields.description)) {
    return fail("說明不可超過 200 字", 400);
  }
  const claimed = await env.DB.prepare(
    `UPDATE chat_event_drafts SET status = 'confirmed'
      WHERE id = ? AND user_id = ? AND status = 'pending'`,
  )
    .bind(draftId, userId)
    .run();
  if ((claimed.meta?.changes ?? 0) === 0) {
    const again = await loadOwnedDraft(env.DB, userId, draftId, nowMs);
    if (again?.status === "confirmed") {
      return replayConfirmedDraft(env, userId, draftId, again, nowMs);
    }
    return fail("草稿已無法確認", 409);
  }
  let written:
    | { ok: true; ref: ConfirmedRef }
    | { ok: false; message: string; status: number };
  try {
    written = await writeConfirmed(
      env,
      userId,
      row.kind,
      view.fields,
      nowMs,
      draftId,
      actor,
    );
  } catch {
    const recovered = await recoverLandedRef(env, userId, draftId, row.kind);
    if (recovered) {
      return finalizeConfirmedDraft(env, userId, draftId, recovered, nowMs);
    }
    const rolledBack = await rollbackConfirmedDraft(env.DB, userId, draftId);
    return fail(
      rolledBack ? "確認寫入失敗" : "確認寫入失敗，草稿狀態未能還原",
      500,
    );
  }
  if (!written.ok) {
    const recovered = await recoverLandedRef(env, userId, draftId, row.kind);
    if (recovered) {
      return finalizeConfirmedDraft(env, userId, draftId, recovered, nowMs);
    }
    await rollbackConfirmedDraft(env.DB, userId, draftId);
    return fail(written.message, written.status);
  }
  return finalizeConfirmedDraft(env, userId, draftId, written.ref, nowMs);
}
