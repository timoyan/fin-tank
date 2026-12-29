import currency from "currency.js";
import type {
  CurrencyCode,
  PortfolioAssetClass,
  PortfolioBook,
  PortfolioCapitalEvent,
  PortfolioMember,
  PortfolioParticipant,
  PortfolioPartyCapitalView,
  PortfolioPartyCapitalYearRow,
  PortfolioPartyCapitalYearView,
} from "@/shared/model/finance/types";
import { isLedgerStatusClosed } from "@/shared/model/finance/types";

const ASSET_CLASSES: readonly PortfolioAssetClass[] = ["stock", "etf", "fund"];

export function normalizePortfolioAssetClass(
  raw: unknown,
): PortfolioAssetClass {
  return ASSET_CLASSES.includes(raw as PortfolioAssetClass)
    ? (raw as PortfolioAssetClass)
    : "stock";
}

export function portfolioAssetClassLabel(c: PortfolioAssetClass): string {
  if (c === "etf") return "ETF";
  if (c === "fund") return "基金";
  return "股票";
}

/** 報酬％顯示／比較用：四捨五入到小數點後兩位 */
export function roundPct2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function capitalPartyKey(ev: {
  member_user_id?: string | null;
  participant_id?: string | null;
}): string | null {
  if (ev.member_user_id) return `m:${ev.member_user_id}`;
  if (ev.participant_id) return `p:${ev.participant_id}`;
  return null;
}

export function getBookPartyCapitalViews(
  members: PortfolioMember[] | undefined,
  participants: PortfolioParticipant[] | undefined,
  events: PortfolioCapitalEvent[] | undefined,
  bookId: string,
): PortfolioPartyCapitalView[] {
  const labelByKey = new Map<string, string>();
  const meta = new Map<
    string,
    { member_user_id: string | null; participant_id: string | null }
  >();
  for (const m of members || []) {
    if (m.book_id !== bookId) continue;
    const k = `m:${m.user_id}`;
    meta.set(k, { member_user_id: m.user_id, participant_id: null });
    labelByKey.set(k, m.nickname?.trim() || m.user_id);
  }
  for (const g of participants || []) {
    if (g.book_id !== bookId || g.is_deleted === 1) continue;
    const k = `p:${g.id}`;
    meta.set(k, { member_user_id: null, participant_id: g.id });
    labelByKey.set(k, g.display_name || g.id);
  }
  const capital = new Map<string, number>();
  const pnl = new Map<string, number>();
  for (const k of meta.keys()) {
    capital.set(k, 0);
    pnl.set(k, 0);
  }
  for (const e of events || []) {
    if (e.book_id !== bookId || e.is_deleted === 1) continue;
    const k = capitalPartyKey(e);
    if (!k) continue;
    if (!meta.has(k)) {
      meta.set(k, {
        member_user_id: e.member_user_id,
        participant_id: e.participant_id,
      });
      labelByKey.set(
        k,
        e.member_user_id ? e.member_user_id : e.participant_id || k,
      );
      capital.set(k, 0);
      pnl.set(k, 0);
    }
    if (e.kind === "contribute") {
      capital.set(k, (capital.get(k) || 0) + e.amount);
    } else if (e.kind === "withdraw") {
      capital.set(k, (capital.get(k) || 0) - e.amount);
    } else if (e.kind === "pnl") {
      pnl.set(k, (pnl.get(k) || 0) + e.amount);
    }
  }
  const out: PortfolioPartyCapitalView[] = [];
  for (const partyKey of meta.keys()) {
    const m = meta.get(partyKey);
    if (!m) continue;
    const cap = capital.get(partyKey) || 0;
    const p = pnl.get(partyKey) || 0;
    const equity = currency(cap).add(p).value;
    out.push({
      partyKey,
      label: labelByKey.get(partyKey) || partyKey,
      member_user_id: m.member_user_id,
      participant_id: m.participant_id,
      capital: cap,
      pnl: p,
      equity,
      // 勿用 currency.js 算比率：其預設 2 位小數會把 0.086→0.09 再×100 成 9%
      returnPct: cap === 0 ? null : roundPct2((p / cap) * 100),
    });
  }
  return out;
}

function capitalEventYear(date: string): number | null {
  const y = Number(String(date || "").slice(0, 4));
  return Number.isFinite(y) && y >= 1900 && y <= 9999 ? y : null;
}

