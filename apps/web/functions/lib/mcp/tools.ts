/**
 * Register MCP tools. Personal tools stay on the personal scopes.
 * Shared-ledger tools use their own scopes. No delete.
 */
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import {
  authorize,
  canCallMcpTool,
  recordAuthzAuditEvent,
  requiredCapabilityForMcpTool,
} from "#fn/authz";
import {
  LOAN_STATUS_ERROR,
  NET_WORTH_LIMIT_ERROR,
  parseLoanStatusFilter,
  readLoans,
  readNetWorthHistory,
} from "#fn/chatReads/domains/loansAndNetWorth";
import {
  readDividendYear,
  readPortfolioHoldings,
} from "#fn/chatReads/domains/portfolio";
import { readRetirementSummary } from "#fn/chatReads/domains/retirement";
import type { LedgerNotifyEnv } from "#fn/ledgerNotify";
import {
  listCategories,
  listCategoryGroups,
  listFundingLocations,
  type McpFundingLocation,
} from "#fn/mcp/catalog";
import { createCategory, createCategoryGroup } from "#fn/mcp/createCategory";
import { createLedgerExpense } from "#fn/mcp/createLedgerExpense";
import {
  createPersonalTransaction,
  personalTxCreateMcpPayload,
} from "#fn/mcp/createTransaction";
import { mcpTextResult } from "#fn/mcp/errors";
import { getInvestYearStats } from "#fn/mcp/investYearStats";
import {
  getLedgerSettlementView,
  listLedgerCategories,
  listLedgerExpenses,
  listLedgerParties,
  listSharedLedgers,
} from "#fn/mcp/ledgerReads";
import {
  getPortfolioBookHoldings,
  listPortfolioBooks,
  listPortfolioBookTrades,
} from "#fn/mcp/portfolioBookReads";
import {
  currentTaipeiMonth,
  getMonthStats,
  getPersonalSnapshot,
  loadExchangeRates,
} from "#fn/mcp/projections";
import { listSchedules } from "#fn/mcp/scheduleReads";
import {
  listSpendCalendarMonth,
  parseCalendarMonth,
  SpendCalendarOverflowError,
} from "#fn/mcp/spendCalendar";
import {
  getPersonalTransaction,
  listTransactions,
} from "#fn/mcp/transactionsList";
import type { McpAuthContext } from "#fn/mcp/types";
import {
  personalTxUpdateMcpPayload,
  updatePersonalTransaction,
} from "#fn/mcp/updatePersonalTransaction";
import { getYearCashflowStats } from "#fn/mcp/yearStats";

/** Personal tools plus shared-ledger tools — asserted in tools.test.ts */
export const TOOL_NAMES = [
  "get_personal_snapshot",
  "list_funding_locations",
  "list_categories",
  "list_category_groups",
  "list_transactions",
  "get_personal_transaction",
  "get_month_stats",
  "get_year_cashflow",
  "get_invest_year",
  "list_spend_calendar",
  "create_personal_transaction",
  "update_personal_transaction",
  "create_category_group",
  "create_category",
  "list_shared_ledgers",
  "list_ledger_categories",
  "list_ledger_parties",
  "list_ledger_expenses",
  "get_ledger_settlement",
  "create_ledger_expense",
  "get_portfolio_holdings",
  "get_dividend_year",
  "get_net_worth_history",
  "get_loans",
  "get_retirement_summary",
  "list_schedules",
  "list_portfolio_books",
  "get_portfolio_book_holdings",
  "list_portfolio_book_trades",
] as const;

/**
 * Tool handlers assume HTTP gate (`gateToolsCallScope`) already enforced scope.
 * Keep a soft check so mis-wired callers still avoid leaking business data.
 */
function scopeError() {
  return mcpTextResult("insufficient_scope", true);
}

