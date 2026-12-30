/** Propose a finance event as a pending draft. Never inserts into finance tables. */
import { isPlainObject, parseArgs } from "../chatReads/tools";
import { countPendingDrafts, createDraft } from "./drafts";
import {
  type ChatTankMatchRow,
  choicesOf,
  clampDescription,
  formatChatTankLabel,
  loadPersonalCatalog,
  matchByName,
  matchTank,
  matchTankFromUtterance,
  parsePnlAmount,
  parseSpokenAmount,
  payableTanks,
  resolveDate,
  tankChoices,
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

function str(args: Record<string, unknown>, key: string): string | undefined {
  const v = args[key];
  return typeof v === "string" && v.trim() ? v.trim() : undefined;
}

function num(args: Record<string, unknown>, key: string): number | null {
  const parsed = parseSpokenAmount(args[key] ?? args[`${key}_text`]);
  return parsed;
}

type ResolveOut = {
  fields: Record<string, unknown>;
  missing: string[];
  choices: ChatDraftPayload["choices"];
};

function pickNamed(
  label: string,
  rows: { id: string; name: string }[],
  raw: unknown,
  fields: Record<string, unknown>,
  missing: string[],
  choices: ChatDraftPayload["choices"],
  idKey: string,
  nameKey: string,
  fallbackSingle: boolean,
): void {
  const matched = matchByName(rows, raw);
  if (matched.status === "unique") {
    fields[idKey] = matched.row.id;
    fields[nameKey] = matched.row.name;
    // 唯一對上後仍帶出完整可選清單，讓使用者確認前能改正。
    if (rows.length > 0) choices[label] = choicesOf(rows);
    return;
  }
  if (matched.status === "many") {
    missing.push(label);
    choices[label] = choicesOf(matched.rows);
    return;
  }
  if (fallbackSingle && rows.length === 1) {
    fields[idKey] = rows[0].id;
    fields[nameKey] = rows[0].name;
    fields[`${label}_suggested`] = true;
    choices[label] = choicesOf(rows);
    return;
  }
  missing.push(label);
  if (rows.length > 0) choices[label] = choicesOf(rows);
}

function pickTank(
  label: string,
  tanks: ChatTankMatchRow[],
  raw: unknown,
  userText: unknown,
  fields: Record<string, unknown>,
  missing: string[],
  choices: ChatDraftPayload["choices"],
  idKey: string,
  nameKey: string,
  fallbackSingle: boolean,
): void {
  let matched = matchTank(tanks, raw);
  if (matched.status === "none") {
    matched = matchTankFromUtterance(tanks, userText);
  }
  if (matched.status === "unique") {
    fields[idKey] = matched.row.id;
    fields[nameKey] = matched.row.name;
    if (tanks.length > 0) choices[label] = tankChoices(tanks);
    return;
  }
  if (matched.status === "many") {
    missing.push(label);
    choices[label] = matched.rows;
    return;
  }
  if (fallbackSingle && tanks.length === 1) {
    fields[idKey] = tanks[0].id;
    fields[nameKey] = formatChatTankLabel(tanks[0]);
    fields[`${label}_suggested`] = true;
    choices[label] = tankChoices(tanks);
    return;
  }
  missing.push(label);
  if (tanks.length > 0) choices[label] = tankChoices(tanks);
}

function matchPreferredCategory(
  rows: { id: string; name: string }[],
  preferred: RegExp,
): { id: string; name: string } | null {
  return rows.find((row) => preferred.test(row.name)) ?? null;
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
  const fields: Record<string, unknown> = {
    date: resolveDate(args.date, nowMs, userText),
    description: clampDescription(args.description),
  };
  const missing: string[] = [];
  const choices: ChatDraftPayload["choices"] = {};
  const amount = num(args, "amount") ?? parseSpokenAmount(args.amount_text);
  const cashPayable = payableTanks(catalog.tanks, { allowCreditCard: true });
  const cashIncomePayable = payableTanks(catalog.tanks);
  const transferPayable = payableTanks(catalog.tanks);
  // 與 UI listInvestmentFunding 相同：現金／銀行帳戶，不含信用卡。另排除非 TWD，避免以台幣金額扣外幣水箱。
  const investable = catalog.tanks.filter(
    (t) =>
      payableTanks([t]).length === 1 &&
      (t.kind === "cash" || t.kind === "bank_account"),
  );

  if (kind === "personal_cash") {
    const namedCategory = matchByName(
      catalog.categories.map((c) => ({ id: c.id, name: c.name })),
      args.category ?? args.category_name,
    );
    const explicitFlow = str(args, "cash_flow");
    let cashFlow: "income" | "expense" =
      explicitFlow === "income" || explicitFlow === "expense"
        ? explicitFlow
        : "expense";
    if (
      namedCategory.status === "unique" &&
      explicitFlow !== "income" &&
      explicitFlow !== "expense"
    ) {
      const cat = catalog.categories.find((c) => c.id === namedCategory.row.id);
      if (cat?.type === "income" || cat?.type === "expense") {
        cashFlow = cat.type;
      }
    }
    fields.cash_flow = cashFlow;
    if (amount == null) missing.push("amount");
    else fields.amount = amount;
    const payable = cashFlow === "income" ? cashIncomePayable : cashPayable;
    const tankNeedle = args.tank ?? args.tank_name;
    let tankMatch = matchTank(payable, tankNeedle);
    if (tankMatch.status === "none") {
      tankMatch = matchTankFromUtterance(payable, userText);
    }
    const askedForeign =
      typeof tankNeedle === "string" && /usd|eur|jpy|外幣/i.test(tankNeedle);
    if (tankMatch.status === "many" && !askedForeign) {
      const twdHits = tankMatch.rows.filter((row) => {
        const tank = payable.find((item) => item.id === row.id);
        return (tank?.currency || "TWD").toUpperCase() === "TWD";
      });
      if (twdHits.length === 1) {
        fields.source_funding_id = twdHits[0].id;
        fields.tank_name = twdHits[0].name;
        choices.tank = tankChoices(payable);
      } else {
        pickTank(
          "tank",
          payable,
          tankNeedle,
          userText,
          fields,
          missing,
          choices,
          "source_funding_id",
          "tank_name",
          true,
        );
      }
    } else {
      pickTank(
        "tank",
        payable,
        tankNeedle,
        userText,
        fields,
        missing,
        choices,
        "source_funding_id",
        "tank_name",
        true,
      );
    }
    const cats = catalog.categories.filter((c) => c.type === cashFlow);
    pickNamed(
      "category",
      cats.map((c) => ({ id: c.id, name: c.name })),
      args.category ?? args.category_name ?? args.description,
      fields,
      missing,
      choices,
      "category_id",
      "category_name",
      false,
    );
    if (
      typeof fields.category_id === "string" &&
      catalog.categories.find((c) => c.id === fields.category_id)?.type !==
        cashFlow
    ) {
      delete fields.category_id;
      delete fields.category_name;
      if (!missing.includes("category")) missing.push("category");
    }
    if (payable.length === 0) {
      missing.push("tank");
      fields.no_payable_tank = true;
    }
    return { fields, missing, choices };
  }

  if (kind === "personal_transfer") {
    if (amount == null) missing.push("amount");
    else fields.amount = amount;
    pickTank(
      "source",
      transferPayable,
      args.tank ?? args.tank_name,
      userText,
      fields,
      missing,
      choices,
      "source_funding_id",
      "tank_name",
      false,
    );
    pickTank(
      "dest",
      transferPayable,
      args.dest_tank ?? args.dest_tank_name,
      null,
      fields,
      missing,
      choices,
      "dest_funding_id",
      "dest_tank_name",
      false,
    );
    return { fields, missing, choices };
  }

  if (kind === "bank_bill_pay") {
    if (amount == null) missing.push("amount");
    else fields.amount = amount;
    pickNamed(
      "bank",
      catalog.banks,
      args.bank,
      fields,
      missing,
      choices,
      "bank_id",
      "bank_name",
      catalog.banks.length === 1,
    );
    pickTank(
      "tank",
      transferPayable,
      args.tank ?? args.tank_name,
      userText,
      fields,
      missing,
      choices,
      "debit_funding_id",
      "tank_name",
      true,
    );
    const ym = str(args, "bill_year_month");
    fields.bill_year_month =
      ym && /^\d{4}-\d{2}$/.test(ym) ? ym : String(fields.date).slice(0, 7);
    return { fields, missing, choices };
  }

  if (
    kind === "personal_invest_buy" ||
    kind === "personal_invest_sell" ||
    kind === "personal_dividend_cash" ||
    kind === "personal_dividend_drip"
  ) {
    const instRows = catalog.instruments.map((i) => ({
      id: i.id,
      name: i.symbol ? `${i.name} ${i.symbol}` : i.name,
    }));
    const instMatch = matchByName(
      catalog.instruments.flatMap((i) => [
        { id: i.id, name: i.name },
        { id: i.id, name: i.symbol },
      ]),
      args.instrument,
    );
    if (instMatch.status === "unique") {
      fields.instrument_id = instMatch.row.id;
      const found = catalog.instruments.find((i) => i.id === instMatch.row.id);
      fields.instrument_name = found?.name ?? instMatch.row.name;
      if (instRows.length) choices.instrument = choicesOf(instRows);
    } else if (instMatch.status === "many") {
      missing.push("instrument");
      choices.instrument = choicesOf(instRows);
    } else {
      missing.push("instrument");
      if (instRows.length) choices.instrument = choicesOf(instRows);
    }
    pickTank(
      "tank",
      investable,
      args.tank ?? args.tank_name,
      userText,
      fields,
      missing,
      choices,
      "cash_funding_id",
      "tank_name",
      investable.length === 1,
    );
    if (kind === "personal_invest_buy" || kind === "personal_invest_sell") {
      const qty =
        typeof args.quantity === "number" && args.quantity > 0
          ? args.quantity
          : parseSpokenAmount(args.quantity);
      if (qty == null) missing.push("quantity");
      else fields.quantity = qty;
      if (amount == null) missing.push("amount");
      else fields.amount = amount;
      const fee =
        typeof args.fee === "number" && args.fee > 0
          ? args.fee
          : parseSpokenAmount(args.fee);
      if (fee != null && fee > 0) fields.fee = fee;
      if (kind === "personal_invest_sell") {
        const realizedRows = catalog.categories.map((c) => ({
          id: c.id,
          name: c.name,
        }));
        if (realizedRows.length > 0) {
          choices.realized_category = choicesOf(realizedRows);
        }
        pickNamed(
          "realized_category",
          realizedRows,
          args.realized_category ?? args.category,
          fields,
          missing,
          choices,
          "realized_category_id",
          "realized_category_name",
          false,
        );
        if (!fields.realized_category_id) {
          const fallback = matchPreferredCategory(
            realizedRows,
            /已實現|投資損益|資本利得/,
          );
          if (fallback) {
            fields.realized_category_id = fallback.id;
            fields.realized_category_name = fallback.name;
            const idx = missing.indexOf("realized_category");
            if (idx >= 0) missing.splice(idx, 1);
          }
        }
      }
    } else {
      if (amount == null) missing.push("amount");
      else fields.amount = amount;
      if (kind === "personal_dividend_drip") {
        const rq =
          typeof args.reinvest_quantity === "number" &&
          args.reinvest_quantity > 0
            ? args.reinvest_quantity
            : parseSpokenAmount(args.reinvest_quantity);
        if (rq == null) missing.push("reinvest_quantity");
        else fields.reinvest_quantity = rq;
      }
    }
    return { fields, missing, choices };
  }

  if (kind === "ledger_expense" || kind === "ledger_income") {
    if (amount == null) missing.push("amount");
    else fields.amount = amount;
    pickNamed(
      "ledger",
      catalog.ledgers.map((l) => ({ id: l.id, name: l.name })),
      args.ledger,
      fields,
      missing,
      choices,
      "ledger_id",
      "ledger_name",
      catalog.ledgers.length === 1,
    );
    if (typeof fields.ledger_id === "string") {
      const cats = await db
        .prepare(
          `SELECT id, name FROM ledger_categories
            WHERE ledger_id = ? AND is_deleted = 0`,
        )
        .bind(fields.ledger_id)
        .all<{ id: string; name: string }>();
      pickNamed(
        "category",
        cats.results || [],
        args.category ?? args.category_name ?? args.description,
        fields,
        missing,
        choices,
        "category_id",
        "category_name",
        (cats.results || []).length === 1,
      );
      const ledger = catalog.ledgers.find((l) => l.id === fields.ledger_id);
      if (ledger && ledger.role === "viewer") {
        fields.permission_denied = true;
      }
    }
    return { fields, missing, choices };
  }

  if (kind === "portfolio_capital") {
    const capitalKindRaw = str(args, "capital_kind") || "contribute";
    const capitalKind = ["contribute", "withdraw", "pnl"].includes(
      capitalKindRaw,
    )
      ? capitalKindRaw
      : "contribute";
    fields.capital_kind = capitalKind;
    const capitalAmount =
      capitalKind === "pnl"
        ? (parsePnlAmount(args.amount) ?? parsePnlAmount(args.amount_text))
        : amount;
    if (capitalAmount == null) missing.push("amount");
    else fields.amount = capitalAmount;
    pickNamed(
      "book",
      catalog.books.map((b) => ({ id: b.id, name: b.name })),
      args.book,
      fields,
      missing,
      choices,
      "book_id",
      "book_name",
      catalog.books.length === 1,
    );
    fields.member_user_id = userId;
    return { fields, missing, choices };
  }

  if (kind === "portfolio_invest_buy" || kind === "portfolio_invest_sell") {
    fields.unsupported =
      "共享投資簿目前只能新增資本異動（增資／減資／損益），沒有簿內標的買賣。請改提資本異動，或到個人持倉處理買賣。";
    missing.push("unsupported");
    return { fields, missing, choices };
  }

  if (kind === "loan_payoff") {
    const openLoans = catalog.loans.filter((l) => l.status === "open");
    pickNamed(
      "loan",
      openLoans.map((l) => ({ id: l.id, name: l.name })),
      args.loan,
      fields,
      missing,
      choices,
      "loan_id",
      "loan_name",
      openLoans.length === 1,
    );
    const loan = openLoans.find((l) => l.id === fields.loan_id);
    const principal =
      typeof args.principal === "number" && args.principal > 0
        ? args.principal
        : (amount ?? (loan ? Number(loan.balance) : null));
    if (principal == null || !(principal > 0)) missing.push("amount");
    else fields.principal = principal;
    if (typeof args.fee === "number" && args.fee > 0) fields.fee = args.fee;
    return { fields, missing, choices };
  }

  return { fields, missing, choices };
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
