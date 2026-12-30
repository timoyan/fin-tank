import currency from "currency.js";
import { formatFundingLabel } from "@/shared/model/finance/fundingKinds";
import { normalizeDataSourceCode } from "@/shared/model/finance/fundNavSync";
import {
  getMySharedBooksEquityTwd,
  normalizePortfolioAssetClass,
} from "@/shared/model/finance/portfolioBooks";
import { isAssetClassification } from "@/shared/model/finance/tankTypes";
import type {
  Bank,
  CategoryGroup,
  CategoryItem,
  FundingLocation,
  Instrument,
  Position,
  PositionView,
  SystemState,
  Tank,
  TankTypeDefinition,
  Transaction,
  TransactionKind,
} from "@/shared/model/finance/types";

export function normalizeInstrument(
  raw: Partial<Instrument> & Record<string, unknown>,
): Instrument {
  // 承認 sitca_fund、tdcc_fund、tw_stock 與 us_stock；legacy eastspring / fundrich 自動解除連結並保留現價
  const provider =
    raw.data_source_provider === "sitca_fund" ||
    raw.data_source_provider === "tdcc_fund" ||
    raw.data_source_provider === "tw_stock" ||
    raw.data_source_provider === "us_stock"
      ? raw.data_source_provider
      : null;
  const normalizedCode =
    provider &&
    typeof raw.data_source_code === "string" &&
    raw.data_source_code.trim()
      ? normalizeDataSourceCode(provider, raw.data_source_code)
      : "";
  const code = normalizedCode || null;
  // VR-02：兩個資料來源欄位必須成對出現；半連結（防禦既有壞資料）一律視為未連結。
  const linked = provider !== null && code !== null;
  return {
    id: String(raw.id || ""),
    symbol: String(raw.symbol || ""),
    name: String(raw.name || ""),
    currency: raw.currency === "USD" ? "USD" : "TWD",
    asset_class: normalizePortfolioAssetClass(raw.asset_class),
    last_price: Number(raw.last_price) || 0,
    last_price_at: Number(raw.last_price_at) || 0,
    data_source_provider: linked ? provider : null,
    data_source_code: linked ? code : null,
    last_synced_nav_date: linked
      ? typeof raw.last_synced_nav_date === "string" && raw.last_synced_nav_date
        ? raw.last_synced_nav_date
        : null
      : null,
    updated_at: Number(raw.updated_at) || 0,
    is_deleted: raw.is_deleted === 1 ? 1 : 0,
  };
}

export function normalizePosition(
  raw: Partial<Position> & Record<string, unknown>,
): Position {
  return {
    id: String(raw.id || ""),
    instrument_id: String(raw.instrument_id || ""),
    quantity: Number(raw.quantity) || 0,
    cost_basis: Number(raw.cost_basis) || 0,
    updated_at: Number(raw.updated_at) || 0,
    is_deleted: raw.is_deleted === 1 ? 1 : 0,
  };
}

export function normalizeTxKind(tx: Transaction): string {
  return tx.kind || "cash";
}

const PERSONAL_INVESTMENT_KINDS = new Set<string>([
  "buy",
  "sell",
  "dividend",
  "fee",
  "realized",
]);

/** 個人投資事件（總覽「近期投資流水」）；缺省 kind 視為日常。 */
export function isPersonalInvestmentTransaction(tx: Transaction): boolean {
  return PERSONAL_INVESTMENT_KINDS.has(normalizeTxKind(tx));
}

/**
 * 總覽近期列表：`cash`＝非投資 kind；`invest`＝五種投資 kind。
 * 排除軟刪；date desc → updated_at desc；預設最多 5 筆。
 */
