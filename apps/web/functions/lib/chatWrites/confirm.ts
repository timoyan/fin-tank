/** Confirm / patch / cancel chat drafts. Writes D1 only after the owner confirms. */
import { jsonError, jsonOk } from "#fn/auth";
import { authorize, type Principal, userSessionFromAuthUser } from "#fn/authz";
import { personalTxEditPath } from "#fn/mcp/createTransaction";
import { writeBankBillPay } from "./confirm/bankBillPay";
import {
  type ConfirmWriteContext,
  type ConfirmWriteResult,
  type EnvBits,
  ensureChatGrant,
  findIdempotentWrite,
} from "./confirm/helpers";
import { writeLedgerEntry } from "./confirm/ledger";
import { writeLoanPayoff } from "./confirm/loanPayoff";
import { writePersonalCashOrTransfer } from "./confirm/personalCash";
import { writePersonalInvest } from "./confirm/personalInvest";
import {
  writePortfolioCapital,
  writePortfolioInvestUnsupported,
} from "./confirm/portfolio";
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
} from "./resolve";
import type {
  ChatDraftKind,
  ChatDraftPayload,
  ChatDraftView,
  ConfirmedRef,
} from "./types";

export { ensureChatGrant };

const RESTRICTED_PATCH_KEYS = new Set([
  "id",
  "user_id",
  "kind",
  "status",
  "confirmed_ref",
  "missing",
  "choices",
]);

const SHARED_WRITE_KINDS = new Set<ChatDraftKind>([
  "ledger_expense",
  "ledger_income",
  "portfolio_capital",
  "portfolio_invest_buy",
  "portfolio_invest_sell",
]);

function fail(message: string, status: number, code?: string): Response {
  return jsonError(message, status, code);
}

