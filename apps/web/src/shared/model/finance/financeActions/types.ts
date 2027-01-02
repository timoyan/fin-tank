import type { MoveCategoryResult } from "@/shared/model/finance/categoryMigrate";
import type { EditPositionTradeInput } from "@/shared/model/finance/positionReplay";
import type {
  Bank,
  BankBillPayment,
  CategoryGroup,
  CategoryItem,
  CurrencyCode,
  ExchangeRates,
  FundingLocation,
  Instrument,
  Ledger,
  LedgerCategory,
  LedgerCategoryTemplate,
  LedgerExpense,
  LedgerMember,
  LedgerParticipant,
  Loan,
  LoanRatePeriod,
  PortfolioAssetClass,
  PortfolioBook,
  PortfolioBookInstrument,
  PortfolioBookTrade,
  PortfolioBookTradeKind,
  PortfolioCapitalEvent,
  PortfolioMember,
  PortfolioParticipant,
  Position,
  RetirementCashflowEvent,
  RetirementExternalAsset,
  RetirementPlan,
  ScheduleRule,
  SystemState,
  Tank,
  TankTypeDefinition,
  Transaction,
} from "@/shared/model/finance/types";

export type ServerSyncData = Record<string, unknown> & {
  banks?: unknown[];
  fundingLocations?: unknown[];
  tankTypes?: unknown[];
  groups?: unknown[];
  categories?: unknown[];
  ledgerCategoryTemplates?: unknown[];
  transactions?: unknown[];
  schedules?: unknown[];
  instruments?: unknown[];
  positions?: unknown[];
  loans?: unknown[];
  loanRatePeriods?: unknown[];
  bankBillPayments?: unknown[];
  retirementPlans?: unknown[];
  retirementExternalAssets?: unknown[];
  retirementCashflowEvents?: unknown[];
  ledgers?: unknown[];
  trips?: unknown[];
  ledgerCategories?: unknown[];
  tripCategories?: unknown[];
  ledgerExpenses?: unknown[];
  tripExpenses?: unknown[];
  ledgerMembers?: unknown[];
  tripMembers?: unknown[];
  ledgerParticipants?: unknown[];
  portfolioBooks?: unknown[];
  portfolioCapitalEvents?: unknown[];
  portfolioInstruments?: unknown[];
  portfolioPositions?: unknown[];
  portfolioTrades?: unknown[];
  portfolioMembers?: unknown[];
  portfolioParticipants?: unknown[];
  next_cursor?: string | null;
};

