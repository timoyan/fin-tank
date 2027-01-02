/** 水箱類型 ID（指向 TankTypeDefinition.id） */
export type TankType = string;

export type TankClassification = "asset" | "liability";

/** 可 CRUD 的水箱類型定義 */
export interface TankTypeDefinition {
  id: string;
  name: string;
  classification: TankClassification;
  /** 1 = 可一鍵結清 */
  can_payoff: number;
  /** 1 = 可作投資買／賣／配息的出入金帳戶 */
  can_use_for_investment: number;
  updated_at: number;
  is_deleted: number;
}

/** 幣別代碼（ISO 風格字串；常見 TWD／USD／JPY／EUR） */
export type CurrencyCode = string;

/** 資金位置種類（`funding_locations.kind`） */
export type FundingKind = "bank_account" | "credit_card" | "cash" | "other";

export interface Bank {
  id: string;
  name: string;
  /** 大概出帳日 1–31；選填 */
  typical_statement_day: number | null;
  updated_at: number;
  is_deleted: number;
}

/**
 * 資金位置（D1 `funding_locations`；取代扁平 tanks 主寫入）。
 */
export interface FundingLocation {
  id: string;
  name: string;
  kind: FundingKind;
  /** bank_account／credit_card 必填；cash／other 為 null */
  bank_id: string | null;
  currency: CurrencyCode;
  balance: number;
  card_last4?: string | null;
  /** other 用；cash／bank_account／credit_card 視為可支付 */
  can_pay: number;
  updated_at: number;
  is_deleted: number;
}

/**
 * @deprecated 遷移／相容用扁平水箱；新寫入請用 FundingLocation。
 * 可帶 kind／bank_id／can_pay 供遷移推導。
 */
export interface Tank {
  id: string;
  name: string;
  /** 對應 TankTypeDefinition.id */
  type: TankType;
  balance: number;
  currency: CurrencyCode;
  card_last4?: string | null;
  kind?: FundingKind;
  bank_id?: string | null;
  can_pay?: number;
  updated_at: number;
  is_deleted: number;
}

export type LedgerStatus = "open" | "closed";

/** 正規化帳本狀態；舊 `"settled"` 視為 `"closed"` */
export function normalizeLedgerStatus(status: unknown): LedgerStatus {
  if (status === "closed" || status === "settled") return "closed";
  return "open";
}

export function isLedgerStatusClosed(status: unknown): boolean {
  return normalizeLedgerStatus(status) === "closed";
}

export type LedgerMemberRole = "owner" | "editor" | "viewer";

/** 共享帳本成員（sync 拉取；角色變更走邀請／成員 API） */
export interface LedgerMember {
  ledger_id: string;
  user_id: string;
  role: LedgerMemberRole;
  /** 顯示用暱稱（伺服器 JOIN；可空） */
  nickname?: string | null;
  updated_at: number;
}

/**
 * 未註冊分攤參與者（僅顯示名稱；不可登入改帳）。
 * `id` 可出現在 `LedgerMoneySplit.user_id`（與真正 users.id 共用字串欄位）。
 */
export interface LedgerParticipant {
  ledger_id: string;
  id: string;
  display_name: string;
  /** 預留：日後邀請綁定；v1 恒 null */
  linked_user_id?: string | null;
  updated_at: number;
  is_deleted: number;
}

/** 共享帳本（獨立於總帳；關閉後唯讀，不自動寫入 Transaction） */
export interface Ledger {
  id: string;
  name: string;
  start_date: string; // YYYY-MM-DD
  end_date: string | null;
  note: string | null;
  status: LedgerStatus;
  /** 擁有者 user_id（= D1 ledgers.user_id）；共編後辨識關閉／刪除權限 */
  owner_user_id?: string | null;
  /** 1 = Owner 暫停共編；成員仍可讀，僅 owner 可寫費用／欄位 */
  sharing_paused: 0 | 1;
  /** 最近一次暫停／恢復時間（ms）；未設定為 null */
  sharing_paused_at: number | null;
  /** 1 = 允許外部 AI 代理（MCP）存取；0 = 僅封鎖外部 Agent（預設 1） */
  allow_mcp_access?: 0 | 1;
  updated_at: number;
  is_deleted: number;
}

/** 共享帳本專用科目（每帳本一份；建立帳本時種子） */
export interface LedgerCategory {
  id: string;
  ledger_id: string;
  name: string;
  updated_at: number;
  is_deleted: number;
}

/** 使用者個人的帳本科目範本（personal sync；不屬帳本 scope） */
export interface LedgerCategoryTemplate {
  id: string;
  name: string;
  /** 有序科目名稱；套用時依序物化為新 ledgerCategories */
  names: string[];
  updated_at: number;
  is_deleted: number;
}

