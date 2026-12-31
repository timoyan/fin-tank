/** Confirmed writer for shared portfolio capital drafts. */
import { authorize } from "#fn/authz";
import { todayTaipeiYmd } from "#fn/mcp/projections";
import {
  findPortfolioBookById,
  getPortfolioMembership,
} from "#fn/portfolioBooks";
import {
  type ConfirmWriteContext,
  type ConfirmWriteResult,
  notifyPortfolioSafe,
} from "./helpers";

export async function writePortfolioCapital(
  ctx: ConfirmWriteContext,
): Promise<ConfirmWriteResult> {
  const { env, db, userId, kind, fields, description, nowMs, actor } = ctx;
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

export function writePortfolioInvestUnsupported(): ConfirmWriteResult {
  return {
    ok: false,
    message:
      "共享投資簿目前只能新增資本異動，沒有簿內標的買賣，也不能順便把新標的加進該簿。",
    status: 400,
  };
}
