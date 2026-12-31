import { utcInstantToLocalYmd } from "@/shared/model/finance/scheduleTime";
import type { ChatDraftCardModel } from "../chatHelpers";

const FIELD_LABEL: Record<string, string> = {
  date: "日期",
  amount: "金額",
  principal: "還本",
  cash_flow: "類型",
  tank_name: "水箱",
  dest_tank_name: "轉入水箱",
  category_name: "科目",
  realized_category_name: "已實現損益科目",
  description: "說明",
  instrument_name: "標的",
  quantity: "數量",
  reinvest_quantity: "再投資股數",
  fee: "手續費",
  ledger_name: "帳本",
  book_name: "投資簿",
  loan_name: "貸款",
  bank_name: "銀行",
  bill_year_month: "帳單月份",
  capital_kind: "資本類型",
};

export const CHOICE_NAME_KEY: Record<string, string> = {
  tank: "tank_name",
  source: "tank_name",
  dest: "dest_tank_name",
  category: "category_name",
  realized_category: "realized_category_name",
  instrument: "instrument_name",
  ledger: "ledger_name",
  book: "book_name",
  loan: "loan_name",
  bank: "bank_name",
};

const SUMMARY_SKIP = new Set([
  "date",
  "amount",
  "principal",
  "description",
  "quantity",
  "reinvest_quantity",
  "cash_flow",
  "capital_kind",
  "tank_name",
  "dest_tank_name",
  "category_name",
  "realized_category_name",
  "instrument_name",
  "ledger_name",
  "book_name",
  "loan_name",
  "bank_name",
]);

export const FIELD_GAP = "var(--ft-space-2)";
export const LABEL_MIN_W = "calc(var(--ft-space-7) * 4 + var(--ft-space-3))";

export interface DraftDirtyFlags {
  date: boolean;
  description: boolean;
  amount: boolean;
  quantity: boolean;
  reinvest: boolean;
}

export interface DraftInputValues {
  date: string;
  description: string;
  amount: string;
  quantity: string;
  reinvest: string;
}

export interface DraftSettledInfo {
  status: "confirmed" | "cancelled";
  viewPath?: string;
}

export interface DraftChoiceOption {
  value: string;
  label: string;
}

export function createCleanDirtyFlags(): DraftDirtyFlags {
  return {
    date: false,
    description: false,
    amount: false,
    quantity: false,
    reinvest: false,
  };
}

export function getCapitalKindOptions(t: (key: string) => string) {
  return [
    { value: "contribute", label: t("draft.capitalKinds.contribute") },
    { value: "withdraw", label: t("draft.capitalKinds.withdraw") },
    { value: "pnl", label: t("draft.capitalKinds.pnl") },
  ];
}

export function getCashFlowOptions(t: (key: string) => string) {
  return [
    { value: "expense", label: t("draft.cashFlows.expense") },
    { value: "income", label: t("draft.cashFlows.income") },
  ];
}

const KIND_CHOICE_LABELS: Record<string, string[]> = {
  personal_cash: ["tank", "category"],
  personal_transfer: ["source", "dest"],
  bank_bill_pay: ["bank", "tank"],
  personal_invest_sell: ["instrument", "tank", "realized_category"],
  personal_invest_buy: ["instrument", "tank"],
  personal_dividend_cash: ["instrument", "tank"],
  personal_dividend_drip: ["instrument", "tank"],
  ledger_expense: ["ledger", "category"],
  ledger_income: ["ledger", "category"],
  portfolio_capital: ["book"],
  loan_payoff: ["loan"],
};

export function choiceLabelsForKind(kind: string): string[] {
  return KIND_CHOICE_LABELS[kind] ?? [];
}

function tankIdKey(kind: string): string {
  if (
    kind.startsWith("personal_invest") ||
    kind.startsWith("personal_dividend")
  ) {
    return "cash_funding_id";
  }
  if (kind === "bank_bill_pay") return "debit_funding_id";
  return "source_funding_id";
}

const CHOICE_ID_KEYS: Record<string, string> = {
  category: "category_id",
  realized_category: "realized_category_id",
  instrument: "instrument_id",
  ledger: "ledger_id",
  book: "book_id",
  loan: "loan_id",
  bank: "bank_id",
  source: "source_funding_id",
};

export function choiceIdKey(kind: string, label: string): string {
  if (label === "tank") return tankIdKey(kind);
  return CHOICE_ID_KEYS[label] ?? "dest_funding_id";
}

function todayTaipeiYmd(): string {
  return utcInstantToLocalYmd(Date.now(), "Asia/Taipei");
}

function draftDateValue(fields: Record<string, unknown>): string {
  const raw = String(fields.date ?? "").trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : todayTaipeiYmd();
}