export function listRecentDashboardTransactions(
  transactions: Transaction[] | undefined,
  mode: "cash" | "invest",
  limit = 5,
): Transaction[] {
  const cap = Number.isFinite(limit) && limit > 0 ? Math.floor(limit) : 5;
  return (transactions || [])
    .filter((tx) => {
      if (tx.is_deleted === 1) return false;
      const invest = isPersonalInvestmentTransaction(tx);
      return mode === "invest" ? invest : !invest;
    })
    .sort(
      (a, b) =>
        b.date.localeCompare(a.date) ||
        (b.updated_at || 0) - (a.updated_at || 0),
    )
    .slice(0, cap);
}

/** 總覽「近期投資流水」列投影：類型、標的、數量、金額 */
export type DashboardInvestTxRow = {
  id: string;
  date: string;
  kindLabel: string;
  instrumentLabel: string | null;
  quantity: number | null;
  amount: number;
  currency: Transaction["currency"];
  source_funding_id?: string | null;
  funding_name?: string | null;
};

export function listRecentDashboardInvestRows(
  state: {
    transactions?: Transaction[];
    instruments?: Instrument[];
    positions?: Position[];
  },
  limit = 5,
): DashboardInvestTxRow[] {
  const instrumentsById = new Map(
    (state.instruments || [])
      .filter((i) => i.is_deleted !== 1)
      .map((i) => [i.id, i]),
  );
  const positionsById = new Map(
    (state.positions || [])
      .filter((p) => p.is_deleted !== 1)
      .map((p) => [p.id, p]),
  );
  return listRecentDashboardTransactions(
    state.transactions,
    "invest",
    limit,
  ).map((tx) => {
    const pos = tx.position_id ? positionsById.get(tx.position_id) : undefined;
    const inst = pos ? instrumentsById.get(pos.instrument_id) : undefined;
    const qty =
      tx.quantity != null && Number.isFinite(Number(tx.quantity))
        ? Number(tx.quantity)
        : null;
    return {
      id: tx.id,
      date: tx.date,
      kindLabel: formatPositionTradeKindLabel(tx.kind),
      instrumentLabel: inst ? formatInstrumentLabel(inst) : null,
      quantity: qty,
      amount: tx.amount,
      currency: tx.currency,
    };
  });
}

const POSITION_TRADE_KIND_LABEL: Record<string, string> = {
  buy: "買入",
  sell: "賣出",
  dividend: "配息",
  fee: "手續費",
  realized: "已實現損益",
};

/** 投資明細列表用：kind 中文標籤；非投資 kind（理論上不會出現在明細列表）原樣回傳。 */
export function formatPositionTradeKindLabel(
  kind: TransactionKind | string | undefined,
): string {
  const k = kind || "cash";
  return POSITION_TRADE_KIND_LABEL[k] || k;
}

/** 明細列表單筆投影：供 UI 顯示，不含編輯用的原始外鍵（編輯時直接由 store 讀原始 Transaction）。 */
export type PositionTradeDetailRow = {
  id: string;
  kind: TransactionKind;
  date: string;
  quantity: number | null;
  amount: number;
  description: string | null;
  /** 關聯的扣款／入帳水箱顯示名稱；找不到資料時回退顯示原始 id 或「—」 */
  fundingLabel: string;
  /** 關聯科目顯示名稱；買／賣本金無真實科目（系統佔位 category_id）時回退「—」 */
  categoryLabel: string;
};

/**
 * 查看單一持倉底下所有投資明細（買入／賣出／配息／手續費／已實現損益），
 * 依 (date desc, id desc) 排序供 UI 呈現（新到舊）。純顯示投影，不含編輯邏輯。
 */
