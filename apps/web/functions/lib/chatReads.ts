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
  getBalancesWithWidget,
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
import {
  buildMonthCashflowWidget,
  buildNetWorthSnapshotWidget,
  buildPortfolioHoldingsWidget,
  buildRetirementProgressWidget,
  type ChatReadWidget,
} from "./chatReads/widgets";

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

export type { ChatReadWidget } from "./chatReads/widgets";

/** Returns the text handed back to the model as the tool message. */
export async function runChatRead(
  db: D1Database,
  userId: string,
  name: string,
  rawArgs: unknown,
  principal?: Principal,
): Promise<string> {
  return (await runChatReadWithWidget(db, userId, name, rawArgs, principal))
    .content;
}

/** Same authorization and tool output as `runChatRead`, plus an optional read widget. */
export async function runChatReadWithWidget(
  db: D1Database,
  userId: string,
  name: string,
  rawArgs: unknown,
  principal?: Principal,
): Promise<{ content: string; widget: ChatReadWidget | null }> {
  if (!CHAT_READ_TOOLS.some((t) => t.function.name === name)) {
    return { content: "未知工具", widget: null };
  }
  const capability = requiredCapabilityForChatReadTool(name);
  if (!capability) return { content: "未知工具", widget: null };
  const actor =
    principal ??
    userSessionFromAuthUser({ id: userId, email: "", nickname: "" });
  const resource =
    capability === "ledger.read"
      ? ({ kind: "capability_only" } as const)
      : ({ kind: "personal", ownerUserId: userId } as const);
  if (!authorize(actor, capability, resource).allow) {
    return { content: "無權限讀取", widget: null };
  }
  const args = parseArgs(rawArgs);
  if (!args) return { content: "參數不是 JSON", widget: null };

  switch (name) {
    case "get_month_stats": {
      const month = monthArg(args.month);
      if (month === null) return { content: MONTH_ERROR, widget: null };
      const { _source, ...data } = await getMonthStats(db, userId, month);
      void _source;
      return {
        content: JSON.stringify(data),
        widget: buildMonthCashflowWidget(data),
      };
    }
    case "get_balances": {
      const bal = await getBalancesWithWidget(db, userId);
      return {
        content: bal.content,
        widget: buildNetWorthSnapshotWidget(bal.tanks, bal.positionsMarketTwd),
      };
    }
    case "get_portfolio_holdings": {
      const digest = await readPortfolioHoldings(db, userId);
      return {
        content: JSON.stringify(digest),
        widget: buildPortfolioHoldingsWidget(digest),
      };
    }
    case "get_retirement_summary": {
      const summary = await readRetirementSummary(db, userId);
      return {
        content: JSON.stringify(summary),
        widget: buildRetirementProgressWidget(summary),
      };
    }
    case "get_year_cashflow": {
      const omitted = (v: unknown) => v === undefined || v === null || v === "";
      if (!omitted(args.from) || !omitted(args.to)) {
        return {
          content: await cashflowSpan(db, userId, args.from, args.to),
          widget: null,
        };
      }
      const year = yearArg(args.year);
      if (year === null) return { content: YEAR_ERROR, widget: null };
      const stats = await getYearCashflowStats(db, userId, year);
      return {
        content: JSON.stringify({ ...stats, months: slimMonths(stats.months) }),
        widget: null,
      };
    }
    case "get_invest_year": {
      const year = yearArg(args.year);
      if (year === null) return { content: YEAR_ERROR, widget: null };
      return {
        content: JSON.stringify(await getInvestYearStats(db, userId, year)),
        widget: null,
      };
    }
    case "list_spend_calendar": {
      const month = monthArg(args.month);
      if (month === null) return { content: MONTH_ERROR, widget: null };
      try {
        return {
          content: JSON.stringify(
            spendDigest(await listSpendCalendarMonth(db, userId, month)),
          ),
          widget: null,
        };
      } catch (e) {
        if (e instanceof SpendCalendarOverflowError) {
          return { content: e.message, widget: null };
        }
        throw e;
      }
    }
    case "find_personal_transaction":
      return {
        content: await findPersonalTx(db, userId, args),
        widget: null,
      };
    case "get_ledger_settlement":
      return {
        content: await listSettlements(db, userId, args.name),
        widget: null,
      };
    case "get_ledger_expenses":
      return {
        content: await listExpenseRows(db, userId, args.name),
        widget: null,
      };
    case "get_dividend_year": {
      const year = yearArg(args.year);
      if (year === null) return { content: YEAR_ERROR, widget: null };
      return {
        content: JSON.stringify(await readDividendYear(db, userId, year)),
        widget: null,
      };
    }
    case "get_loans": {
      const status = parseLoanStatusFilter(args.status);
      if (status === null) return { content: LOAN_STATUS_ERROR, widget: null };
      return {
        content: JSON.stringify(await readLoans(db, userId, status)),
        widget: null,
      };
    }
    case "get_net_worth_history": {
      const limit = parseNetWorthLimit(args.limit);
      if (limit === null)
        return { content: NET_WORTH_LIMIT_ERROR, widget: null };
      return {
        content: JSON.stringify(await readNetWorthHistory(db, userId, limit)),
        widget: null,
      };
    }
    case "list_chat_catalog":
      return { content: await listChatCatalog(db, userId), widget: null };
    default:
      return { content: "未知工具", widget: null };
  }
}
