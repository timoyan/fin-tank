/** Confirmed writer for personal cash and transfer drafts. */
import { loadPersonalCatalog, payableTanks } from "#fn/chatWrites/resolve";
import {
  createPersonalTransaction,
  personalTxEditPath,
} from "#fn/mcp/createTransaction";
import {
  type ConfirmWriteContext,
  type ConfirmWriteResult,
  ensureChatGrant,
  findIdempotentWrite,
} from "./helpers";

type PersonalCatalog = Awaited<ReturnType<typeof loadPersonalCatalog>>;

function validateCashFields(
  catalog: PersonalCatalog,
  fields: Record<string, unknown>,
  sourceId: string,
): ConfirmWriteResult | null {
  const source = catalog.tanks.find((tank) => tank.id === sourceId);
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
  return null;
}

function validateTransferFields(
  catalog: PersonalCatalog,
  fields: Record<string, unknown>,
  sourceId: string,
): ConfirmWriteResult | null {
  const allowed = payableTanks(catalog.tanks);
  const source = catalog.tanks.find((tank) => tank.id === sourceId);
  const destId = String(fields.dest_funding_id || "");
  const dest = catalog.tanks.find((tank) => tank.id === destId);
  const sourceAllowed = source && allowed.some((tank) => tank.id === source.id);
  const destAllowed = dest && allowed.some((tank) => tank.id === dest.id);
  if (!sourceAllowed || !destAllowed) {
    return { ok: false, message: "轉帳水箱不可用", status: 409 };
  }
  return null;
}

export async function writePersonalCashOrTransfer(
  ctx: ConfirmWriteContext,
): Promise<ConfirmWriteResult> {
  const { env, db, userId, kind, fields, description, nowMs, draftId } = ctx;
  const catalog = await loadPersonalCatalog(db, userId, kind);
  const sourceId = String(fields.source_funding_id || "");
  const validationError =
    kind === "personal_cash"
      ? validateCashFields(catalog, fields, sourceId)
      : validateTransferFields(catalog, fields, sourceId);
  if (validationError) return validationError;

  const grantId = await ensureChatGrant(db, userId);
  const isTransfer = kind === "personal_transfer";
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
        dest_funding_id: isTransfer
          ? String(fields.dest_funding_id || "")
          : null,
        category_id: isTransfer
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