async function writeConfirmed(
  env: EnvBits,
  userId: string,
  kind: ChatDraftKind,
  fields: Record<string, unknown>,
  nowMs: number,
  draftId: string,
  actor: Principal,
): Promise<ConfirmWriteResult> {
  if (
    !SHARED_WRITE_KINDS.has(kind) &&
    !authorize(actor, "personal.tx.write", {
      kind: "personal",
      ownerUserId: userId,
    }).allow
  ) {
    return { ok: false, message: "沒有權限執行此操作", status: 403 };
  }
  const ctx: ConfirmWriteContext = {
    env,
    db: env.DB,
    userId,
    kind,
    fields,
    description: clampDescription(fields.description),
    nowMs,
    draftId,
    actor,
  };
  switch (kind) {
    case "personal_cash":
    case "personal_transfer":
      return writePersonalCashOrTransfer(ctx);
    case "bank_bill_pay":
      return writeBankBillPay(ctx);
    case "personal_invest_buy":
    case "personal_invest_sell":
    case "personal_dividend_cash":
    case "personal_dividend_drip":
      return writePersonalInvest(ctx);
    case "ledger_expense":
    case "ledger_income":
      return writeLedgerEntry(ctx);
    case "portfolio_capital":
      return writePortfolioCapital(ctx);
    case "portfolio_invest_buy":
    case "portfolio_invest_sell":
      return writePortfolioInvestUnsupported();
    case "loan_payoff":
      return writeLoanPayoff(ctx);
    default:
      return { ok: false, message: "不支援的草稿種類", status: 400 };
  }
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

type OwnedDraftRow = NonNullable<Awaited<ReturnType<typeof loadOwnedDraft>>>;
type PersonalCatalog = Awaited<ReturnType<typeof loadPersonalCatalog>>;

const PATCH_ID_KEYS = [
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

const MISSING_LABEL_RESOLVERS: Record<
  string,
  (kind: ChatDraftKind, fields: Record<string, unknown>) => boolean
> = {
  tank: tankFilled,
  category: (_kind, fields) => Boolean(fields.category_id),
  realized_category: (_kind, fields) => Boolean(fields.realized_category_id),
  instrument: (_kind, fields) => Boolean(fields.instrument_id),
  ledger: (_kind, fields) => Boolean(fields.ledger_id),
  book: (_kind, fields) => Boolean(fields.book_id),
  loan: (_kind, fields) => Boolean(fields.loan_id),
  bank: (_kind, fields) => Boolean(fields.bank_id),
  source: (_kind, fields) => Boolean(fields.source_funding_id),
  dest: (_kind, fields) => Boolean(fields.dest_funding_id),
  quantity: (_kind, fields) => Number(fields.quantity) > 0,
  reinvest_quantity: (_kind, fields) => Number(fields.reinvest_quantity) > 0,
  amount: (_kind, fields) => Boolean(fields.amount || fields.principal),
};

function validatePatchRequest(
  fields: Record<string, unknown>,
): Response | null {
  for (const key of Object.keys(fields)) {
    if (RESTRICTED_PATCH_KEYS.has(key)) {
      return fail("不可改正這個欄位", 400);
    }
  }
  if (descriptionTooLong(fields.description)) {
    return fail("說明不可超過 200 字", 400);
  }
  return null;
}

function applyOwnedIds(
  resolvedFields: Record<string, unknown>,
  patchFields: Record<string, unknown>,
  catalog: PersonalCatalog,
  ledgerKind: boolean,
): void {
  const tankIds = catalog.tanks.map((t) => t.id);
  const owned = {
    source_funding_id: tankIds,
    dest_funding_id: tankIds,
    cash_funding_id: tankIds,
    debit_funding_id: tankIds,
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
  for (const key of PATCH_ID_KEYS) {
    const value = patchFields[key];
    if (typeof value === "string" && value && owned[key].includes(value)) {
      resolvedFields[key] = value;
    }
  }
}

async function reconcileLedgerCategory(
  db: D1Database,
  resolved: ChatDraftPayload,
  currentFields: Record<string, unknown>,
  patchFields: Record<string, unknown>,
): Promise<Response | null> {
  if (typeof patchFields.category_id === "string" && patchFields.category_id) {
    const ledgerId =
      typeof resolved.fields.ledger_id === "string"
        ? resolved.fields.ledger_id
        : typeof currentFields.ledger_id === "string"
          ? currentFields.ledger_id
          : "";
    const ledgerCat = ledgerId
      ? await db
          .prepare(
            `SELECT id, name FROM ledger_categories
              WHERE ledger_id = ? AND id = ? AND is_deleted = 0`,
          )
          .bind(ledgerId, patchFields.category_id)
          .first<{ id: string; name: string }>()
      : null;
    if (!ledgerCat) return fail("科目不屬於這本帳本", 400);
    resolved.fields.category_id = ledgerCat.id;
    resolved.fields.category_name = ledgerCat.name;
  }
  if (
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
      if (!resolved.missing.includes("category")) {
        resolved.missing.push("category");
      }
    }
  }
  return null;
}

function reconcilePersonalCashCategory(
  resolved: ChatDraftPayload,
  catalog: PersonalCatalog,
): void {
  if (!resolved.fields.category_id) return;
  const cashFlow =
    resolved.fields.cash_flow === "income" ? "income" : "expense";
  const category = catalog.categories.find(
    (item) => item.id === resolved.fields.category_id,
  );
  if (!category || category.type !== cashFlow) {
    delete resolved.fields.category_id;
    delete resolved.fields.category_name;
    if (!resolved.missing.includes("category")) {
      resolved.missing.push("category");
    }
  }
}

function pruneResolvedMissing(
  kind: ChatDraftKind,
  missing: string[],
  fields: Record<string, unknown>,
): string[] {
  return missing.filter(
    (label) => !MISSING_LABEL_RESOLVERS[label]?.(kind, fields),
  );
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
  const requestError = validatePatchRequest(fields);
  if (requestError) return requestError;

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
  const ledgerKind =
    row.kind === "ledger_expense" || row.kind === "ledger_income";
  applyOwnedIds(resolved.fields, fields, catalog, ledgerKind);

  if (ledgerKind) {
    const ledgerError = await reconcileLedgerCategory(
      db,
      resolved,
      current.fields,
      fields,
    );
    if (ledgerError) return ledgerError;
  }
  if (row.kind === "personal_cash") {
    reconcilePersonalCashCategory(resolved, catalog);
  }
  resolved.missing = pruneResolvedMissing(
    row.kind,
    resolved.missing,
    resolved.fields,
  );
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

async function validateConfirmableDraft(
  env: EnvBits,
  userId: string,
  draftId: string,
  nowMs: number,
): Promise<
  | { kind: "done"; response: Response }
  | { kind: "ready"; row: OwnedDraftRow; view: ChatDraftView }
> {
  const row = await loadOwnedDraft(env.DB, userId, draftId, nowMs);
  if (!row) {
    return {
      kind: "done",
      response: fail("找不到草稿", 404, "chat_draft_not_found"),
    };
  }
  if (row.status === "confirmed") {
    return {
      kind: "done",
      response: await replayConfirmedDraft(env, userId, draftId, row, nowMs),
    };
  }
  if (row.status === "cancelled" || row.status === "expired") {
    const expired = row.status === "expired";
    return {
      kind: "done",
      response: fail(
        expired ? "草稿已過期" : "草稿已取消",
        409,
        expired ? "chat_draft_expired" : "chat_draft_cancelled",
      ),
    };
  }
  if (!isMutableDraft(row, nowMs)) {
    return {
      kind: "done",
      response: fail("草稿已過期", 409, "chat_draft_expired"),
    };
  }
  const view = toDraftView(row);
  if (view.missing.length > 0) {
    return {
      kind: "done",
      response: fail("草稿還缺必要欄位，請先改正", 400),
    };
  }
  if (descriptionTooLong(view.fields.description)) {
    return {
      kind: "done",
      response: fail("說明不可超過 200 字", 400),
    };
  }
  return { kind: "ready", row, view };
}

async function executeConfirmedWrite(
  env: EnvBits,
  userId: string,
  draftId: string,
  kind: ChatDraftKind,
  fields: Record<string, unknown>,
  nowMs: number,
  actor: Principal,
): Promise<Response> {
  let written: ConfirmWriteResult;
  try {
    written = await writeConfirmed(
      env,
      userId,
      kind,
      fields,
      nowMs,
      draftId,
      actor,
    );
  } catch {
    const recovered = await recoverLandedRef(env, userId, draftId, kind);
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
    const recovered = await recoverLandedRef(env, userId, draftId, kind);
    if (recovered) {
      return finalizeConfirmedDraft(env, userId, draftId, recovered, nowMs);
    }
    await rollbackConfirmedDraft(env.DB, userId, draftId);
    return fail(written.message, written.status);
  }
  return finalizeConfirmedDraft(env, userId, draftId, written.ref, nowMs);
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
  const checked = await validateConfirmableDraft(env, userId, draftId, nowMs);
  if (checked.kind === "done") return checked.response;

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
  return executeConfirmedWrite(
    env,
    userId,
    draftId,
    checked.row.kind,
    checked.view.fields,
    nowMs,
    actor,
  );
}