export function listPositionTradeDetails(
  state: {
    transactions?: Transaction[];
    fundingLocations?: FundingLocation[];
    banks?: Bank[];
    categories?: CategoryItem[];
  },
  positionId: string,
): PositionTradeDetailRow[] {
  const banks = state.banks || [];
  const fundingById = new Map(
    (state.fundingLocations || []).map((f) => [f.id, f]),
  );
  const categoryById = new Map((state.categories || []).map((c) => [c.id, c]));

  return (state.transactions || [])
    .filter((t) => t.position_id === positionId && t.is_deleted !== 1)
    .map((t) => {
      const funding = fundingById.get(t.source_funding_id);
      const fundingLabel = funding
        ? formatFundingLabel(funding, banks)
        : t.source_funding_id || "—";
      const category = categoryById.get(t.category_id);
      const categoryLabel = category?.name || "—";
      return {
        id: t.id,
        kind: t.kind || "cash",
        date: t.date,
        quantity: t.quantity ?? null,
        amount: t.amount,
        description: t.description ?? null,
        fundingLabel,
        categoryLabel,
      };
    })
    .sort((a, b) => {
      const byDate = b.date.localeCompare(a.date);
      if (byDate !== 0) return byDate;
      return b.id.localeCompare(a.id);
    });
}

/** 僅基金（fund）與 ETF（etf）持倉提供個人配息入口。 */
export function canRecordDividendAssetClass(assetClass: unknown): boolean {
  const cls = normalizePortfolioAssetClass(assetClass);
  return cls === "fund" || cls === "etf";
}

/** 計算單一持倉累計配息（排除軟刪，僅統計 kind === "dividend"）。 */
export function sumPositionDividends(
  transactions: Transaction[] | undefined,
  positionId: string,
): number {
  let total = currency(0);
  for (const t of transactions || []) {
    if (
      t.position_id === positionId &&
      t.is_deleted !== 1 &&
      t.kind === "dividend"
    ) {
      total = total.add(t.amount);
    }
  }
  return total.value;
}

/**
 * 表單層專用哨兵值：代表送出時才自動建立「投資 → 配息」收入科目；
 * 送出前會解析為真實 category id，絕不寫入 store 或 D1。
 */
export const AUTO_DIVIDEND_CATEGORY_VALUE = "__auto_invest_dividend__";
export const DEFAULT_INVEST_GROUP_ID = "group_invest_default";
export const DEFAULT_DIVIDEND_CATEGORY_ID = "cat_invest_dividend_default";

/**
 * 挑選配息預設收入科目（僅比對名稱含「配息」且不含否定詞「非配息」之有效收入科目）：
 * 1) 「投資」群組內名稱含「配息」的收入科目
 * 2) 任一群組內名稱含「配息」的收入科目
 * 3) 無則回傳空字串（不回退到「股息」或「薪資」等其他收入科目）
 */
export function pickDefaultDividendCategoryId(
  categories: CategoryItem[],
  groups: CategoryGroup[],
): string {
  const activeIncome = categories.filter(
    (c) =>
      c.is_deleted !== 1 &&
      c.type === "income" &&
      c.name.includes("配息") &&
      // 排除「非配息」等否定詞，避免誤選為預設配息科目
      !c.name.includes("非配息"),
  );
  if (activeIncome.length === 0) return "";
  const investGroupIds = new Set(
    groups
      .filter((g) => g.is_deleted !== 1 && g.name.trim() === "投資")
      .map((g) => g.id),
  );
  const match =
    activeIncome.find((c) => investGroupIds.has(c.group_id)) || activeIncome[0];
  return match?.id ?? "";
}

/**
 * 標的顯示文案：symbol 與 name 相同、或 name 已含 symbol 時不重複拼接。
 */
export function formatInstrumentLabel(
  instrument: Pick<Instrument, "symbol" | "name">,
  separator = " ",
): string {
  const symbol = instrument.symbol?.trim() ?? "";
  const name = instrument.name?.trim() ?? "";
  if (!symbol) return name;
  if (!name) return symbol;
  if (symbol === name) return name;
  if (name.includes(symbol)) return name;
  if (symbol.includes(name)) return symbol;
  return `${symbol}${separator}${name}`;
}

/** 水位計算略過：軟刪、已實現損益虛擬流水 */
export function affectsTankBalance(tx: Transaction): boolean {
  if (tx.is_deleted === 1) return false;
  const kind = normalizeTxKind(tx);
  return kind !== "realized";
}