export function newLedgerCategoryTemplateId(): string {
  return `lctpl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export type LedgerExpenseSource = "manual" | "receipt" | "voice";

/** 共享帳本流水方向：支出／收入（舊資料缺省視為支出） */
export type LedgerEntryType = "expense" | "income";

/**
 * 實付或分攤的一員金額（台幣正數）。
 * `user_id` 可為 `ledger_members.user_id` 或 `ledger_participants.id`。
 */
export type LedgerMoneySplit = {
  user_id: string;
  amount_twd: number;
};

/** 共享流水收據 metadata（binary 在 R2；最多 8 張） */
export type LedgerReceiptMeta = {
  id: string;
  content_type: string;
  updated_at: number;
};

/**
 * 共享帳本流水（非 Transaction）。
 * 直接記台幣／外幣／手續費，不計算匯率。
 * 支出成本（TWD）= amount_twd + fee_twd；收入貢獻 = amount_twd（fee 通常為 0）。
 * pay_splits＝誰實付／撥入多少；cost_shares＝誰分攤多少（支出；收入為 []）。
 * payer_user_id／payer：主實付快取（相容舊 UI／語音）。
 */
export interface LedgerExpense {
  id: string;
  ledger_id: string;
  date: string; // YYYY-MM-DD
  category_id: string; // LedgerCategory.id
  entry_type: LedgerEntryType;
  amount_twd: number;
  amount_foreign: number;
  foreign_currency: CurrencyCode | null;
  fee_twd: number;
  description: string | null;
  /**
   * 舊版付款人自由文字（顯示快取／遷移）；對帳認 pay_splits／payer_user_id。
   */
  payer: string | null;
  /** 主實付快取（實付金額最大者）；相容舊欄位 */
  payer_user_id: string | null;
  /** 誰實付／撥入多少（加總＝成本） */
  pay_splits: LedgerMoneySplit[];
  /** 誰分攤多少（支出加總＝成本；收入為 []；空陣列＝舊資料未記分攤） */
  cost_shares: LedgerMoneySplit[];
  /** 建立者（共編稽核；可空＝舊資料） */
  created_by: string | null;
  /** 收據清單（R2）；優先於單欄 receipt_url */
  receipts: LedgerReceiptMeta[];
  /**
   * 相容舊客戶端：第一張收據的 GET 路徑；無圖時為 null。
   * 讀取請優先用 `receipts`。
   */
  receipt_url: string | null;
  voice_note_url: string | null;
  source: LedgerExpenseSource;
  /** 舊版結算進總帳留下的交易 id；唯讀顯示，新流程不再寫入 */
  settled_tx_id: string | null;
  updated_at: number;
  is_deleted: number;
}

export interface CategoryGroup {
  id: string;
  name: string;
  updated_at: number;
  is_deleted: number;
}

export interface CategoryItem {
  id: string;
  group_id: string;
  name: string;
  type: "income" | "expense";
  updated_at: number;
  is_deleted: number;
}

/** 現金為 cash；投資事件見 buy/sell/dividend/fee；realized 只進試算表不碰水位 */
export type TransactionKind =
  "cash" | "buy" | "sell" | "dividend" | "fee" | "realized";

export interface Transaction {
  id: string;
  date: string; // YYYY-MM-DD
  category_id: string;
  amount: number; // 交易金額 (正數代表流入/收入，負數代表流出/支出/扣款)
  source_funding_id: string; // 來源資金位置
  dest_funding_id: string | null; // 目的（轉帳）；非轉帳則 null
  description: string | null;
  currency: CurrencyCode;
  exchange_rate: number; // 外幣單位／1 TWD（與匯率表相同；TWD=1；例 USD≈0.0307）；記帳時鎖定
  updated_at: number; // Epoch 時間戳記 (ms)
  is_deleted: number; // 0: 正常, 1: 軟刪除
  kind?: TransactionKind;
  position_id?: string | null;
  quantity?: number | null;
}

export type PortfolioAssetClass = "stock" | "etf" | "fund";

export interface Instrument {
  id: string;
  symbol: string;
  name: string;
  currency: CurrencyCode;
  /** 股票／ETF／基金（與共享簿語意相同） */
  asset_class: PortfolioAssetClass;
  last_price: number;
  last_price_at: number;
  /**
   * 價格資料來源供應商代碼：`"sitca_fund"`（境內基金）、`"tdcc_fund"`（境外基金）、
   * `"tw_stock"`（TWD 台股／ETF）或 `"us_stock"`（USD 美股／ETF）。
   * `null`／缺省＝未連結（完全手動維護價格）。與 `data_source_code` 成對出現。
   */
  data_source_provider?: string | null;
  /** 該標的在 `data_source_provider` 下的識別碼（投信公會基金統編／代碼、境外基金 ISIN／代碼、台股／ETF 代號或美股／ETF 代號，大寫）；未連結為 `null`。 */
  data_source_code?: string | null;
  /** 最近一次成功同步取得的淨值／收盤價日期（YYYY-MM-DD）；尚未成功同步過為 `null`。 */
  last_synced_nav_date?: string | null;
  updated_at: number;
  is_deleted: number;
}

/** Shared portfolio book (L2-style; does not debit personal tanks). */
export interface PortfolioBook {
  id: string;
  name: string;
  /** 簿本位幣：資本帳戶與摘要以此顯示 */
  currency: CurrencyCode;
  status: LedgerStatus;
  owner_user_id?: string | null;
  sharing_paused: 0 | 1;
  sharing_paused_at: number | null;
  /** 1 = 允許外部 AI 代理（MCP）存取；0 = 僅封鎖外部 Agent（預設 1） */
  allow_mcp_access?: 0 | 1;
  updated_at: number;
  is_deleted: number;
}

export interface PortfolioMember {
  book_id: string;
  user_id: string;
  role: LedgerMemberRole;
  nickname?: string | null;
  updated_at: number;
}

/** 投資簿訪客：僅顯示名稱，無登入／無協作權（對齊 ledger_participants） */
export interface PortfolioParticipant {
  book_id: string;
  id: string;
  display_name: string;
  linked_user_id?: string | null;
  updated_at: number;
  is_deleted: number;
}

export type PortfolioCapitalEventKind = "contribute" | "withdraw" | "pnl";

/** 依人資本／損益流水（試算表風格；不依賴標的） */
export interface PortfolioCapitalEvent {
  id: string;
  book_id: string;
  kind: PortfolioCapitalEventKind;
  /** 登入成員；與 participant_id 二擇一 */
  member_user_id: string | null;
  /** 訪客；與 member_user_id 二擇一 */
  participant_id: string | null;
  /** contribute/withdraw 須 >0；pnl 可正可負 */
  amount: number;
  currency: CurrencyCode;
  note: string | null;
  created_by: string | null;
  date: string;
  updated_at: number;
  is_deleted: number;
}

export interface PortfolioPartyCapitalView {
  partyKey: string;
  label: string;
  member_user_id: string | null;
  participant_id: string | null;
  capital: number;
  pnl: number;
  equity: number;
  returnPct: number | null;
}

/** 資本帳戶單年列（滾本金；報酬分母＝年初本金＋年增資） */
export interface PortfolioPartyCapitalYearRow {
  year: number;
  opening: number;
  contribute: number;
  withdraw: number;
  netCw: number;
  capital: number;
  invested: number;
  pnl: number;
  equity: number;
  returnPct: number | null;
}

export interface PortfolioPartyCapitalYearView {
  partyKey: string;
  label: string;
  member_user_id: string | null;
  participant_id: string | null;
  years: PortfolioPartyCapitalYearRow[];
}

/** 174: Shared portfolio book-scoped instrument (stock / ETF / fund). */
export interface PortfolioBookInstrument {
  id: string;
  book_id: string;
  symbol: string;
  name: string;
  currency: "TWD" | "USD";
  asset_class: PortfolioAssetClass;
  last_price: number;
  last_price_at: number;
  data_source_provider: string | null;
  data_source_code: string | null;
  last_synced_nav_date: string | null;
  updated_at: number;
  is_deleted: number;
}

/** 174: Shared portfolio book-scoped moving-average position. */
export interface PortfolioBookPosition {
  id: string;
  book_id: string;
  instrument_id: string;
  quantity: number;
  cost_basis: number;
  updated_at: number;
  is_deleted: number;
}

export type PortfolioBookTradeKind = "buy" | "sell" | "dividend";

/** 174: Shared portfolio book-scoped chronological trade event. */
export interface PortfolioBookTrade {
  id: string;
  book_id: string;
  instrument_id: string;
  kind: PortfolioBookTradeKind;
  date: string;
  quantity: number;
  unit_price: number;
  amount: number;
  fee: number;
  realized_pnl: number | null;
  currency: "TWD" | "USD";
  note: string | null;
  created_by: string | null;
  updated_at: number;
  is_deleted: number;
}

export interface PortfolioBookPositionView {
  instrument: PortfolioBookInstrument;
  position: PortfolioBookPosition | null;
  quantity: number;
  costBasis: number;
  avgCost: number;
  marketValue: number;
  unrealizedPnl: number;
  unrealizedPct: number | null;
  realizedPnlTotal: number;
  dividendTotal: number;
  marketValueBookCcy: number;
  costBasisBookCcy: number;
  unrealizedPnlBookCcy: number;
}

export interface PortfolioBookHoldingsSummary {
  bookCurrency: "TWD" | "USD";
  totalMarketValue: number;
  totalCostBasis: number;
  totalUnrealizedPnl: number;
  totalUnrealizedPct: number | null;
  totalRealizedPnl: number;
  totalDividends: number;
  netCapitalInBookCcy: number;
  uninvestedCashRef: number;
}

/** 一標的一持倉；quantity + cost_basis 採移動平均 */
export interface Position {
  id: string;
  instrument_id: string;
  quantity: number;
  cost_basis: number; // 累計成本（與 instrument.currency 同幣）
  updated_at: number;
  is_deleted: number;
}

export type ScheduleKind = "cash" | "transfer" | "invest_buy";
export type ScheduleFrequency =
  "daily" | "weekly" | "monthly" | "yearly" | "custom";

/** v2＝可自動補登候選；legacy＝僅對照／重建，不入帳 */
export type ScheduleRuleModel = "v2" | "legacy";

/** 僅 legacy 規則：待重建／已重建／已忽略 */
export type ScheduleLegacyStatus = "pending" | "rebuilt" | "dismissed";

export interface ScheduleRule {
  id: string;
  name: string;
  /** 舊資料缺省視為 cash */
  kind: ScheduleKind;
  amount: number;
  currency: CurrencyCode;
  frequency: ScheduleFrequency;
  /** weekly／daily／monthly／yearly 的間隔倍數；custom 可忽略 */
  interval: number;
  /** custom：每隔幾年（可為 0） */
  intervalYears: number;
  /** custom：每隔幾月（可為 0） */
  intervalMonths: number;
  /** custom：每隔幾週（可為 0） */
  intervalWeeks: number;
  /** custom：每隔幾天（可為 0；年／月／週／日不可全 0） */
  intervalDays: number;
  /** monthly／yearly：幾號；短月改月底 */
  dayOfMonth?: number | null;
  /** weekly：0=日 … 6=六 */
  weekday?: number | null;
  /** yearly：1–12 */
  monthOfYear?: number | null;
  /**
   * 排程錨點日（應用內為該 timezone 的日曆 YYYY-MM-DD）。
   * 寫入 D1 時轉成 UTC ISO。
   */
  startDate: string;
  endDate?: string | null;
  /** IANA 時區，例如 Asia/Taipei；日期以此時區解讀 */
  timezone: string;
  source_funding_id: string;
  dest_funding_id?: string | null;
  /** cash 必填；transfer／invest 可用 system-* */
  category_id?: string | null;
  /** invest_buy 必填 */
  instrument_id?: string | null;
  /**
   * `"v2"`＝新模型可自動入帳；缺省或 `"legacy"`＝舊規則（不補登）。
   */
  rule_model: ScheduleRuleModel;
  /** 暫停則不補登（僅對 v2 有意義） */
  is_paused: number;
  /** 僅 legacy：對照區狀態；v2 為 null */
  legacy_status: ScheduleLegacyStatus | null;
  updated_at: number;
  is_deleted: number;
}

export interface ExchangeRates {
  rates: Record<string, number>; // 以 TWD 為基準的匯率對，如 { "USD": 0.0307, "TWD": 1.0 }
  updated_at: number;
}

export type LoanKind = "mortgage" | "personal_credit" | "other";
export type LoanStatus = "open" | "paid_off";

/** 個人貸款（非水箱）；利率見 loan_rate_periods */
export interface Loan {
  id: string;
  name: string;
  kind: LoanKind;
  currency: CurrencyCode;
  original_principal: number;
  balance: number;
  payment_amount: number;
  term_months: number | null;
  payment_day: number;
  debit_funding_id: string;
  interest_category_id: string;
  principal_category_id: string;
  fee_category_id: string | null;
  start_date: string;
  end_date: string;
  grace_end_date: string | null;
  /** 自動扣款起始日（含）；新增時設為今日，不回溯起息日前流水 */
  debit_from_date: string;
  status: LoanStatus;
  note: string | null;
  updated_at: number;
  is_deleted: number;
}

export interface LoanRatePeriod {
  id: string;
  loan_id: string;
  effective_from: string;
  annual_rate_pct: number;
  updated_at: number;
  is_deleted: number;
}

/** 銀行帳單繳費紀錄（不進 transactions，獨立集合） */
export interface BankBillPayment {
  id: string;
  user_id: string;
  /** 哪家銀行的帳單（references Bank.id） */
  bank_id: string;
  /** 帳單年月，格式 YYYY-MM（e.g. "2026-08"） */
  bill_year_month: string;
  /** 帳單總額，固定 TWD */
  amount: number;
  /** 固定 'TWD'（初版） */
  currency: "TWD";
  /** 扣款來源資金位置 id（references FundingLocation.id） */
  debit_funding_id: string;
  /** 繳費時間戳記（ms） */
  paid_at: number;
  /** 可選備註 */
  note?: string;
  updated_at: number;
  is_deleted: number;
}

export type RetirementDisplayMode = "real" | "nominal";
export type RetirementExternalAssetCategory =
  "insurance" | "pension_account" | "other";
export type RetirementCashflowEventCategory =
  "pension" | "insurance" | "education" | "housing" | "milestone";
export type RetirementCashflowDirection = "inflow" | "outflow";
export type RetirementCashflowFrequency = "monthly" | "yearly" | "one_time";
export type RetirementTargetMode =
  "living_expense" | "passive_income" | "final_asset";
export type RetirementAssetCheckpoint = "retirement_age" | "life_expectancy";

/** 勞保老年年金設定 */
export interface LaborInsuranceConfig {
  enabled: boolean;
  accumulatedYears: number;
  futureContributeYears: number;
  avgMonthlySalary: number;
  claimAge: number;
  haircutPct: number;
  manualMonthlyOverride: number | null;
}

/** 勞退新制個人專戶設定 */
export interface LaborPensionConfig {
  enabled: boolean;
  currentBalance: number;
  balanceAsOfDate: string;
  monthlySalary: number;
  employerRatePct: number;
  voluntaryRatePct: number;
  expectedReturnPct: number;
  futureContributeYears: number;
  claimAge: number;
  payoutMode: "monthly" | "lump_sum";
  annuityYears: number;
  manualMonthlyOverride: number | null;
}

/** 國民年金老年年金設定 */
export interface NationalPensionConfig {
  enabled: boolean;
  accumulatedYears: number;
  futureContributeYears: number;
  monthlyInsuredBase: number;
  formulaMode: "auto" | "A" | "B";
  formulaASupplement: number;
  claimAge: number;
  manualMonthlyOverride: number | null;
}

export interface RetirementPlan {
  id: string;
  birth_year: number;
  target_retirement_age: number;
  life_expectancy_age: number;
  pre_retire_monthly_contribution: number;
  post_retire_monthly_expense: number;
  inflation_rate_pct: number;
  cash_return_pct: number;
  invest_pre_return_pct: number;
  invest_post_return_pct: number;
  display_mode: RetirementDisplayMode;
  target_mode: RetirementTargetMode;
  swr_pct: number;
  deduct_pensions_from_target: boolean;
  target_monthly_passive_income_twd: number;
  target_final_asset_twd: number;
  final_asset_checkpoint: RetirementAssetCheckpoint;
  linked_funding_ids: string[];
  linked_instrument_ids: string[];
  linked_book_ids: string[];
  labor_insurance: LaborInsuranceConfig;
  labor_pension: LaborPensionConfig;
  national_pension: NationalPensionConfig;
  updated_at: number;
  is_deleted: number;
}

export interface RetirementExternalAsset {
  id: string;
  name: string;
  category: RetirementExternalAssetCategory;
  current_value_twd: number;
  expected_return_pct: number;
  note?: string | null;
  updated_at: number;
  is_deleted: number;
}

export interface RetirementCashflowEvent {
  id: string;
  name: string;
  category: RetirementCashflowEventCategory;
  direction: RetirementCashflowDirection;
  frequency: RetirementCashflowFrequency;
  amount_twd: number;
  start_age: number;
  end_age: number | null;
  adjust_for_inflation: boolean;
  updated_at: number;
  is_deleted: number;
}

export const DEFAULT_LABOR_INSURANCE_CONFIG: LaborInsuranceConfig = {
  enabled: false,
  accumulatedYears: 0,
  futureContributeYears: 10,
  avgMonthlySalary: 45800,
  claimAge: 65,
  haircutPct: 100,
  manualMonthlyOverride: null,
};

export const DEFAULT_LABOR_PENSION_CONFIG: LaborPensionConfig = {
  enabled: false,
  currentBalance: 0,
  balanceAsOfDate: "",
  monthlySalary: 45800,
  employerRatePct: 6,
  voluntaryRatePct: 0,
  expectedReturnPct: 4.0,
  futureContributeYears: 10,
  claimAge: 60,
  payoutMode: "monthly",
  annuityYears: 20,
  manualMonthlyOverride: null,
};

export const DEFAULT_NATIONAL_PENSION_CONFIG: NationalPensionConfig = {
  enabled: false,
  accumulatedYears: 0,
  futureContributeYears: 0,
  monthlyInsuredBase: 21103,
  formulaMode: "auto",
  formulaASupplement: 4049,
  claimAge: 65,
  manualMonthlyOverride: null,
};

export function createDefaultRetirementPlan(now = 0): RetirementPlan {
  return {
    id: "default",
    birth_year: 1990,
    target_retirement_age: 60,
    life_expectancy_age: 90,
    pre_retire_monthly_contribution: 0,
    post_retire_monthly_expense: 40000,
    inflation_rate_pct: 2.0,
    cash_return_pct: 1.5,
    invest_pre_return_pct: 6.5,
    invest_post_return_pct: 4.5,
    display_mode: "real",
    target_mode: "living_expense",
    swr_pct: 4.0,
    deduct_pensions_from_target: false,
    target_monthly_passive_income_twd: 60000,
    target_final_asset_twd: 10000000,
    final_asset_checkpoint: "life_expectancy",
    linked_funding_ids: [],
    linked_instrument_ids: [],
    linked_book_ids: [],
    labor_insurance: { ...DEFAULT_LABOR_INSURANCE_CONFIG },
    labor_pension: { ...DEFAULT_LABOR_PENSION_CONFIG },
    national_pension: { ...DEFAULT_NATIONAL_PENSION_CONFIG },
    updated_at: now,
    is_deleted: 0,
  };
}

function asFiniteNumber(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}

function asRecord(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}

export function normalizeLaborInsuranceConfig(
  raw: unknown,
): LaborInsuranceConfig {
  const obj = asRecord(raw);
  return {
    enabled: Boolean(obj.enabled),
    accumulatedYears: Math.max(0, asFiniteNumber(obj.accumulatedYears, 0)),
    futureContributeYears: Math.max(
      0,
      asFiniteNumber(obj.futureContributeYears, 10),
    ),
    avgMonthlySalary: Math.max(0, asFiniteNumber(obj.avgMonthlySalary, 45800)),
    claimAge: Math.min(70, Math.max(60, asFiniteNumber(obj.claimAge, 65))),
    haircutPct: Math.min(100, Math.max(0, asFiniteNumber(obj.haircutPct, 100))),
    manualMonthlyOverride:
      typeof obj.manualMonthlyOverride === "number" &&
      Number.isFinite(obj.manualMonthlyOverride)
        ? Math.max(0, obj.manualMonthlyOverride)
        : null,
  };
}

export function normalizeLaborPensionConfig(raw: unknown): LaborPensionConfig {
  const obj = asRecord(raw);
  return {
    enabled: Boolean(obj.enabled),
    currentBalance: Math.max(0, asFiniteNumber(obj.currentBalance, 0)),
    balanceAsOfDate:
      typeof obj.balanceAsOfDate === "string" ? obj.balanceAsOfDate : "",
    monthlySalary: Math.max(0, asFiniteNumber(obj.monthlySalary, 45800)),
    employerRatePct: Math.min(
      100,
      Math.max(0, asFiniteNumber(obj.employerRatePct, 6)),
    ),
    voluntaryRatePct: Math.min(
      6,
      Math.max(0, asFiniteNumber(obj.voluntaryRatePct, 0)),
    ),
    expectedReturnPct: asFiniteNumber(obj.expectedReturnPct, 4.0),
    futureContributeYears: Math.max(
      0,
      asFiniteNumber(obj.futureContributeYears, 10),
    ),
    claimAge: Math.max(60, asFiniteNumber(obj.claimAge, 60)),
    payoutMode: obj.payoutMode === "lump_sum" ? "lump_sum" : "monthly",
    annuityYears: Math.max(1, asFiniteNumber(obj.annuityYears, 20)),
    manualMonthlyOverride:
      typeof obj.manualMonthlyOverride === "number" &&
      Number.isFinite(obj.manualMonthlyOverride)
        ? Math.max(0, obj.manualMonthlyOverride)
        : null,
  };
}

export function normalizeNationalPensionConfig(
  raw: unknown,
): NationalPensionConfig {
  const obj = asRecord(raw);
  const mode = obj.formulaMode;
  return {
    enabled: Boolean(obj.enabled),
    accumulatedYears: Math.max(0, asFiniteNumber(obj.accumulatedYears, 0)),
    futureContributeYears: Math.max(
      0,
      asFiniteNumber(obj.futureContributeYears, 0),
    ),
    monthlyInsuredBase: Math.max(
      0,
      asFiniteNumber(obj.monthlyInsuredBase, 21103),
    ),
    formulaMode: mode === "A" || mode === "B" ? mode : "auto",
    formulaASupplement: Math.max(
      0,
      asFiniteNumber(obj.formulaASupplement, 4049),
    ),
    claimAge: Math.max(65, asFiniteNumber(obj.claimAge, 65)),
    manualMonthlyOverride:
      typeof obj.manualMonthlyOverride === "number" &&
      Number.isFinite(obj.manualMonthlyOverride)
        ? Math.max(0, obj.manualMonthlyOverride)
        : null,
  };
}

function clampRound(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(value)));
}

export function normalizeRetirementPlan(
  raw: Partial<RetirementPlan> & Record<string, unknown>,
): RetirementPlan {
  const defaults = createDefaultRetirementPlan(0);
  const birthYear = clampRound(
    asFiniteNumber(raw.birth_year ?? raw.birthYear, defaults.birth_year),
    1900,
    2100,
  );
  const targetRetirementAge = clampRound(
    asFiniteNumber(
      raw.target_retirement_age ?? raw.targetRetirementAge,
      defaults.target_retirement_age,
    ),
    18,
    100,
  );
  const lifeExpectancyAge = clampRound(
    asFiniteNumber(
      raw.life_expectancy_age ?? raw.lifeExpectancyAge,
      defaults.life_expectancy_age,
    ),
    20,
    120,
  );
  const displayModeRaw = raw.display_mode ?? raw.displayMode;
  const targetModeRaw = raw.target_mode ?? raw.targetMode;
  const targetMode: RetirementTargetMode =
    targetModeRaw === "passive_income" || targetModeRaw === "final_asset"
      ? targetModeRaw
      : "living_expense";
  const checkpointRaw = raw.final_asset_checkpoint ?? raw.finalAssetCheckpoint;
  const finalAssetCheckpoint: RetirementAssetCheckpoint =
    checkpointRaw === "retirement_age" ? "retirement_age" : "life_expectancy";
  const swrRaw = asFiniteNumber(raw.swr_pct ?? raw.swrPct, defaults.swr_pct);
  const swrPct = Math.min(20, Math.max(0.5, swrRaw));
  const deductRaw =
    raw.deduct_pensions_from_target ?? raw.deductPensionsFromTarget;
  return {
    id: typeof raw.id === "string" && raw.id ? raw.id : "default",
    birth_year: birthYear,
    target_retirement_age: targetRetirementAge,
    life_expectancy_age: lifeExpectancyAge,
    pre_retire_monthly_contribution: Math.max(
      0,
      asFiniteNumber(
        raw.pre_retire_monthly_contribution ?? raw.preRetireMonthlyContribution,
        defaults.pre_retire_monthly_contribution,
      ),
    ),
    post_retire_monthly_expense: Math.max(
      0,
      asFiniteNumber(
        raw.post_retire_monthly_expense ?? raw.postRetireMonthlyExpense,
        defaults.post_retire_monthly_expense,
      ),
    ),
    inflation_rate_pct: asFiniteNumber(
      raw.inflation_rate_pct ?? raw.inflationRatePct,
      defaults.inflation_rate_pct,
    ),
    cash_return_pct: asFiniteNumber(
      raw.cash_return_pct ?? raw.cashReturnPct,
      defaults.cash_return_pct,
    ),
    invest_pre_return_pct: asFiniteNumber(
      raw.invest_pre_return_pct ?? raw.investPreReturnPct,
      defaults.invest_pre_return_pct,
    ),
    invest_post_return_pct: asFiniteNumber(
      raw.invest_post_return_pct ?? raw.investPostReturnPct,
      defaults.invest_post_return_pct,
    ),
    display_mode: displayModeRaw === "nominal" ? "nominal" : "real",
    target_mode: targetMode,
    swr_pct: swrPct,
    deduct_pensions_from_target: deductRaw === 1 || deductRaw === true,
    target_monthly_passive_income_twd: Math.max(
      0,
      asFiniteNumber(
        raw.target_monthly_passive_income_twd ??
          raw.targetMonthlyPassiveIncomeTwd,
        defaults.target_monthly_passive_income_twd,
      ),
    ),
    target_final_asset_twd: Math.max(
      0,
      asFiniteNumber(
        raw.target_final_asset_twd ?? raw.targetFinalAssetTwd,
        defaults.target_final_asset_twd,
      ),
    ),
    final_asset_checkpoint: finalAssetCheckpoint,
    linked_funding_ids: asStringArray(
      raw.linked_funding_ids ?? raw.linkedFundingIds,
    ),
    linked_instrument_ids: asStringArray(
      raw.linked_instrument_ids ?? raw.linkedInstrumentIds,
    ),
    linked_book_ids: asStringArray(raw.linked_book_ids ?? raw.linkedBookIds),
    labor_insurance: normalizeLaborInsuranceConfig(
      raw.labor_insurance ?? raw.laborInsurance,
    ),
    labor_pension: normalizeLaborPensionConfig(
      raw.labor_pension ?? raw.laborPension,
    ),
    national_pension: normalizeNationalPensionConfig(
      raw.national_pension ?? raw.nationalPension,
    ),
    updated_at: asFiniteNumber(raw.updated_at, 0),
    is_deleted: raw.is_deleted === 1 ? 1 : 0,
  };
}

export function normalizeRetirementExternalAsset(
  raw: Partial<RetirementExternalAsset> & Record<string, unknown>,
): RetirementExternalAsset {
  const category = raw.category;
  return {
    id: typeof raw.id === "string" ? raw.id : "",
    name: typeof raw.name === "string" ? raw.name : "",
    category:
      category === "pension_account" || category === "other"
        ? category
        : "insurance",
    current_value_twd: asFiniteNumber(
      raw.current_value_twd ?? raw.currentValueTwd,
      0,
    ),
    expected_return_pct: asFiniteNumber(
      raw.expected_return_pct ?? raw.expectedReturnPct,
      2.5,
    ),
    note: typeof raw.note === "string" ? raw.note : null,
    updated_at: asFiniteNumber(raw.updated_at, 0),
    is_deleted: raw.is_deleted === 1 ? 1 : 0,
  };
}

export function normalizeRetirementCashflowEvent(
  raw: Partial<RetirementCashflowEvent> & Record<string, unknown>,
): RetirementCashflowEvent {
  const cat = raw.category;
  const freq = raw.frequency;
  const dir = raw.direction;
  const adj = raw.adjust_for_inflation ?? raw.adjustForInflation;
  const rawEndAge = raw.end_age ?? raw.endAge;
  const parsedEndAge =
    rawEndAge === null ||
    rawEndAge === undefined ||
    (typeof rawEndAge === "string" && rawEndAge.trim() === "")
      ? null
      : clampRound(asFiniteNumber(rawEndAge, 0), 0, 120);
  return {
    id: typeof raw.id === "string" ? raw.id : "",
    name: typeof raw.name === "string" ? raw.name : "",
    category:
      cat === "pension" ||
      cat === "insurance" ||
      cat === "education" ||
      cat === "housing"
        ? cat
        : "milestone",
    direction: dir === "inflow" ? "inflow" : "outflow",
    frequency: freq === "monthly" || freq === "yearly" ? freq : "one_time",
    amount_twd: Math.max(0, asFiniteNumber(raw.amount_twd ?? raw.amountTwd, 0)),
    start_age: clampRound(
      asFiniteNumber(raw.start_age ?? raw.startAge, 30),
      0,
      120,
    ),
    end_age: parsedEndAge,
    adjust_for_inflation:
      adj === undefined ? true : adj === true || adj === 1 || adj === "1",
    updated_at: asFiniteNumber(raw.updated_at, 0),
    is_deleted: raw.is_deleted === 1 ? 1 : 0,
  };
}

export interface SystemState {
  banks: Bank[];
  fundingLocations: FundingLocation[];
  tankTypes: TankTypeDefinition[];
  groups: CategoryGroup[];
  categories: CategoryItem[];
  transactions: Transaction[];
  schedules: ScheduleRule[];
  instruments: Instrument[];
  positions: Position[];
  loans: Loan[];
  loanRatePeriods: LoanRatePeriod[];
  ledgers: Ledger[];
  ledgerCategories: LedgerCategory[];
  ledgerCategoryTemplates: LedgerCategoryTemplate[];
  ledgerExpenses: LedgerExpense[];
  ledgerMembers: LedgerMember[];
  ledgerParticipants: LedgerParticipant[];
  portfolioBooks: PortfolioBook[];
  portfolioMembers: PortfolioMember[];
  portfolioParticipants: PortfolioParticipant[];
  portfolioCapitalEvents: PortfolioCapitalEvent[];
  portfolioInstruments?: PortfolioBookInstrument[];
  portfolioPositions?: PortfolioBookPosition[];
  portfolioTrades?: PortfolioBookTrade[];
  bankBillPayments: BankBillPayment[];
  retirementPlans: RetirementPlan[];
  retirementExternalAssets: RetirementExternalAsset[];
  retirementCashflowEvents: RetirementCashflowEvent[];
  rates: ExchangeRates;
  last_sync_time: number;
  sync_cursor?: string | null;
  /** 114: last-seen per-domain high-water from sync GET `versions`. */
  sync_domain_versions?: Record<string, number>;
}

export interface PositionView extends Position {
  instrument: Instrument;
  market_value: number;
  unrealized_pnl: number;
}

/** 預設共享帳本科目名稱（建立帳本時依 ledger_id 種子新 id） */
export const DEFAULT_LEDGER_CATEGORY_NAMES = [
  "撥入",
  "餐飲",
  "交通",
  "日用品",
  "購物",
  "娛樂",
  "其他",
] as const;

export function newLedgerCategoryId(): string {
  return `ledcat_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

/** 為單一帳本種子預設科目 */
export function seedDefaultLedgerCategories(
  ledgerId: string,
  now = Date.now(),
): LedgerCategory[] {
  return DEFAULT_LEDGER_CATEGORY_NAMES.map((name) => ({
    id: newLedgerCategoryId(),
    ledger_id: ledgerId,
    name,
    updated_at: now,
    is_deleted: 0,
  }));
}
