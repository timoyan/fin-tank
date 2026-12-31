/** Propose a finance event as a pending draft. Never inserts into finance tables. */
import { isPlainObject, parseArgs } from "../chatReads/tools";
import { countPendingDrafts, createDraft } from "./drafts";
import { resolveBankBillPay } from "./propose/bankBillPay";
import { num, type ResolveContext, type ResolveOut } from "./propose/helpers";
import { resolveLedgerEntry } from "./propose/ledger";
import { resolveLoanPayoff } from "./propose/loanPayoff";
import {
  resolvePersonalCash,
  resolvePersonalTransfer,
} from "./propose/personalCash";
import { resolvePersonalInvest } from "./propose/personalInvest";
import {
  resolvePortfolioCapital,
  resolvePortfolioInvestUnsupported,
} from "./propose/portfolio";
import {
  clampDescription,
  loadPersonalCatalog,
  parseSpokenAmount,
  payableTanks,
  resolveDate,
} from "./resolve";
import {
  type ChatDraftKind,
  type ChatDraftPayload,
  type ChatDraftView,
  DRAFT_PENDING_CAP,
  isChatDraftKind,
} from "./types";

export const MASTER_DATA_REFUSAL =
  "聊聊這次不能新增或修改主檔（水箱、科目、標的、貸款契約、排程、新帳本或投資簿），也不能刪改既有紀錄、改市價、邀請成員或上傳收據。請到設定、個人或共享頁的既有入口處理。";

export const DRAFT_CAP_REFUSAL =
  "待確認草稿過多，請先確認或取消既有草稿後再記一筆。";

export const NO_PAYABLE_TANK_REFUSAL =
  "目前沒有可記帳的水箱，請先到設定建立水箱。";

const MASTER_KINDS = new Set([
  "create_tank",
  "create_category",
  "create_instrument",
  "create_loan",
  "create_ledger",
  "create_portfolio_book",
  "create_schedule",
  "delete",
  "update",
  "invite",
  "upload_receipt",
  "set_price",
]);

const KIND_ALIASES: Record<string, ChatDraftKind> = {
  personal_cash: "personal_cash",
  支出: "personal_cash",
  收入: "personal_cash",
  expense: "personal_cash",
  income: "personal_cash",
  cash: "personal_cash",
  現金: "personal_cash",
  personal_expense: "personal_cash",
  personal_income: "personal_cash",
  記帳: "personal_cash",
  personal_transfer: "personal_transfer",
  轉帳: "personal_transfer",
  transfer: "personal_transfer",
  bank_bill_pay: "bank_bill_pay",
  繳卡: "bank_bill_pay",
  卡費: "bank_bill_pay",
  bill: "bank_bill_pay",
  personal_invest_buy: "personal_invest_buy",
  買進: "personal_invest_buy",
  buy: "personal_invest_buy",
  personal_invest_sell: "personal_invest_sell",
  賣出: "personal_invest_sell",
  sell: "personal_invest_sell",
  personal_dividend_cash: "personal_dividend_cash",
  配息: "personal_dividend_cash",
  dividend: "personal_dividend_cash",
  personal_dividend_drip: "personal_dividend_drip",
  再投資: "personal_dividend_drip",
  drip: "personal_dividend_drip",
  ledger_expense: "ledger_expense",
  共享支出: "ledger_expense",
  ledger_income: "ledger_income",
  共享收入: "ledger_income",
  portfolio_capital: "portfolio_capital",
  增資: "portfolio_capital",
  減資: "portfolio_capital",
  資本: "portfolio_capital",
  portfolio_invest_buy: "portfolio_invest_buy",
  portfolio_invest_sell: "portfolio_invest_sell",
  loan_payoff: "loan_payoff",
  提前清償: "loan_payoff",
  清償: "loan_payoff",
};

function hasArg(args: Record<string, unknown>, key: string): boolean {
  const value = args[key];
  if (typeof value === "string") return value.trim().length > 0;
  if (typeof value === "number") return Number.isFinite(value);
  return value != null;
}