/**
 * 依西曆年切片的資本帳戶（滾本金）。
 * 年初本金＝前年持有；持有本金＝年初＋增資−減資；
 * 報酬＝年獲利÷（年初本金＋年增資）（減資不進分母）。
 */
export function getBookPartyCapitalYearViews(
  members: PortfolioMember[] | undefined,
  participants: PortfolioParticipant[] | undefined,
  events: PortfolioCapitalEvent[] | undefined,
  bookId: string,
  opts?: { throughYear?: number },
): PortfolioPartyCapitalYearView[] {
  const throughYear = opts?.throughYear ?? new Date().getFullYear();
  const labelByKey = new Map<string, string>();
  const meta = new Map<
    string,
    { member_user_id: string | null; participant_id: string | null }
  >();
  for (const m of members || []) {
    if (m.book_id !== bookId) continue;
    const k = `m:${m.user_id}`;
    meta.set(k, { member_user_id: m.user_id, participant_id: null });
    labelByKey.set(k, m.nickname?.trim() || m.user_id);
  }
  for (const g of participants || []) {
    if (g.book_id !== bookId || g.is_deleted === 1) continue;
    const k = `p:${g.id}`;
    meta.set(k, { member_user_id: null, participant_id: g.id });
    labelByKey.set(k, g.display_name || g.id);
  }

  type YearAgg = { contribute: number; withdraw: number; pnl: number };
  const byParty = new Map<string, Map<number, YearAgg>>();
  const ensureParty = (k: string, e: PortfolioCapitalEvent) => {
    if (!meta.has(k)) {
      meta.set(k, {
        member_user_id: e.member_user_id,
        participant_id: e.participant_id,
      });
      labelByKey.set(
        k,
        e.member_user_id ? e.member_user_id : e.participant_id || k,
      );
    }
    if (!byParty.has(k)) byParty.set(k, new Map());
  };
  const bump = (k: string, year: number, kind: string, amount: number) => {
    const years = byParty.get(k);
    if (!years) return;
    let agg = years.get(year);
    if (!agg) {
      agg = { contribute: 0, withdraw: 0, pnl: 0 };
      years.set(year, agg);
    }
    if (kind === "contribute")
      agg.contribute = currency(agg.contribute).add(amount).value;
    else if (kind === "withdraw")
      agg.withdraw = currency(agg.withdraw).add(amount).value;
    else if (kind === "pnl") agg.pnl = currency(agg.pnl).add(amount).value;
  };

  for (const e of events || []) {
    if (e.book_id !== bookId || e.is_deleted === 1) continue;
    const k = capitalPartyKey(e);
    if (!k) continue;
    const year = capitalEventYear(e.date);
    if (year == null) continue;
    ensureParty(k, e);
    bump(k, year, e.kind, e.amount);
  }

  const out: PortfolioPartyCapitalYearView[] = [];
  for (const partyKey of meta.keys()) {
    const m = meta.get(partyKey);
    if (!m) continue;
    const yearMap = byParty.get(partyKey) || new Map<number, YearAgg>();
    const eventYears = [...yearMap.keys()];
    const years: PortfolioPartyCapitalYearRow[] = [];
    if (eventYears.length > 0) {
      const minYear = Math.min(...eventYears);
      const maxYear = Math.max(Math.max(...eventYears), throughYear);
      let opening = 0;
      for (let y = minYear; y <= maxYear; y++) {
        const agg = yearMap.get(y) || {
          contribute: 0,
          withdraw: 0,
          pnl: 0,
        };
        const contribute = agg.contribute;
        const withdraw = agg.withdraw;
        const pnl = agg.pnl;
        const netCw = currency(contribute).subtract(withdraw).value;
        const capital = currency(opening).add(netCw).value;
        const invested = currency(opening).add(contribute).value;
        const equity = currency(capital).add(pnl).value;
        years.push({
          year: y,
          opening,
          contribute,
          withdraw,
          netCw,
          capital,
          invested,
          pnl,
          equity,
          returnPct: invested === 0 ? null : roundPct2((pnl / invested) * 100),
        });
        opening = equity;
      }
    }
    out.push({
      partyKey,
      label: labelByKey.get(partyKey) || partyKey,
      member_user_id: m.member_user_id,
      participant_id: m.participant_id,
      years,
    });
  }
  return out;
}