export interface FinanceActions {
  saveTransaction: (tx: Omit<Transaction, "updated_at">) => void;
  /** `seed`: cold cache — tx only in RQ list. */
  deleteTransaction: (id: string, seed?: Transaction | null) => void;
  saveSchedule: (rule: Omit<ScheduleRule, "updated_at">) => void;
  /** `seed`: cold cache — schedule only in RQ merge. */
  deleteSchedule: (id: string, seed?: ScheduleRule | null) => void;
  saveBillPayment: (
    payment: Omit<BankBillPayment, "updated_at" | "paid_at" | "is_deleted">,
    /** Cold cache: debit funding only in RQ merge. */
    fundingSeed?: FundingLocation | null,
  ) => string | null;
  /**
   * Soft-delete a bill payment and restore debit funding balance.
   * `seed`: cold cache — payment row only in RQ merge; insert into store then delete.
   * `fundingSeed`: cold cache — debit funding only in RQ; needed to restore balance.
   */
  deleteBillPayment: (
    id: string,
    seed?: BankBillPayment | null,
    fundingSeed?: FundingLocation | null,
  ) => void;
  /**
   * @param ownerUserId 建立時寫入 owner 成員列；共編後辨識關閉／刪除權限
   * @param seedCategories 新建時種子預設帳本科目（預設 true）
   * @param categoryTemplateId 新建時套用科目範本；缺省／null → 系統預設；無效／已刪 → 失敗且不寫入
   * @param categoryTemplateNames 來自 merge 讀取的範本科目（冷快取時 store 可能尚無列）
   * @returns 成功 null；失敗錯誤字串
   */
  saveLedger: (
    ledger: Omit<Ledger, "updated_at">,
    opts?: {
      ownerUserId?: string | null;
      ownerNickname?: string | null;
      seedCategories?: boolean;
      categoryTemplateId?: string | null;
      categoryTemplateNames?: string[] | null;
    },
  ) => string | null;
  deleteLedger: (id: string) => void;
  /** 成功 null；VR 失敗回傳錯誤字串 */
  saveLedgerCategoryTemplate: (
    tpl: Omit<LedgerCategoryTemplate, "updated_at">,
  ) => string | null;
  deleteLedgerCategoryTemplate: (id: string) => void;
  saveLedgerCategory: (cat: Omit<LedgerCategory, "updated_at">) => void;
  /** 有進行中費用引用時回傳錯誤字串；成功回傳 null */
  deleteLedgerCategory: (id: string) => string | null;
  saveLedgerExpense: (
    exp: Omit<LedgerExpense, "updated_at">,
    ledgerSeed?: Ledger | null,
  ) => void;
  /**
   * Soft-delete expense. `seed`／`ledgerSeed`: cold cache when only in RQ merge.
   */
  deleteLedgerExpense: (
    id: string,
    seed?: LedgerExpense | null,
    ledgerSeed?: Ledger | null,
  ) => void;
  /**
   * 關閉帳本（僅 owner）。關閉後任何人不可編輯資料；不寫入總帳交易。
   * `seed`：冷快取時 store 尚無列，用 RQ merge 列補進 store 再關。
   * 成功回傳 null；失敗回傳錯誤訊息。
   */
  closeLedger: (
    id: string,
    actorUserId?: string | null,
    seed?: Ledger | null,
  ) => string | null;
  /**
   * 重新開啟已關閉帳本（僅 owner）。`seed` 同上。
   * 成功回傳 null；失敗回傳錯誤訊息。
   */
  reopenLedger: (
    id: string,
    actorUserId?: string | null,
    seed?: Ledger | null,
  ) => string | null;
  replaceLedgerMembers: (ledgerId: string, members: LedgerMember[]) => void;
  savePortfolioBook: (
    book: Omit<PortfolioBook, "updated_at">,
    opts?: { ownerUserId?: string | null; ownerNickname?: string | null },
  ) => void;
  deletePortfolioBook: (id: string) => void;
  /** `seed`：冷快取時 store 尚無列，用 RQ merge 列補進 store 再關／開。 */
  closePortfolioBook: (
    id: string,
    actorUserId?: string | null,
    seed?: PortfolioBook | null,
  ) => string | null;
  reopenPortfolioBook: (
    id: string,
    actorUserId?: string | null,
    seed?: PortfolioBook | null,
  ) => string | null;
  replacePortfolioMembers: (bookId: string, members: PortfolioMember[]) => void;
  replacePortfolioParticipants: (
    bookId: string,
    participants: PortfolioParticipant[],
  ) => void;
  portfolioCapitalContribute: (opts: {
    bookId: string;
    memberUserId?: string | null;
    participantId?: string | null;
    amount: number;
    currency?: string;
    date: string;
    note?: string | null;
    createdBy?: string | null;
  }) => string | null;
  portfolioCapitalWithdraw: (opts: {
    bookId: string;
    memberUserId?: string | null;
    participantId?: string | null;
    amount: number;
    currency?: string;
    date: string;
    note?: string | null;
    createdBy?: string | null;
  }) => string | null;
  portfolioCapitalPnl: (opts: {
    bookId: string;
    memberUserId?: string | null;
    participantId?: string | null;
    amount: number;
    currency?: string;
    date: string;
    note?: string | null;
    createdBy?: string | null;
  }) => string | null;
  /** 區段獲利：合計金額依當下權益權重分攤；全 0 則均分現有成員＋訪客。
   * UI 合計＝當前總成本＋可用金額−全體持有。
   * Slim store may lack roster／events — pass RQ-merged seeds from the panel. */
  portfolioCapitalPeriodPnl: (opts: {
    bookId: string;
    totalAmount: number;
    currency?: string;
    date: string;
    note?: string | null;
    createdBy?: string | null;
    members?: PortfolioMember[];
    participants?: PortfolioParticipant[];
    capitalEvents?: PortfolioCapitalEvent[];
  }) => string | null;
  upsertLedgerMembers: (members: LedgerMember[]) => void;
  replaceLedgerParticipants: (
    ledgerId: string,
    participants: LedgerParticipant[],
  ) => void;
  upsertLedgerParticipants: (participants: LedgerParticipant[]) => void;
  updateRates: (rates: ExchangeRates) => void;
  saveBank: (
    bank: Omit<Bank, "updated_at"> & {
      updated_at?: number;
      is_deleted?: number;
    },
  ) => string | null;
  deleteBank: (
    id: string,
    bankSeed?: Bank | null,
    /** Merged funding list for canDeleteBank guard (store may be empty). */
    fundingGuard?: FundingLocation[] | null,
  ) => string | null;
  saveFundingLocation: (
    loc: Omit<FundingLocation, "updated_at"> & {
      updated_at?: number;
      is_deleted?: number;
    },
  ) => string | null;
  deleteFundingLocation: (id: string, seed?: FundingLocation | null) => void;
  importState: (state: SystemState) => void;
  transferBetweenTanks: (
    sourceTankId: string,
    destTankId: string,
    amount: number,
    opts?: {
      categoryId?: string;
      description?: string | null;
      date?: string;
      currency?: CurrencyCode;
      /** 決定性 id（排程補登）；省略則用時間戳 */
      id?: string;
      /** 內部：允許信用卡為調撥端（結清／付帳單）；一般 UI 調撥勿開 */
      allowCreditCard?: boolean;
      /** Cold cache: RQ merge funding rows for src/dst. */
      fundingSeeds?: FundingLocation[] | null;
    },
  ) => void;
  payoffCreditCard: (
    sourceCheckingId: string,
    destCardId: string,
    amount: number,
  ) => void;
  /**
   * 信用卡對帳付帳單：沖銷已記卡債（轉帳，不進試算）＋差額一般支出。
   * 成功回傳 null；失敗回傳錯誤訊息。
   */
  payCreditCardBill: (opts: {
    sourceTankId: string;
    cardTankId: string;
    billAmount: number;
    /** 差額費用 > 0 時必填 */
    expenseCategoryId?: string | null;
    date?: string;
    note?: string | null;
    fundingSeeds?: FundingLocation[] | null;
  }) => string | null;
  renameTank: (id: string, newName: string) => void;
  updateTank: (
    id: string,
    patch: Partial<Pick<Tank, "name" | "type" | "currency" | "card_last4">>,
  ) => string | null;
  deleteTank: (id: string) => void;
  addTankType: (
    def: Omit<TankTypeDefinition, "updated_at" | "is_deleted"> & {
      updated_at?: number;
      is_deleted?: number;
    },
  ) => string | null;
  updateTankType: (
    id: string,
    patch: Partial<
      Pick<
        TankTypeDefinition,
        "name" | "classification" | "can_payoff" | "can_use_for_investment"
      >
    >,
  ) => string | null;
  /** 成功回傳 null；失敗回傳錯誤訊息 */
  deleteTankType: (id: string) => string | null;
  addCategoryGroup: (group: CategoryGroup) => void;
  renameCategoryGroup: (id: string, newName: string) => void;
  deleteCategoryGroup: (id: string) => void;
  addCategoryItem: (item: CategoryItem) => void;
  /** 更新科目名稱與／或類型；name 空白／僅空白則不改 name */
  updateCategoryItem: (
    id: string,
    patch: { name?: string; type?: "income" | "expense" },
  ) => void;
  /** 薄封裝：只 patch name（無效名稱不寫入） */
  renameCategoryItem: (id: string, newName: string) => void;
  deleteCategoryItem: (id: string) => void;
  /** 遷移科目所屬群組；成功含更新後 item，失敗帶 reason（不寫入） */
  moveCategoryItem: (
    categoryId: string,
    targetGroupId: string,
  ) => MoveCategoryResult;
  mergeServerData: (
    serverData: ServerSyncData,
    serverTimestamp: number,
    options?: { updateSyncTime?: boolean; updateCursor?: boolean },
  ) => void;
  upsertInstrument: (instrument: Instrument) => void;
  deleteInstrument: (
    instrumentId: string,
    instrumentSeed?: Instrument | null,
    positionsGuard?: Position[] | null,
  ) => string | null;
  /**
   * `syncedNavDate` 省略＝既有手動輸入市價行為（不動 `last_synced_nav_date`）；
   * 有值＝同步流程寫入（同時更新 `last_synced_nav_date`）。
   */
  setInstrumentPrice: (
    instrumentId: string,
    price: number,
    syncedNavDate?: string,
    /** Cold cache: RQ merge instrument when store empty. */
    instrumentSeed?: Instrument | null,
  ) => void;
  /**
   * 連結投資標的到官方價格資料來源（基金 → `"sitca_fund"` / `"tdcc_fund"`、TWD 台股／ETF → `"tw_stock"`、USD 美股／ETF → `"us_stock"`；
   * code 為投信公會基金統編／代碼、境外基金 ISIN／代碼、台股／ETF 代號或美股／ETF 代號）。
   * 成功回傳 null；失敗（不支援標的／不支援供應商／格式錯誤）回傳錯誤字串，不寫入。
   */
  linkInstrumentDataSource: (
    instrumentId: string,
    provider: string,
    code: string,
    instrumentSeed?: Instrument | null,
  ) => string | null;
  /**
   * 解除淨值資料來源連結（FR-002／VR-06）：只清空三個資料來源欄位，
   * `last_price`／`last_price_at` 維持原值不變。
   */
  unlinkInstrumentDataSource: (
    instrumentId: string,
    instrumentSeed?: Instrument | null,
  ) => void;
  buyPosition: (input: {
    instrumentId: string;
    cashTankId: string;
    quantity: number;
    amount: number;
    date?: string;
    description?: string;
    fee?: number;
    feeCategoryId?: string;
    /** 決定性交易 id（排程補登） */
    id?: string;
    feeId?: string;
    /** 決定性持倉 id；省略則用 pos_${instrumentId} */
    positionId?: string;
    /** Cold cache: existing RQ position for this instrument. */
    positionSeed?: Position | null;
    fundingSeeds?: FundingLocation[] | null;
  }) => void;
  sellPosition: (input: {
    positionId: string;
    cashTankId: string;
    quantity: number;
    proceeds: number;
    date?: string;
    description?: string;
    realizedCategoryId: string;
    positionSeed?: Position | null;
    fundingSeeds?: FundingLocation[] | null;
  }) => void;
  recordDividend: (input: {
    positionId: string;
    cashTankId: string;
    amount: number;
    categoryId: string;
    date?: string;
    description?: string;
    reinvest?: boolean;
    reinvestQuantity?: number;
    currency?: CurrencyCode;
    instrumentSeed?: Instrument | null;
    positionSeed?: Position | null;
    fundingSeeds?: FundingLocation[] | null;
  }) => void;
  ensureDefaultDividendCategory: (seeds?: {
    groups?: CategoryGroup[] | null;
    categories?: CategoryItem[] | null;
  }) => string;
  /**
   * 編輯既有買入／賣出明細：全程重放該持倉全部 buy/sell 驗證不賣超，
   * 成功回傳 null 並更新 Position＋該筆交易（sell 另同步配對的 realized 交易）；
   * 失敗（賣超／找不到／型別不可編輯）回傳錯誤字串，不寫入任何資料。
   * `positionTrades`／`positionSeed`／`fundingSeeds`：冷快取時 RQ merge 列。
   */
  editPositionTrade: (
    input: EditPositionTradeInput & {
      positionSeed?: Position | null;
      positionTrades?: Transaction[] | null;
      fundingSeeds?: FundingLocation[] | null;
    },
  ) => string | null;
  /**
   * 取消一筆已入帳買入：重放其餘買賣，賣超則不寫入。
   * 成功軟刪該筆、退回原水箱，並更新持倉與各賣出配對的已實現損益金額。
   */
  deletePositionBuy: (input: {
    txId: string;
    positionSeed?: Position | null;
    positionTrades?: Transaction[] | null;
    fundingSeeds?: FundingLocation[] | null;
  }) => string | null;
  /**
   * 刪除（作廢）一筆已入帳配息；若含配對之再投資買入（`drip-*`），
   * 先以重放驗證不會造成後續賣超後再一併軟刪，並沖銷水箱、持倉與後續已實現損益。
   */
  deletePositionDividend: (input: {
    txId: string;
    positionSeed?: Position | null;
    positionTrades?: Transaction[] | null;
    fundingSeeds?: FundingLocation[] | null;
  }) => string | null;
  saveLoan: (loan: Omit<Loan, "updated_at">) => void;
  deleteLoan: (id: string, seed?: Loan | null) => void;
  saveLoanRatePeriod: (period: Omit<LoanRatePeriod, "updated_at">) => void;
  /** 調整利率：新增一段生效日；成功 null */
  adjustLoanRate: (
    loanId: string,
    effectiveFrom: string,
    annualRatePct: number,
    loanSeed?: Loan | null,
  ) => string | null;
  /** 提前清償；成功 null */
  prepayLoan: (
    input: {
      loanId: string;
      prepayId: string;
      date: string;
      principalAmount: number;
      feeAmount?: number;
    },
    loanSeed?: Loan | null,
    fundingSeed?: FundingLocation | null,
  ) => string | null;
  saveRetirementPlan: (plan: Omit<RetirementPlan, "updated_at">) => void;
  saveRetirementExternalAsset: (
    asset: Omit<RetirementExternalAsset, "updated_at">,
  ) => void;
  deleteRetirementExternalAsset: (
    id: string,
    seed?: RetirementExternalAsset | null,
  ) => void;
  saveRetirementCashflowEvent: (
    event: Omit<RetirementCashflowEvent, "updated_at">,
  ) => void;
  deleteRetirementCashflowEvent: (
    id: string,
    seed?: RetirementCashflowEvent | null,
  ) => void;
  /** 174: Shared portfolio book-scoped holdings actions (strictly isolated). */
  addPortfolioInstrument: (input: {
    id?: string;
    bookId: string;
    symbol: string;
    name: string;
    currency: "TWD" | "USD";
    asset_class: PortfolioAssetClass;
    last_price?: number;
    instrumentsSeed?: readonly PortfolioBookInstrument[];
  }) => string | null;
  updatePortfolioInstrument: (input: {
    id: string;
    symbol?: string;
    name?: string;
    currency?: "TWD" | "USD";
    asset_class?: PortfolioAssetClass;
    instrumentsSeed?: readonly PortfolioBookInstrument[];
    tradesSeed?: readonly PortfolioBookTrade[];
  }) => string | null;
  deletePortfolioInstrument: (input: {
    id: string;
    instrumentsSeed?: readonly PortfolioBookInstrument[];
    tradesSeed?: readonly PortfolioBookTrade[];
  }) => string | null;
  updatePortfolioInstrumentPrice: (input: {
    instrumentId: string;
    price: number;
    syncedNavDate?: string | null;
    instrumentSeed?: PortfolioBookInstrument | null;
  }) => void;
  updatePortfolioInstrumentDataSource: (input: {
    instrumentId: string;
    provider: string | null;
    code: string | null;
    instrumentSeed?: PortfolioBookInstrument | null;
  }) => string | null;
  recordPortfolioTrade: (input: {
    id?: string;
    bookId: string;
    instrumentId: string;
    kind: PortfolioBookTradeKind;
    date: string;
    quantity?: number;
    unit_price?: number;
    amount?: number;
    fee?: number;
    note?: string | null;
    created_by?: string | null;
    instrumentsSeed?: readonly PortfolioBookInstrument[];
    tradesSeed?: readonly PortfolioBookTrade[];
  }) => string | null;
  updatePortfolioTrade: (input: {
    id: string;
    kind?: PortfolioBookTradeKind;
    date?: string;
    quantity?: number;
    unit_price?: number;
    amount?: number;
    fee?: number;
    note?: string | null;
    tradesSeed?: readonly PortfolioBookTrade[];
  }) => string | null;
  deletePortfolioTrade: (input: {
    id: string;
    tradesSeed?: readonly PortfolioBookTrade[];
  }) => string | null;
}

export type FinanceStore = SystemState & FinanceActions;

export type StoreSet = (
  partial:
    | Partial<FinanceStore>
    | ((state: FinanceStore) => Partial<FinanceStore>),
) => void;
export type StoreGet = () => FinanceStore;
