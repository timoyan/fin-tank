/** Read-only tools the practice chat model may call. User id always comes from the session. */
import {
  authorize,
  type Principal,
  requiredCapabilityForChatReadTool,
  userSessionFromAuthUser,
} from "#fn/authz";
import {
  LOAN_STATUS_ERROR,
  NET_WORTH_LIMIT_ERROR,
  parseLoanStatusFilter,
  parseNetWorthLimit,
  readDividendYear,
  readLoans,
  readNetWorthHistory,
  readPortfolioHoldings,
  readRetirementSummary,
} from "#fn/chatReadDomains";
import { getInvestYearStats } from "#fn/mcp/investYearStats";
import { getMonthStats } from "#fn/mcp/projections";
import {
  listSpendCalendarMonth,
  SpendCalendarOverflowError,
} from "#fn/mcp/spendCalendar";
import { getYearCashflowStats } from "#fn/mcp/yearStats";
import { listChatCatalog } from "./chatReads/catalog";
import { listExpenseRows, listSettlements } from "./chatReads/ledgers";
import {
  cashflowSpan,
  findPersonalTx,
  getBalances,
  slimMonths,
  spendDigest,
} from "./chatReads/personal";
import {
  CHAT_READ_TOOLS,
  MONTH_ERROR,
  monthArg,
  parseArgs,
  YEAR_ERROR,
  yearArg,
} from "./chatReads/tools";

export {
  chatPrior,
  chatUserText,
  priorEndedWithImageSummary,
  priorFromRead,
} from "./chatReads/history";
export {
  CHAT_READ_TOOLS,
  chatClock,
  chatReadTools,
  chatSystemPrompt,
  chatToolArgs,
} from "./chatReads/tools";

/** Returns the text handed back to the model as the tool message. */
export async function runChatRead(
  db: D1Database,
  userId: string,
  name: string,
  rawArgs: unknown,
  principal?: Principal,
): Promise<string> {
  if (!CHAT_READ_TOOLS.some((t) => t.function.name === name)) {
    return "未知工具";
  }
  const capability = requiredCapabilityForChatReadTool(name);
  if (!capability) return "未知工具";
  const actor =
    principal ??
    userSessionFromAuthUser({ id: userId, email: "", nickname: "" });
  const resource =
    capability === "ledger.read"
      ? ({ kind: "capability_only" } as const)
      : ({ kind: "personal", ownerUserId: userId } as const);
  if (!authorize(actor, capability, resource).allow) {
    return "無權限讀取";
  }
  const args = parseArgs(rawArgs);
  if (!args) return "參數不是 JSON";

  switch (name) {
    case "get_month_stats": {
      const month = monthArg(args.month);
      if (month === null) return MONTH_ERROR;
      const { _source, ...data } = await getMonthStats(db, userId, month);
      void _source;
      return JSON.stringify(data);
    }
    case "get_year_cashflow": {
      // Only for from/to: null and "" count as omitted, like undefined.
      const omitted = (v: unknown) => v === undefined || v === null || v === "";
      if (!omitted(args.from) || !omitted(args.to)) {
        return cashflowSpan(db, userId, args.from, args.to);
      }
      const year = yearArg(args.year);
      if (year === null) return YEAR_ERROR;
      const stats = await getYearCashflowStats(db, userId, year);
      return JSON.stringify({ ...stats, months: slimMonths(stats.months) });
    }
    case "get_invest_year": {
      const year = yearArg(args.year);
      if (year === null) return YEAR_ERROR;
      return JSON.stringify(await getInvestYearStats(db, userId, year));
    }
    case "list_spend_calendar": {
      const month = monthArg(args.month);
      if (month === null) return MONTH_ERROR;
      try {
        return JSON.stringify(
          spendDigest(await listSpendCalendarMonth(db, userId, month)),
        );
      } catch (e) {
        if (e instanceof SpendCalendarOverflowError) return e.message;
        throw e;
      }
    }
    case "get_balances":
      return getBalances(db, userId);
    case "find_personal_transaction":
      return findPersonalTx(db, userId, args);
    case "get_ledger_settlement":
      return listSettlements(db, userId, args.name);
    case "get_ledger_expenses":
      return listExpenseRows(db, userId, args.name);
    case "get_portfolio_holdings":
      return JSON.stringify(await readPortfolioHoldings(db, userId));
    case "get_dividend_year": {
      const year = yearArg(args.year);
      if (year === null) return YEAR_ERROR;
      return JSON.stringify(await readDividendYear(db, userId, year));
    }
    case "get_loans": {
      const status = parseLoanStatusFilter(args.status);
      if (status === null) return LOAN_STATUS_ERROR;
      return JSON.stringify(await readLoans(db, userId, status));
    }
    case "get_retirement_summary":
      return JSON.stringify(await readRetirementSummary(db, userId));
    case "get_net_worth_history": {
      const limit = parseNetWorthLimit(args.limit);
      if (limit === null) return NET_WORTH_LIMIT_ERROR;
      return JSON.stringify(await readNetWorthHistory(db, userId, limit));
    }
    case "list_chat_catalog":
      return listChatCatalog(db, userId);
    default:
      return "未知工具";
  }
}