/** 區段獲利＝當前總成本＋可用金額−全體成員／訪客持有合計 */
export function computePeriodPnlFromMark(opts: {
  totalCost: number;
  availableCash: number;
  partyEquitySum: number;
}): number | null {
  const { totalCost, availableCash, partyEquitySum } = opts;
  if (
    !Number.isFinite(totalCost) ||
    !Number.isFinite(availableCash) ||
    !Number.isFinite(partyEquitySum)
  ) {
    return null;
  }
  return currency(totalCost).add(availableCash).subtract(partyEquitySum).value;
}

export function sumPartyEquity(
  views: Pick<PortfolioPartyCapitalView, "equity">[],
): number {
  return views.reduce((acc, v) => currency(acc).add(v.equity).value, 0);
}

export function getBookCapitalEventRows(
  events: PortfolioCapitalEvent[] | undefined,
  bookId: string,
): PortfolioCapitalEvent[] {
  return (events || [])
    .filter((e) => e.book_id === bookId && e.is_deleted !== 1)
    .slice()
    .sort((a, b) => {
      if (a.date !== b.date) return a.date < b.date ? 1 : -1;
      return b.updated_at - a.updated_at;
    });
}

function amountToTwd(
  amount: number,
  ccy: string,
  rates: Record<string, number>,
): number {
  if (ccy === "TWD") return amount;
  const rate = rates[ccy];
  if (!rate || rate === 0) return amount;
  return currency(amount).divide(rate).value;
}

/**
 * 登入帳號在各共享投資簿資本帳戶的「持有」（本金＋獲利）合計（TWD）。
 * 僅計 `member_user_id`＝本人；不含訪客列、不含已刪除／已關閉簿。
 */
export function getMySharedBooksEquityTwd(
  books: PortfolioBook[] | undefined,
  members: PortfolioMember[] | undefined,
  participants: PortfolioParticipant[] | undefined,
  events: PortfolioCapitalEvent[] | undefined,
  userId: string | null | undefined,
  rates: Record<string, number>,
): number {
  if (!userId) return 0;
  let total = currency(0);
  for (const book of books || []) {
    if (book.is_deleted === 1) continue;
    if (isLedgerStatusClosed(book.status)) continue;
    const views = getBookPartyCapitalViews(
      members,
      participants,
      events,
      book.id,
    );
    const mine = views.find((v) => v.member_user_id === userId);
    if (!mine) continue;
    const ccy = book.currency === "USD" ? "USD" : "TWD";
    total = total.add(amountToTwd(mine.equity, ccy, rates));
  }
  return total.value;
}

/** 總覽「進行中共享投資」單方持有投影 */
export type DashboardSharedBookPartyHolding = {
  key: string;
  label: string;
  equity: number;
  /** 台幣等值；非台幣且匯率不可用時為 null */
  equityTwd: number | null;
};

/** 總覽「進行中共享投資」列投影 */
export type DashboardSharedBookRow = {
  id: string;
  name: string;
  /** 簿本位幣（與 PortfolioBook.currency 相同；勿寫死 USD/TWD） */
  currency: CurrencyCode;
  parties: DashboardSharedBookPartyHolding[];
  totalEquity: number;
  totalEquityTwd: number | null;
};

function bookCurrency(book: PortfolioBook): CurrencyCode {
  const c = String(book.currency || "TWD").toUpperCase();
  return c || "TWD";
}

/** 非台幣且缺匯率時回傳 null（勿把原幣金額當成 TWD） */
function amountToTwdOrNull(
  amount: number,
  ccy: string,
  rates: Record<string, number>,
): number | null {
  if (ccy === "TWD") return amount;
  const rate = rates[ccy];
  if (!rate || rate === 0) return null;
  return currency(amount).divide(rate).value;
}

/**
 * 進行中共享投資簿列表（本人為成員）：各方持有＋總額；equity＝0 仍列。
 * 排除 deleted／closed；`sharing_paused` 不排除。updated_at desc；預設最多 5 本。
 */