function looksLikePersonalCash(args: Record<string, unknown>): boolean {
  if (!hasArg(args, "amount") && !hasArg(args, "amount_text")) return false;
  if (
    !hasArg(args, "description") &&
    !hasArg(args, "tank") &&
    !hasArg(args, "tank_name")
  ) {
    return false;
  }
  return !(
    hasArg(args, "dest_tank") ||
    hasArg(args, "dest_tank_name") ||
    hasArg(args, "instrument") ||
    hasArg(args, "instrument_name") ||
    hasArg(args, "ledger") ||
    hasArg(args, "ledger_name") ||
    hasArg(args, "book") ||
    hasArg(args, "book_name") ||
    hasArg(args, "loan") ||
    hasArg(args, "loan_name")
  );
}

function inferChatDraftKind(
  args: Record<string, unknown>,
): ChatDraftKind | null {
  if (looksLikePersonalCash(args)) return "personal_cash";
  if (
    (hasArg(args, "dest_tank") || hasArg(args, "dest_tank_name")) &&
    (hasArg(args, "amount") || hasArg(args, "amount_text")) &&
    !hasArg(args, "instrument") &&
    !hasArg(args, "instrument_name") &&
    !hasArg(args, "ledger") &&
    !hasArg(args, "ledger_name") &&
    !hasArg(args, "book") &&
    !hasArg(args, "book_name") &&
    !hasArg(args, "loan") &&
    !hasArg(args, "loan_name")
  ) {
    return "personal_transfer";
  }
  if (
    (hasArg(args, "ledger") || hasArg(args, "ledger_name")) &&
    (hasArg(args, "amount") || hasArg(args, "amount_text")) &&
    !hasArg(args, "instrument") &&
    !hasArg(args, "book") &&
    !hasArg(args, "loan")
  ) {
    return args.cash_flow === "income" ? "ledger_income" : "ledger_expense";
  }
  if (
    (hasArg(args, "book") || hasArg(args, "book_name")) &&
    (hasArg(args, "amount") || hasArg(args, "amount_text")) &&
    !hasArg(args, "instrument")
  ) {
    return "portfolio_capital";
  }
  if (hasArg(args, "loan") || hasArg(args, "loan_name")) return "loan_payoff";
  return null;
}

export function resolveChatDraftKind(
  args: Record<string, unknown>,
): ChatDraftKind | null {
  const raw = args.kind;
  if (typeof raw === "string" && raw.trim()) {
    const key = raw.trim();
    const alias = KIND_ALIASES[key] ?? KIND_ALIASES[key.toLowerCase()];
    if (alias) return alias;
  }
  // kind 缺漏或無法辨識時，只要其他欄位能唯一對上事件種類，仍建立草稿。
  return inferChatDraftKind(args);
}

function withKindDefaults(
  args: Record<string, unknown>,
  kind: ChatDraftKind,
): Record<string, unknown> {
  const next: Record<string, unknown> = { ...args, kind };
  if (kind !== "personal_cash" || hasArg(next, "cash_flow")) return next;
  const raw =
    typeof args.kind === "string" ? args.kind.trim().toLowerCase() : "";
  if (raw === "收入" || raw === "income" || raw === "personal_income") {
    next.cash_flow = "income";
  }
  if (raw === "支出" || raw === "expense" || raw === "personal_expense") {
    next.cash_flow = "expense";
  }
  return next;
}

const STRONG_WRITE_HINT =
  /幫我記|記一筆|記帳|入帳|幫我繳|提前清償|買進|賣出|買了|賣了|增資|減資|(?:^|[,;.!?]\s*|\b(?:please|want\s+to|help\s+me)\s+)record\b|\b(?:add\s+expense|add\s+income|create\s+draft|log\s+(?:an?\s+|this\s+|the\s+|my\s+)?(?:expense|income|transaction|entry|spend|payment)|pay\s+off)\b|記録して|記帳|登録して|買った|売った|返済|기록해|적어줘|추가해|샀어|팔았어|상환/i;
const WEAK_WRITE_HINT =
  /記錄|紀錄|轉|繳|配息|花了|\b(?:log|bought|sold|paid|spent|transferred|dividend)\b|払った|使った|振替|配当|入金|出金|냈어|썼어|이체|배당|입금|출금/i;
const DATE_TOKEN =
  /\b\d{4}[-/.]\d{1,2}(?:[-/.]\d{1,2})?\b|\b\d+\s*(?:months?|days?|years?)\b|\d+\s*(?:個月|月|號|日|年|か月|ヶ月|週間|개월|년|월|일)|[一二三四五六七八九十]+(?:個月|月|號|日|年)/gi;