function requireTool(auth: McpAuthContext, toolName: string) {
  const capability = requiredCapabilityForMcpTool(toolName);
  if (!capability) return scopeError();
  return authorize(auth, capability, { kind: "capability_only" }).allow
    ? null
    : scopeError();
}

export function formatFundingLocationForMcp(item: McpFundingLocation) {
  const { classification, ...rest } = item;
  void classification;
  if (item.kind === "credit_card") {
    const { balance_native, balance_twd, ...card } = rest;
    void balance_native;
    void balance_twd;
    return card;
  }
  return rest;
}

/** Omitted year → Taipei current year; a given value must be 4 digits, 1970–2100. */
function parseYearArg(raw: string | undefined): number | null {
  const s = raw ?? currentTaipeiMonth().slice(0, 4);
  if (!/^\d{4}$/.test(s)) return null;
  const year = Number(s);
  return year >= 1970 && year <= 2100 ? year : null;
}

/** Omitted month → Taipei current month; a given value must be a valid YYYY-MM. */
function parseMonthArg(raw: string | undefined): string | null {
  return parseCalendarMonth(raw ?? currentTaipeiMonth())?.month ?? null;
}

const yearField = z
  .string()
  .regex(/^\d{4}$/)
  .optional();
const monthField = z
  .string()
  .regex(/^\d{4}-\d{2}$/)
  .optional();

const YEAR_ERROR = "year 須為 1970-2100 的四位數字";
const MONTH_ERROR = "month 須為 YYYY-MM";

const splitSchema = z.object({
  user_id: z.string(),
  amount_twd: z.number(),
});