export function listActiveSharedBooksForDashboard(opts: {
  books: PortfolioBook[] | undefined;
  members: PortfolioMember[] | undefined;
  participants: PortfolioParticipant[] | undefined;
  capitalEvents: PortfolioCapitalEvent[] | undefined;
  userId: string | null | undefined;
  rates: Record<string, number>;
  limit?: number;
  /**
   * When true, member queries for the strip have settled — do not treat an
   * empty members array as "cold cache" (105: avoid keeping evicted books).
   */
  membersReady?: boolean;
}): DashboardSharedBookRow[] {
  const {
    books,
    members,
    participants,
    capitalEvents,
    userId,
    rates,
    limit = 5,
    membersReady = false,
  } = opts;
  if (!userId) return [];
  const cap = Number.isFinite(limit) && limit > 0 ? Math.floor(limit) : 5;
  const memberBookIds = new Set(
    (members || []).filter((m) => m.user_id === userId).map((m) => m.book_id),
  );
  // Cold cache: empty members → trust books GET scope. After members settle,
  // require an explicit membership row (eviction / 403 path).
  const trustBooksScope = !membersReady && (members?.length ?? 0) === 0;
  const rows: Array<DashboardSharedBookRow & { updated_at: number }> = [];
  for (const book of books || []) {
    if (book.is_deleted === 1) continue;
    if (isLedgerStatusClosed(book.status)) continue;
    if (!trustBooksScope && !memberBookIds.has(book.id)) continue;
    const ccy = bookCurrency(book);
    const views = getBookPartyCapitalViews(
      members,
      participants,
      capitalEvents,
      book.id,
    );
    let totalEquity = currency(0);
    let twdOk = true;
    let totalEquityTwdAcc = currency(0);
    const parties: DashboardSharedBookPartyHolding[] = views.map((v) => {
      totalEquity = totalEquity.add(v.equity);
      const equityTwd = amountToTwdOrNull(v.equity, ccy, rates);
      if (equityTwd === null) twdOk = false;
      else totalEquityTwdAcc = totalEquityTwdAcc.add(equityTwd);
      return {
        key: v.partyKey,
        label: v.label,
        equity: v.equity,
        equityTwd,
      };
    });
    rows.push({
      id: book.id,
      name: book.name,
      currency: ccy,
      parties,
      totalEquity: totalEquity.value,
      totalEquityTwd: twdOk ? totalEquityTwdAcc.value : null,
      updated_at: book.updated_at || 0,
    });
  }
  return rows
    .sort((a, b) => b.updated_at - a.updated_at)
    .slice(0, cap)
    .map(({ updated_at: _u, ...row }) => row);
}

export type PortfolioCapitalMonthRow = {
  month: string;
  opening: number;
  contribute: number;
  withdraw: number;
  pnl: number;
  netChange: number;
  equity: number;
};

export function getBookCapitalMonthViews(
  events: PortfolioCapitalEvent[] | undefined,
  bookId: string,
): PortfolioCapitalMonthRow[] {
  const byMonth = new Map<
    string,
    { contribute: number; withdraw: number; pnl: number }
  >();

  let minMonth = "";
  let maxMonth = "";

  for (const e of events || []) {
    if (e.book_id !== bookId || e.is_deleted === 1) continue;
    const yyyymm = String(e.date || "").slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(yyyymm)) continue;

    if (!minMonth || yyyymm < minMonth) minMonth = yyyymm;
    if (!maxMonth || yyyymm > maxMonth) maxMonth = yyyymm;

    let agg = byMonth.get(yyyymm);
    if (!agg) {
      agg = { contribute: 0, withdraw: 0, pnl: 0 };
      byMonth.set(yyyymm, agg);
    }
    if (e.kind === "contribute") {
      agg.contribute = currency(agg.contribute).add(e.amount).value;
    } else if (e.kind === "withdraw") {
      agg.withdraw = currency(agg.withdraw).add(e.amount).value;
    } else if (e.kind === "pnl") {
      agg.pnl = currency(agg.pnl).add(e.amount).value;
    }
  }

  if (!minMonth) return [];

  // Generate continuous month keys
  const months: string[] = [];
  const [minY, minM] = minMonth.split("-").map(Number);
  const [maxY, maxM] = maxMonth.split("-").map(Number);

  let cy = minY;
  let cm = minM;
  while (cy < maxY || (cy === maxY && cm <= maxM)) {
    const mm = cm.toString().padStart(2, "0");
    months.push(`${cy}-${mm}`);
    cm++;
    if (cm > 12) {
      cm = 1;
      cy++;
    }
  }

  const out: PortfolioCapitalMonthRow[] = [];
  let opening = 0;

  for (const m of months) {
    const agg = byMonth.get(m) || { contribute: 0, withdraw: 0, pnl: 0 };
    const contribute = agg.contribute;
    const withdraw = agg.withdraw;
    const pnl = agg.pnl;
    const netChange = currency(contribute).subtract(withdraw).add(pnl).value;
    const equity = currency(opening).add(netChange).value;

    out.push({
      month: m,
      opening,
      contribute,
      withdraw,
      pnl,
      netChange,
      equity,
    });

    opening = equity;
  }

  // Return descending (newest first)
  return out.reverse();
}