export function amountValue(fields: Record<string, unknown>): string {
  const raw = fields.amount ?? fields.principal ?? "";
  return raw === "" || raw == null ? "" : String(raw);
}

export function createInitialInputValues(
  fields: Record<string, unknown>,
): DraftInputValues {
  return {
    date: draftDateValue(fields),
    description: String(fields.description ?? ""),
    amount: amountValue(fields),
    quantity: String(fields.quantity ?? ""),
    reinvest: String(fields.reinvest_quantity ?? ""),
  };
}

export function mergeSyncedInputs(
  prev: DraftInputValues,
  fields: Record<string, unknown>,
  dirty: DraftDirtyFlags,
  keys?: readonly string[],
): DraftInputValues {
  const allow = (key: string) => !keys || keys.includes(key);
  const next: DraftInputValues = { ...prev };
  if (allow("date") && !dirty.date) {
    next.date = draftDateValue(fields);
  }
  if (allow("description") && !dirty.description) {
    next.description = String(fields.description ?? "");
  }
  if ((allow("amount") || allow("principal")) && !dirty.amount) {
    next.amount = amountValue(fields);
  }
  if (allow("quantity") && !dirty.quantity) {
    next.quantity = String(fields.quantity ?? "");
  }
  if (allow("reinvest_quantity") && !dirty.reinvest) {
    next.reinvest = String(fields.reinvest_quantity ?? "");
  }
  return next;
}

export function updateDirtyAfterSync(
  dirty: DraftDirtyFlags,
  inputs: DraftInputValues,
  fields: Record<string, unknown>,
  keys: readonly string[],
): void {
  if (keys.includes("date") && inputs.date === draftDateValue(fields)) {
    dirty.date = false;
  }
  if (
    keys.includes("description") &&
    inputs.description === String(fields.description ?? "")
  ) {
    dirty.description = false;
  }
  if (
    (keys.includes("amount") || keys.includes("principal")) &&
    inputs.amount === amountValue(fields)
  ) {
    dirty.amount = false;
  }
  if (
    keys.includes("quantity") &&
    inputs.quantity === String(fields.quantity ?? "")
  ) {
    dirty.quantity = false;
  }
  if (
    keys.includes("reinvest_quantity") &&
    inputs.reinvest === String(fields.reinvest_quantity ?? "")
  ) {
    dirty.reinvest = false;
  }
}

export function applyDirtyFields(
  mergedFields: Record<string, unknown>,
  localFields: Record<string, unknown>,
  dirty: DraftDirtyFlags,
): void {
  if (dirty.description) mergedFields.description = localFields.description;
  if (dirty.amount) {
    mergedFields.amount = localFields.amount;
    mergedFields.principal = localFields.principal;
  }
  if (dirty.quantity) mergedFields.quantity = localFields.quantity;
  if (dirty.reinvest) {
    mergedFields.reinvest_quantity = localFields.reinvest_quantity;
  }
  if (dirty.date) mergedFields.date = localFields.date;
}

export function draftsEqual(
  a: ChatDraftCardModel,
  b: ChatDraftCardModel,
): boolean {
  return (
    a.id === b.id &&
    a.kind === b.kind &&
    a.status === b.status &&
    a.expires_at === b.expires_at &&
    JSON.stringify(a.fields) === JSON.stringify(b.fields) &&
    JSON.stringify(a.missing) === JSON.stringify(b.missing) &&
    JSON.stringify(a.choices) === JSON.stringify(b.choices)
  );
}

export async function readJsonBody<T>(res: Response): Promise<T | null> {
  try {
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export function isExpiredOrCancelledResponse(
  status: number,
  body: { error?: string; code?: string } | null,
): boolean {
  if (status !== 409) return false;
  const rawErr = typeof body?.error === "string" ? body.error : "";
  return (
    body?.code === "chat_draft_expired" ||
    body?.code === "chat_draft_cancelled" ||
    rawErr.includes("過期") ||
    rawErr.includes("取消")
  );
}

export function buildChoiceOptions(
  choices: ChatDraftCardModel["choices"],
): Record<string, DraftChoiceOption[]> {
  const out: Record<string, DraftChoiceOption[]> = {};
  for (const [label, rows] of Object.entries(choices)) {
    out[label] = rows.map((row) => ({ value: row.id, label: row.name }));
  }
  return out;
}

export function getShownSummaryEntries(
  fields: Record<string, unknown>,
): Array<[string, string]> {
  return Object.entries(FIELD_LABEL).filter(
    ([key]) =>
      !SUMMARY_SKIP.has(key) && fields[key] != null && fields[key] !== "",
  );
}