const ENGLISH_READ_VERB_RE = /^(?:show|find|list|view|check|get|search)\b/i;
const QUESTION_GUARD_RE =
  /怎麼|如何|\b(?:how\s+to|how\s+do\s+i|what\s+is|what's|how\s+much|how\s+is)\b|どうやって|方法|いくら|어떻게|얼마/i;
const QUERY_HINT_RE =
  /多少|比較兇|還剩|進度|餘額|如何|怎樣|怎麼|花多少|^(?:show|find|list|view|check|get|search)\b|\b(?:how\s+to|how\s+do\s+i|how\s+much|how\s+is|what\s+is|what's|balance|remaining|spent|total|summary)\b|いくら|残高|残り|合計|どうやって|どう|進捗|얼마|잔액|남은|합계|어떻게|어때|진행/i;

function hasRecordAmount(text: string): boolean {
  const stripped = text.replace(DATE_TOKEN, " ");
  if (/\d/.test(stripped)) return true;
  if (
    /(?:[1-9]\d*|[二三四五六七八九十百千]+)\s*(?:元|塊|股|張|萬)/.test(stripped)
  ) {
    return true;
  }
  // 排除「一共」這類虛詞裡的「一」，其餘中文數字仍視為金額或數量。
  return /[二三四五六七八九十百千萬]/.test(stripped);
}

export function chatLooksLikeWrite(text: string): boolean {
  const t = text.trim();
  if (ENGLISH_READ_VERB_RE.test(t)) return false;
  // 沒有金額的教學或查詢句即使出現記帳／買進／賣出，也不當寫入。
  if (QUESTION_GUARD_RE.test(t) && !hasRecordAmount(t)) return false;
  if (STRONG_WRITE_HINT.test(t)) return true;
  return WEAK_WRITE_HINT.test(t) && hasRecordAmount(t);
}

export function chatLooksLikeQuery(text: string): boolean {
  const t = text.trim();
  if (chatLooksLikeWrite(t)) return false;
  return QUERY_HINT_RE.test(t);
}

export function chatWriteTools() {
  return [
    {
      type: "function" as const,
      function: {
        name: "propose_finance_event",
        description:
          "把口語記帳整理成待確認草稿。不可寫入財務表。kind 必須是允許的財務事件。名稱用水箱／科目／標的／帳本／貸款的顯示名稱，不要填內部 id。水箱請用可區分的顯示名稱（含銀行），例如「國泰世華銀行 · 活存」。日期可用 YYYY-MM-DD、今天、昨天或 12/25。",
        parameters: {
          type: "object",
          properties: {
            kind: { type: "string" },
            amount: { type: "number" },
            amount_text: { type: "string" },
            date: { type: "string" },
            description: { type: "string" },
            tank: { type: "string" },
            dest_tank: { type: "string" },
            category: { type: "string" },
            cash_flow: { type: "string" },
            instrument: { type: "string" },
            quantity: { type: "number" },
            price: { type: "number" },
            fee: { type: "number" },
            reinvest_quantity: { type: "number" },
            realized_category: { type: "string" },
            ledger: { type: "string" },
            book: { type: "string" },
            loan: { type: "string" },
            bank: { type: "string" },
            bill_year_month: { type: "string" },
            capital_kind: { type: "string" },
            principal: { type: "number" },
          },
        },
      },
    },
  ];
}

export async function resolveProposal(
  db: D1Database,
  userId: string,
  kind: ChatDraftKind,
  args: Record<string, unknown>,
  nowMs = Date.now(),
  userText?: unknown,
  preloadedCatalog?: Awaited<ReturnType<typeof loadPersonalCatalog>>,
): Promise<ResolveOut> {
  const catalog =
    preloadedCatalog ?? (await loadPersonalCatalog(db, userId, kind));
  const ctx: ResolveContext = {
    db,
    userId,
    kind,
    args,
    catalog,
    fields: {
      date: resolveDate(args.date, nowMs, userText),
      description: clampDescription(args.description),
    },
    missing: [],
    choices: {},
    amount: num(args, "amount") ?? parseSpokenAmount(args.amount_text),
    userText,
  };
  switch (kind) {
    case "personal_cash":
      return resolvePersonalCash(ctx);
    case "personal_transfer":
      return resolvePersonalTransfer(ctx);
    case "bank_bill_pay":
      return resolveBankBillPay(ctx);
    case "personal_invest_buy":
    case "personal_invest_sell":
    case "personal_dividend_cash":
    case "personal_dividend_drip":
      return resolvePersonalInvest(ctx);
    case "ledger_expense":
    case "ledger_income":
      return resolveLedgerEntry(ctx);
    case "portfolio_capital":
      return resolvePortfolioCapital(ctx);
    case "portfolio_invest_buy":
    case "portfolio_invest_sell":
      return resolvePortfolioInvestUnsupported(ctx);
    case "loan_payoff":
      return resolveLoanPayoff(ctx);
    default:
      return { fields: ctx.fields, missing: ctx.missing, choices: ctx.choices };
  }
}

export async function proposeFinanceEvent(
  db: D1Database,
  userId: string,
  rawArgs: unknown,
  nowMs = Date.now(),
  userText?: unknown,
): Promise<
  { ok: true; draft: ChatDraftView } | { ok: false; message: string }
> {
  const parsed =
    parseArgs(rawArgs) ?? (isPlainObject(rawArgs) ? rawArgs : null);
  if (!parsed) return { ok: false, message: "參數不是 JSON" };
  const kindRaw = parsed.kind;
  if (typeof kindRaw === "string" && MASTER_KINDS.has(kindRaw)) {
    return { ok: false, message: MASTER_DATA_REFUSAL };
  }
  const resolvedKind = resolveChatDraftKind(parsed);
  if (!resolvedKind || !isChatDraftKind(resolvedKind)) {
    return { ok: false, message: "無法判斷要新增哪一種財務事件，請再說一次。" };
  }
  const args = withKindDefaults(parsed, resolvedKind);
  const catalog = await loadPersonalCatalog(db, userId, resolvedKind);
  if (
    (resolvedKind === "personal_cash" ||
      resolvedKind === "personal_transfer") &&
    payableTanks(catalog.tanks, {
      allowCreditCard: resolvedKind === "personal_cash",
    }).length === 0
  ) {
    return {
      ok: false,
      message: NO_PAYABLE_TANK_REFUSAL,
    };
  }
  // 先擋上限只為提早回中文錯誤；真正上限以 createDraft 為準，避免並發多寫一筆。
  if ((await countPendingDrafts(db, userId, nowMs)) >= DRAFT_PENDING_CAP) {
    return { ok: false, message: DRAFT_CAP_REFUSAL };
  }
  const resolved = await resolveProposal(
    db,
    userId,
    resolvedKind,
    args,
    nowMs,
    userText,
    catalog,
  );
  if (resolved.fields.unsupported) {
    return { ok: false, message: String(resolved.fields.unsupported) };
  }
  try {
    const draft = await createDraft(db, {
      userId,
      kind: resolvedKind,
      payload: resolved,
      nowMs,
    });
    return { ok: true, draft };
  } catch (error) {
    if (error instanceof Error && error.message === "draft pending cap") {
      return { ok: false, message: DRAFT_CAP_REFUSAL };
    }
    throw error;
  }
}

export async function reresolveDraft(
  db: D1Database,
  userId: string,
  kind: ChatDraftKind,
  fields: Record<string, unknown>,
  nowMs = Date.now(),
  preloadedCatalog?: Awaited<ReturnType<typeof loadPersonalCatalog>>,
): Promise<ChatDraftPayload> {
  return resolveProposal(
    db,
    userId,
    kind,
    fieldsToArgs(fields),
    nowMs,
    undefined,
    preloadedCatalog,
  );
}

function fieldsToArgs(
  fields: Record<string, unknown>,
): Record<string, unknown> {
  return {
    ...fields,
    tank: fields.tank_name ?? fields.tank,
    dest_tank: fields.dest_tank_name ?? fields.dest_tank,
    category: fields.category_name ?? fields.category,
    instrument: fields.instrument_name ?? fields.instrument,
    ledger: fields.ledger_name ?? fields.ledger,
    book: fields.book_name ?? fields.book,
    loan: fields.loan_name ?? fields.loan,
    bank: fields.bank_name ?? fields.bank,
    realized_category:
      fields.realized_category_name ?? fields.realized_category,
    amount: fields.amount ?? fields.principal,
    amount_text: fields.amount_text,
    cash_flow: fields.cash_flow,
    quantity: fields.quantity,
    reinvest_quantity: fields.reinvest_quantity,
    fee: fields.fee,
    capital_kind: fields.capital_kind,
  };
}