/** 試算表略過：轉帳、買賣本金 */
export function affectsMonthProjection(tx: Transaction): boolean {
  if (tx.is_deleted === 1) return false;
  if (tx.dest_funding_id != null) return false;
  const kind = normalizeTxKind(tx);
  if (kind === "buy" || kind === "sell") return false;
  return true;
}

export function getPositionViews(
  state: Pick<SystemState, "instruments" | "positions">,
): PositionView[] {
  const instruments = new Map(
    (state.instruments || [])
      .filter((i) => i.is_deleted !== 1)
      .map((i) => [i.id, i]),
  );

  return (state.positions || [])
    .filter((p) => p.is_deleted !== 1)
    .map((p) => {
      const instrument = instruments.get(p.instrument_id);
      if (!instrument) {
        return null;
      }
      const market_value = currency(p.quantity).multiply(
        instrument.last_price,
      ).value;
      const unrealized_pnl = currency(market_value).subtract(
        p.cost_basis,
      ).value;
      return {
        ...p,
        instrument,
        market_value,
        unrealized_pnl,
      };
    })
    .filter((v): v is PositionView => v != null);
}

export function getPortfolioTotalsTwd(
  state: Pick<SystemState, "instruments" | "positions">,
  rates: Record<string, number>,
): { cost: number; market: number; unrealized: number } {
  const views = getPositionViews(state);
  let cost = currency(0);
  let market = currency(0);
  for (const v of views) {
    const ccy = v.instrument.currency;
    const toTwd = (n: number) => {
      if (ccy === "TWD") return n;
      const rate = rates[ccy];
      if (!rate || rate === 0) return n;
      return currency(n).divide(rate).value;
    };
    cost = cost.add(toTwd(v.cost_basis));
    market = market.add(toTwd(v.market_value));
  }
  return {
    cost: cost.value,
    market: market.value,
    unrealized: currency(market).subtract(cost).value,
  };
}

function tankBalanceTwd(t: Tank, rates: Record<string, number>): number {
  if (t.currency === "TWD") return t.balance;
  const rate = rates[t.currency];
  if (!rate) return t.balance;
  return currency(t.balance).divide(rate).value;
}

/** 水箱淨資產（TWD）；不含負債（如信用卡）、不含貸款、不含持倉。 */
export function getTanksNetWorthTwd(
  tanksWithBalances: Tank[],
  tankTypes: TankTypeDefinition[],
  rates: Record<string, number>,
): number {
  const active = tanksWithBalances.filter((t) => t.is_deleted !== 1);
  const assets = active
    .filter((t) => isAssetClassification(t, tankTypes))
    .reduce((sum, t) => sum + tankBalanceTwd(t, rates), 0);
  return currency(assets).value;
}

/**
 * 個人淨資產（TWD）＝水箱 ± 負債水位 ＋ 個人持倉市值 ＋（可選）本人共享投資持有。
 * 不含個人貸款餘額。傳入 `userId` 時才計入共享投資簿資本帳戶持有。
 * `tanksWithBalances` 請先經 `getTanksWithBalances` 投影。
 */
export function getPersonalNetWorthTwd(
  state: SystemState,
  rates: Record<string, number>,
  tanksWithBalances: Tank[],
  opts?: { userId?: string | null },
): {
  tanks: number;
  portfolio: number;
  sharedBooks: number;
  total: number;
} {
  const tanksNet = getTanksNetWorthTwd(
    tanksWithBalances,
    state.tankTypes || [],
    rates,
  );
  const portfolio = getPortfolioTotalsTwd(state, rates).market;
  const sharedBooks = getMySharedBooksEquityTwd(
    state.portfolioBooks,
    state.portfolioMembers,
    state.portfolioParticipants,
    state.portfolioCapitalEvents,
    opts?.userId,
    rates,
  );
  return {
    tanks: tanksNet,
    portfolio,
    sharedBooks,
    total: currency(tanksNet).add(portfolio).add(sharedBooks).value,
  };
}