export type PortfolioCapitalMonthByPartyRow = {
  month: string;
  parties: Map<
    string,
    {
      pnl: number;
      netCw: number;
      equity: number | undefined;
    }
  >;
};

export type PortfolioCapitalMonthByPartyResult = {
  partyKeys: string[];
  rows: PortfolioCapitalMonthByPartyRow[];
};

export function getBookCapitalMonthViewsByParty(
  _members: PortfolioMember[] | undefined,
  _participants: PortfolioParticipant[] | undefined,
  events: PortfolioCapitalEvent[] | undefined,
  bookId: string,
): PortfolioCapitalMonthByPartyResult {
  type PartyMonthAgg = { contribute: number; withdraw: number; pnl: number };
  const byMonth = new Map<string, Map<string, PartyMonthAgg>>();
  const earliestMonthByParty = new Map<string, string>();
  const earliestDateByParty = new Map<string, string>();

  let minMonth = "";
  let maxMonth = "";

  for (const e of events || []) {
    if (e.book_id !== bookId || e.is_deleted === 1) continue;
    const yyyymm = String(e.date || "").slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(yyyymm)) continue;

    const k = capitalPartyKey(e);
    if (!k) continue;

    if (!minMonth || yyyymm < minMonth) minMonth = yyyymm;
    if (!maxMonth || yyyymm > maxMonth) maxMonth = yyyymm;

    const currentEarliestDate = earliestDateByParty.get(k);
    if (!currentEarliestDate || e.date < currentEarliestDate) {
      earliestDateByParty.set(k, e.date);
      earliestMonthByParty.set(k, yyyymm);
    }

    let monthMap = byMonth.get(yyyymm);
    if (!monthMap) {
      monthMap = new Map();
      byMonth.set(yyyymm, monthMap);
    }

    let agg = monthMap.get(k);
    if (!agg) {
      agg = { contribute: 0, withdraw: 0, pnl: 0 };
      monthMap.set(k, agg);
    }

    if (e.kind === "contribute") {
      agg.contribute = currency(agg.contribute).add(e.amount).value;
    } else if (e.kind === "withdraw") {
      agg.withdraw = currency(agg.withdraw).add(e.amount).value;
    } else if (e.kind === "pnl") {
      agg.pnl = currency(agg.pnl).add(e.amount).value;
    }
  }

  const partyKeys = [...earliestDateByParty.keys()].sort((a, b) => {
    const dateA = earliestDateByParty.get(a) || "";
    const dateB = earliestDateByParty.get(b) || "";
    return dateA.localeCompare(dateB);
  });

  if (!minMonth) {
    return { partyKeys, rows: [] };
  }

  const months: string[] = [];
  const [minY, minM] = minMonth.split("-").map(Number);
  const [maxY, maxM] = maxMonth.split("-").map(Number);

  let cy = minY;
  let cm = minM;
  while (cy < maxY || (cy === maxY && cm <= maxM)) {
    const mm = cm.toString().padStart(2, "0");
    months.push(`${cy}-${mm}`);
    cm++;
    if (cm > 12) {
      cm = 1;
      cy++;
    }
  }

  const out: PortfolioCapitalMonthByPartyRow[] = [];
  const openingByParty = new Map<string, number>();

  for (const k of partyKeys) {
    openingByParty.set(k, 0);
  }

  for (const m of months) {
    const monthMap = byMonth.get(m) || new Map<string, PartyMonthAgg>();
    const parties = new Map<
      string,
      { pnl: number; netCw: number; equity: number | undefined }
    >();

    for (const k of partyKeys) {
      const agg = monthMap.get(k) || { contribute: 0, withdraw: 0, pnl: 0 };
      const netCw = currency(agg.contribute).subtract(agg.withdraw).value;
      const pnl = agg.pnl;

      const earliestMonth = earliestMonthByParty.get(k);
      if (earliestMonth && m < earliestMonth) {
        parties.set(k, { pnl, netCw, equity: undefined });
      } else {
        const opening = openingByParty.get(k) || 0;
        const netChange = currency(netCw).add(pnl).value;
        const equity = currency(opening).add(netChange).value;
        parties.set(k, { pnl, netCw, equity });
        openingByParty.set(k, equity);
      }
    }

    out.push({ month: m, parties });
  }

  return {
    partyKeys,
    rows: out.reverse(),
  };
}