export function registerFinTankTools(
  server: McpServer,
  db: D1Database,
  auth: McpAuthContext,
  notifyEnv: LedgerNotifyEnv = { DB: db },
): void {
  const registerIfAllowed: typeof server.registerTool = ((
    name: string,
    config: Parameters<typeof server.registerTool>[1],
    cb: Parameters<typeof server.registerTool>[2],
  ) => {
    if (!canCallMcpTool(auth, name)) return undefined;
    return server.registerTool(name, config, cb);
  }) as typeof server.registerTool;

  const allowedFundingIds = auth.resourceConstraints?.fundingIds;

  registerIfAllowed(
    "get_personal_snapshot",
    {
      title: "個人財務快照",
      description:
        "取得淨資產、當月收支與最近交易（僅 D1 個人資料；不含共享簿／不扣貸款）",
      inputSchema: {},
    },
    async () => {
      const denied = requireTool(auth, "get_personal_snapshot");
      if (denied) return denied;
      const snap =
        allowedFundingIds !== undefined
          ? await getPersonalSnapshot(
              db,
              auth.userId,
              undefined,
              allowedFundingIds,
            )
          : await getPersonalSnapshot(db, auth.userId);
      const { _source, ...data } = snap;
      void _source;
      return mcpTextResult(data);
    },
  );

  registerIfAllowed(
    "list_funding_locations",
    {
      title: "水箱清單",
      description:
        "列出水箱、行為旗標與資產水箱水位（信用卡採銀行層級合併繳費，不回傳單卡未繳餘額；僅供查詢 id 與記帳指定付款工具）",
      inputSchema: {
        include_deleted: z.boolean().optional(),
      },
    },
    async (args) => {
      const denied = requireTool(auth, "list_funding_locations");
      if (denied) return denied;
      const rates = await loadExchangeRates(db);
      const items = await listFundingLocations(db, auth.userId, rates, {
        includeDeleted: args.include_deleted === true,
        allowedFundingIds,
      });
      return mcpTextResult(items.map(formatFundingLocationForMcp));
    },
  );

  registerIfAllowed(
    "list_categories",
    {
      title: "科目清單",
      description: "列出科目與群組（排除軟刪）",
      inputSchema: {},
    },
    async () => {
      const denied = requireTool(auth, "list_categories");
      if (denied) return denied;
      const items = await listCategories(db, auth.userId);
      return mcpTextResult(items);
    },
  );

  registerIfAllowed(
    "list_category_groups",
    {
      title: "科目群組清單",
      description: "列出所有未軟刪的個人科目群組（包含尚無科目的空群組）",
      inputSchema: {},
    },
    async () => {
      const denied = requireTool(auth, "list_category_groups");
      if (denied) return denied;
      const items = await listCategoryGroups(db, auth.userId);
      return mcpTextResult(items);
    },
  );

  registerIfAllowed(
    "list_transactions",
    {
      title: "交易列表",
      description:
        "依條件列出個人交易（預設排除軟刪；查詢可走 cursor／日期區間等）",
      inputSchema: {
        from: z.string().optional(),
        to: z.string().optional(),
        funding_id: z.string().optional(),
        category_id: z.string().optional(),
        limit: z.number().optional(),
        cursor: z.string().optional(),
      },
    },
    async (args) => {
      const denied = requireTool(auth, "list_transactions");
      if (denied) return denied;
      const result = await listTransactions(db, auth.userId, {
        from: args.from,
        to: args.to,
        funding_id: args.funding_id,
        category_id: args.category_id,
        limit: args.limit,
        cursor: args.cursor,
        allowedFundingIds,
      });
      return mcpTextResult(result);
    },
  );

  registerIfAllowed(
    "get_personal_transaction",
    {
      title: "個人交易單筆",
      description:
        "依 transaction_id 讀取一筆個人交易（僅 is_deleted=0；對齊 Web /personal?tx= 深連結 id）",
      inputSchema: {
        transaction_id: z.string(),
      },
    },
    async (args) => {
      const denied = requireTool(auth, "get_personal_transaction");
      if (denied) return denied;
      const result = await getPersonalTransaction(
        db,
        auth.userId,
        args.transaction_id,
        allowedFundingIds !== undefined
          ? { allowedFundingIds, auth }
          : undefined,
      );
      if (!result.ok) return mcpTextResult(result.message, true);
      return mcpTextResult(result.item);
    },
  );

  registerIfAllowed(
    "get_month_stats",
    {
      title: "月度收支統計",
      description:
        "指定月份日常收入／支出／淨額與投資損益（排除系統／初始化科目，投資損益拆出至 investment_pnl_twd）",
      inputSchema: { month: monthField },
    },
    async (args) => {
      const denied = requireTool(auth, "get_month_stats");
      if (denied) return denied;
      const month = parseMonthArg(args.month);
      if (month === null) return mcpTextResult(MONTH_ERROR, true);
      const stats =
        allowedFundingIds !== undefined
          ? await getMonthStats(
              db,
              auth.userId,
              month,
              undefined,
              allowedFundingIds,
            )
          : await getMonthStats(db, auth.userId, month);
      const { _source, ...data } = stats;
      void _source;
      return mcpTextResult(data);
    },
  );

  registerIfAllowed(
    "get_year_cashflow",
    {
      title: "全年日常收支",
      description:
        "指定年份各月日常收入／支出／淨額與投資損益（year 為 1970-2100 的四位數字，省略為台北當年）",
      inputSchema: { year: yearField },
    },
    async (args) => {
      const denied = requireTool(auth, "get_year_cashflow");
      if (denied) return denied;
      const year = parseYearArg(args.year);
      if (year === null) return mcpTextResult(YEAR_ERROR, true);
      return mcpTextResult(
        allowedFundingIds !== undefined
          ? await getYearCashflowStats(
              db,
              auth.userId,
              year,
              undefined,
              allowedFundingIds,
            )
          : await getYearCashflowStats(db, auth.userId, year),
      );
    },
  );

  registerIfAllowed(
    "get_invest_year",
    {
      title: "全年投資進出",
      description:
        "指定年份個人標的的買入、賣出與淨投入（year 為 1970-2100 的四位數字，省略為台北當年；不含共享投資簿）",
      inputSchema: { year: yearField },
    },
    async (args) => {
      const denied = requireTool(auth, "get_invest_year");
      if (denied) return denied;
      const year = parseYearArg(args.year);
      if (year === null) return mcpTextResult(YEAR_ERROR, true);
      return mcpTextResult(
        allowedFundingIds !== undefined
          ? await getInvestYearStats(
              db,
              auth.userId,
              year,
              undefined,
              allowedFundingIds,
            )
          : await getInvestYearStats(db, auth.userId, year),
      );
    },
  );

  registerIfAllowed(
    "list_spend_calendar",
    {
      title: "單月支出日曆",
      description:
        "列出指定月份個人日常與轉帳流水（month 為 YYYY-MM，省略為台北當月；超過 2000 筆整月拒絕）",
      inputSchema: { month: monthField },
    },
    async (args) => {
      const denied = requireTool(auth, "list_spend_calendar");
      if (denied) return denied;
      const month = parseMonthArg(args.month);
      if (month === null) return mcpTextResult(MONTH_ERROR, true);
      try {
        return mcpTextResult(
          allowedFundingIds !== undefined
            ? await listSpendCalendarMonth(
                db,
                auth.userId,
                month,
                allowedFundingIds,
              )
            : await listSpendCalendarMonth(db, auth.userId, month),
        );
      } catch (e) {
        if (e instanceof SpendCalendarOverflowError) {
          return mcpTextResult(e.message, true);
        }
        throw e;
      }
    },
  );

  registerIfAllowed(
    "get_portfolio_holdings",
    {
      title: "個人持倉摘要",
      description: "個人標的持倉與市值摘要（不含共享投資簿明細）",
      inputSchema: {},
    },
    async () => {
      const denied = requireTool(auth, "get_portfolio_holdings");
      if (denied) return denied;
      return mcpTextResult(await readPortfolioHoldings(db, auth.userId));
    },
  );

  registerIfAllowed(
    "get_dividend_year",
    {
      title: "年度配息統計",
      description:
        "指定年度個人配息彙總（year 為 1970-2100 的四位數字，省略為台北當年）",
      inputSchema: { year: yearField },
    },
    async (args) => {
      const denied = requireTool(auth, "get_dividend_year");
      if (denied) return denied;
      const year = parseYearArg(args.year);
      if (year === null) return mcpTextResult(YEAR_ERROR, true);
      return mcpTextResult(await readDividendYear(db, auth.userId, year));
    },
  );

  registerIfAllowed(
    "get_net_worth_history",
    {
      title: "淨資產歷史",
      description: "最近 N 個月淨資產快照（limit 為 1-24 整數，預設 12）",
      inputSchema: { limit: z.number().optional() },
    },
    async (args) => {
      const denied = requireTool(auth, "get_net_worth_history");
      if (denied) return denied;
      const raw = args.limit;
      const limit =
        raw === undefined
          ? 12
          : Number.isInteger(raw) && raw >= 1 && raw <= 24
            ? raw
            : null;
      if (limit === null) return mcpTextResult(NET_WORTH_LIMIT_ERROR, true);
      return mcpTextResult(await readNetWorthHistory(db, auth.userId, limit));
    },
  );

  registerIfAllowed(
    "get_loans",
    {
      title: "貸款清單",
      description: "個人貸款摘要（status 為 open、paid_off 或 all，預設 open）",
      inputSchema: {
        status: z.enum(["open", "paid_off", "all"]).optional(),
      },
    },
    async (args) => {
      const denied = requireTool(auth, "get_loans");
      if (denied) return denied;
      const status = parseLoanStatusFilter(args.status);
      if (status === null) return mcpTextResult(LOAN_STATUS_ERROR, true);
      return mcpTextResult(await readLoans(db, auth.userId, status));
    },
  );

  registerIfAllowed(
    "get_retirement_summary",
    {
      title: "退休規劃摘要",
      description: "退休目標與進度摘要（與 /retirement 同口徑）",
      inputSchema: {},
    },
    async () => {
      const denied = requireTool(auth, "get_retirement_summary");
      if (denied) return denied;
      return mcpTextResult(await readRetirementSummary(db, auth.userId));
    },
  );

  registerIfAllowed(
    "list_schedules",
    {
      title: "定期排程清單",
      description:
        "個人定期排程（預設僅啟用中；設 fundingIds 限縮時僅回傳授權水箱相關排程）",
      inputSchema: { include_disabled: z.boolean().optional() },
    },
    async (args) => {
      const denied = requireTool(auth, "list_schedules");
      if (denied) return denied;
      return mcpTextResult(
        await listSchedules(db, auth.userId, {
          includeDisabled: args.include_disabled === true,
          allowedFundingIds,
        }),
      );
    },
  );

  registerIfAllowed(
    "list_shared_ledgers",
    {
      title: "共享帳本清單",
      description: "列出我參與的共享帳本（不含個人水箱）",
      inputSchema: {},
    },
    async () => {
      const denied = requireTool(auth, "list_shared_ledgers");
      if (denied) return denied;
      const result = await listSharedLedgers(db, auth);
      if (!result.ok) return mcpTextResult(result.message, true);
      return mcpTextResult(result.data);
    },
  );

  registerIfAllowed(
    "list_ledger_categories",
    {
      title: "共享帳本科目",
      description: "列出這本共享帳本的科目",
      inputSchema: { ledger_id: z.string() },
    },
    async (args) => {
      const denied = requireTool(auth, "list_ledger_categories");
      if (denied) return denied;
      const result = await listLedgerCategories(db, auth, args.ledger_id);
      if (!result.ok) return mcpTextResult(result.message, true);
      return mcpTextResult(result.data);
    },
  );

  registerIfAllowed(
    "list_ledger_parties",
    {
      title: "共享帳本成員",
      description: "列出這本共享帳本的成員與分攤對象",
      inputSchema: { ledger_id: z.string() },
    },
    async (args) => {
      const denied = requireTool(auth, "list_ledger_parties");
      if (denied) return denied;
      const result = await listLedgerParties(db, auth, args.ledger_id);
      if (!result.ok) return mcpTextResult(result.message, true);
      return mcpTextResult(result.data);
    },
  );

  registerIfAllowed(
    "list_ledger_expenses",
    {
      title: "共享帳本流水",
      description: "分頁列出這本共享帳本的收支（不含收據與語音）",
      inputSchema: {
        ledger_id: z.string(),
        from: z.string().optional(),
        to: z.string().optional(),
        limit: z.number().optional(),
        cursor: z.string().optional(),
      },
    },
    async (args) => {
      const denied = requireTool(auth, "list_ledger_expenses");
      if (denied) return denied;
      const result = await listLedgerExpenses(db, auth, args.ledger_id, {
        from: args.from,
        to: args.to,
        limit: args.limit,
        cursor: args.cursor,
      });
      if (!result.ok) return mcpTextResult(result.message, true);
      return mcpTextResult(result.data);
    },
  );

  registerIfAllowed(
    "get_ledger_settlement",
    {
      title: "共享帳本結算",
      description: "計算已付、應分攤與淨額（不寫入個人水箱）",
      inputSchema: { ledger_id: z.string() },
    },
    async (args) => {
      const denied = requireTool(auth, "get_ledger_settlement");
      if (denied) return denied;
      const result = await getLedgerSettlementView(db, auth, args.ledger_id);
      if (!result.ok) return mcpTextResult(result.message, true);
      return mcpTextResult(result.data);
    },
  );

  registerIfAllowed(
    "create_ledger_expense",
    {
      title: "共享帳本記一筆",
      description: "在我有權限的共享帳本新增一筆支出或收入",
      inputSchema: {
        ledger_id: z.string(),
        date: z.string(),
        entry_type: z.enum(["expense", "income"]).optional(),
        amount_twd: z.number().optional(),
        amount_foreign: z.number().optional(),
        foreign_currency: z.string().optional(),
        fee_twd: z.number().optional(),
        category_id: z.string(),
        description: z.string().nullable().optional(),
        pay_splits: z.array(splitSchema).optional(),
        cost_shares: z.array(splitSchema).optional(),
        idempotency_key: z.string().optional(),
      },
    },
    async (args) => {
      const denied = requireTool(auth, "create_ledger_expense");
      if (denied) return denied;
      const result = await createLedgerExpense(db, auth, args, { notifyEnv });
      if (!result.ok) return mcpTextResult(result.message, true);
      return mcpTextResult(result.data);
    },
  );

  registerIfAllowed(
    "create_personal_transaction",
    {
      title: "建立個人交易",
      description:
        "建立支出／收入／轉帳（正數 amount；科目決定儲存符號）。成功回傳含 edit_path（/personal?tx=）對齊 Web 深連結",
      inputSchema: {
        date: z.string(),
        amount: z.number(),
        currency: z.string().optional(),
        exchange_rate: z.number().optional(),
        source_funding_id: z.string(),
        dest_funding_id: z.string().nullable().optional(),
        category_id: z.string().optional(),
        description: z.string().nullable().optional(),
        idempotency_key: z.string().optional(),
        position_id: z.unknown().optional(),
        quantity: z.unknown().optional(),
      },
    },
    async (args) => {
      const denied = requireTool(auth, "create_personal_transaction");
      if (denied) return denied;
      const result = await createPersonalTransaction(
        db,
        auth.userId,
        auth.grantId,
        args,
        {
          notifyEnv: { USER_PRESENCE: notifyEnv.USER_PRESENCE },
          auth,
        },
      );
      if (!result.ok) {
        return mcpTextResult(result.message, true);
      }
      await recordAuthzAuditEvent(db, {
        userId: auth.userId,
        principalKind: auth.kind,
        grantId: auth.grantId,
        capability: "personal.tx.write",
        resourceType: "personal",
        resourceId: result.data.id,
        decision: "allow",
      });
      return mcpTextResult(personalTxCreateMcpPayload(result.data));
    },
  );

  registerIfAllowed(
    "update_personal_transaction",
    {
      title: "更新個人交易",
      description:
        "依 transaction_id 修訂現金流水（至少一個欄位）。成功回傳含 edit_path",
      inputSchema: {
        transaction_id: z.string(),
        date: z.string().optional(),
        amount: z.number().optional(),
        currency: z.string().optional(),
        exchange_rate: z.number().optional(),
        source_funding_id: z.string().optional(),
        dest_funding_id: z.string().nullable().optional(),
        category_id: z.string().optional(),
        description: z.string().nullable().optional(),
        position_id: z.unknown().optional(),
        quantity: z.unknown().optional(),
      },
    },
    async (args) => {
      const denied = requireTool(auth, "update_personal_transaction");
      if (denied) return denied;
      const result = await updatePersonalTransaction(db, auth.userId, args, {
        notifyEnv: { USER_PRESENCE: notifyEnv.USER_PRESENCE },
        auth,
      });
      if (!result.ok) {
        return mcpTextResult(result.message, true);
      }
      await recordAuthzAuditEvent(db, {
        userId: auth.userId,
        principalKind: auth.kind,
        grantId: auth.grantId,
        capability: "personal.tx.update",
        resourceType: "personal",
        resourceId: result.data.id,
        decision: "allow",
      });
      return mcpTextResult(personalTxUpdateMcpPayload(result.data));
    },
  );

  registerIfAllowed(
    "create_category_group",
    {
      title: "建立個人科目群組",
      description:
        "建立個人科目群組（名稱自動 trim、上限 60 字元、同使用者不分大小寫防重）",
      inputSchema: {
        name: z.string(),
        idempotency_key: z.string().optional(),
      },
    },
    async (args) => {
      const denied = requireTool(auth, "create_category_group");
      if (denied) return denied;
      const result = await createCategoryGroup(
        db,
        auth.userId,
        auth.grantId,
        args,
        { notifyEnv: { USER_PRESENCE: notifyEnv.USER_PRESENCE } },
      );
      if (!result.ok) {
        return mcpTextResult(result.message, true);
      }
      await recordAuthzAuditEvent(db, {
        userId: auth.userId,
        principalKind: auth.kind,
        grantId: auth.grantId,
        capability: "personal.categories.write",
        resourceType: "personal",
        resourceId: result.data.id,
        decision: "allow",
      });
      return mcpTextResult(result.data);
    },
  );

  registerIfAllowed(
    "create_category",
    {
      title: "建立個人科目",
      description:
        "在指定未軟刪群組下建立個人科目（type 為 income 或 expense；同群組同類型不分大小寫防重）",
      inputSchema: {
        group_id: z.string(),
        name: z.string(),
        type: z.enum(["income", "expense"]),
        idempotency_key: z.string().optional(),
      },
    },
    async (args) => {
      const denied = requireTool(auth, "create_category");
      if (denied) return denied;
      const result = await createCategory(db, auth.userId, auth.grantId, args, {
        notifyEnv: { USER_PRESENCE: notifyEnv.USER_PRESENCE },
      });
      if (!result.ok) {
        return mcpTextResult(result.message, true);
      }
      await recordAuthzAuditEvent(db, {
        userId: auth.userId,
        principalKind: auth.kind,
        grantId: auth.grantId,
        capability: "personal.categories.write",
        resourceType: "personal",
        resourceId: result.data.id,
        decision: "allow",
      });
      return mcpTextResult(result.data);
    },
  );

  registerIfAllowed(
    "list_portfolio_books",
    {
      title: "共享投資簿清單",
      description: "列出已開放外部 Agent 且我有權限的共享投資簿",
      inputSchema: {},
    },
    async () => {
      const denied = requireTool(auth, "list_portfolio_books");
      if (denied) return denied;
      const result = await listPortfolioBooks(db, auth);
      if (!result.ok) return mcpTextResult(result.message, true);
      return mcpTextResult(result.data);
    },
  );

  registerIfAllowed(
    "get_portfolio_book_holdings",
    {
      title: "共享投資簿持倉",
      description: "指定共享投資簿的持倉與市值摘要",
      inputSchema: {
        book_id: z.string(),
        asset_class: z.enum(["stock", "etf", "fund"]).optional(),
      },
    },
    async (args) => {
      const denied = requireTool(auth, "get_portfolio_book_holdings");
      if (denied) return denied;
      const result = await getPortfolioBookHoldings(
        db,
        auth,
        args.book_id,
        args.asset_class,
      );
      if (!result.ok) return mcpTextResult(result.message, true);
      return mcpTextResult(result.data);
    },
  );

  registerIfAllowed(
    "list_portfolio_book_trades",
    {
      title: "共享投資簿交易流水",
      description: "指定共享投資簿的買賣與配息流水（limit 1-200，預設 50）",
      inputSchema: {
        book_id: z.string(),
        instrument_id: z.string().optional(),
        type: z.enum(["buy", "sell", "dividend"]).optional(),
        from: z.string().optional(),
        to: z.string().optional(),
        limit: z.number().optional(),
      },
    },
    async (args) => {
      const denied = requireTool(auth, "list_portfolio_book_trades");
      if (denied) return denied;
      const result = await listPortfolioBookTrades(db, auth, args.book_id, {
        instrument_id: args.instrument_id,
        type: args.type,
        from: args.from,
        to: args.to,
        limit: args.limit,
      });
      if (!result.ok) return mcpTextResult(result.message, true);
      return mcpTextResult(result.data);
    },
  );
}
