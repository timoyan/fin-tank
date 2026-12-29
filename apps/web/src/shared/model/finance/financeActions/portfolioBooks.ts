import { recordPortfolioCapital } from "@/shared/model/finance/financeActions/helpers";
import type {
  FinanceActions,
  StoreGet,
  StoreSet,
} from "@/shared/model/finance/financeActions/types";
import type {
  PortfolioBook,
  PortfolioCapitalEvent,
  PortfolioMember,
  PortfolioParticipant,
} from "@/shared/model/finance/types";
import { normalizeLedgerStatus } from "@/shared/model/finance/types";
import { requestSyncOnWrite } from "@/shared/sync/syncOnWrite";

export function createPortfolioBookActions(
  set: StoreSet,
  get: StoreGet,
): Partial<FinanceActions> {
  return {
    savePortfolioBook: (book, opts) => {
      const now = Date.now();
      const ownerUserId = opts?.ownerUserId || book.owner_user_id || null;
      const prev = (get().portfolioBooks || []).find((b) => b.id === book.id);
      const currency =
        book.currency === "USD" || book.currency === "TWD"
          ? book.currency
          : prev?.currency === "USD"
            ? "USD"
            : "TWD";
      const newBook: PortfolioBook = {
        ...book,
        currency,
        status: normalizeLedgerStatus(book.status),
        owner_user_id: ownerUserId,
        sharing_paused: book.sharing_paused === 1 ? 1 : 0,
        sharing_paused_at: book.sharing_paused_at ?? null,
        updated_at: now,
      };
      const portfolioBooks = (get().portfolioBooks || []).filter(
        (b) => b.id !== book.id,
      );
      portfolioBooks.push(newBook);
      let portfolioMembers = get().portfolioMembers || [];
      if (ownerUserId) {
        const without = portfolioMembers.filter(
          (m) => !(m.book_id === book.id && m.user_id === ownerUserId),
        );
        without.push({
          book_id: book.id,
          user_id: ownerUserId,
          role: "owner" as const,
          nickname: opts?.ownerNickname ?? null,
          updated_at: now,
        });
        portfolioMembers = without;
      }
      set({ portfolioBooks, portfolioMembers });
      requestSyncOnWrite();
    },
    deletePortfolioBook: (id) => {
      const now = Date.now();
      set({
        portfolioBooks: (get().portfolioBooks || []).map((b) =>
          b.id === id ? { ...b, is_deleted: 1 as const, updated_at: now } : b,
        ),
      });
      requestSyncOnWrite();
    },
    closePortfolioBook: (id, actorUserId, seed) => {
      const existing = (get().portfolioBooks || []).find((b) => b.id === id);
      const book =
        existing && existing.is_deleted !== 1
          ? existing
          : seed?.id === id && seed.is_deleted !== 1
            ? seed
            : null;
      if (!book) return "投資簿不存在";
      if (
        actorUserId &&
        book.owner_user_id &&
        actorUserId !== book.owner_user_id
      ) {
        return "僅擁有者可關閉投資簿";
      }
      const now = Date.now();
      const closed: PortfolioBook = {
        ...book,
        status: "closed",
        updated_at: now,
      };
      set({
        portfolioBooks: [
          ...(get().portfolioBooks || []).filter((b) => b.id !== id),
          closed,
        ],
      });
      requestSyncOnWrite();
      return null;
    },
    reopenPortfolioBook: (id, actorUserId, seed) => {
      const existing = (get().portfolioBooks || []).find((b) => b.id === id);
      const book =
        existing && existing.is_deleted !== 1
          ? existing
          : seed?.id === id && seed.is_deleted !== 1
            ? seed
            : null;
      if (!book) return "投資簿不存在";
      if (
        actorUserId &&
        book.owner_user_id &&
        actorUserId !== book.owner_user_id
      ) {
        return "僅擁有者可重新開啟投資簿";
      }
      const now = Date.now();
      const opened: PortfolioBook = {
        ...book,
        status: "open",
        updated_at: now,
      };
      set({
        portfolioBooks: [
          ...(get().portfolioBooks || []).filter((b) => b.id !== id),
          opened,
        ],
      });
      requestSyncOnWrite();
      return null;
    },
    replacePortfolioMembers: (bookId, members) => {
      const others = (get().portfolioMembers || []).filter(
        (m) => m.book_id !== bookId,
      );
      set({ portfolioMembers: [...others, ...members] });
    },
    replacePortfolioParticipants: (bookId, participants) => {
      const others = (get().portfolioParticipants || []).filter(
        (p) => p.book_id !== bookId,
      );
      set({ portfolioParticipants: [...others, ...participants] });
    },

    portfolioCapitalContribute: (opts) =>
      recordPortfolioCapital(get, set, {
        ...opts,
        kind: "contribute",
      }),
    portfolioCapitalWithdraw: (opts) =>
      recordPortfolioCapital(get, set, {
        ...opts,
        kind: "withdraw",
      }),
    portfolioCapitalPnl: (opts) =>
      recordPortfolioCapital(get, set, {
        ...opts,
        kind: "pnl",
        allowNegative: true,
      }),
    portfolioCapitalPeriodPnl: (opts) => {
      const bookId = opts.bookId;
      // Slim write-buffer may be empty; UI passes RQ-merged roster／events.
      const members = (
        opts.members ??
        get().portfolioMembers ??
        ([] as PortfolioMember[])
      ).filter((m) => m.book_id === bookId);
      const guests = (
        opts.participants ??
        get().portfolioParticipants ??
        ([] as PortfolioParticipant[])
      ).filter((p) => p.book_id === bookId && p.is_deleted !== 1);
      const events = (
        opts.capitalEvents ??
        get().portfolioCapitalEvents ??
        ([] as PortfolioCapitalEvent[])
      ).filter((e) => e.book_id === bookId && e.is_deleted !== 1);
      const equityMap = new Map<string, number>();
      const partyMeta = new Map<
        string,
        { memberUserId: string | null; participantId: string | null }
      >();
      for (const m of members) {
        const k = `m:${m.user_id}`;
        partyMeta.set(k, { memberUserId: m.user_id, participantId: null });
        equityMap.set(k, 0);
      }
      for (const g of guests) {
        const k = `p:${g.id}`;
        partyMeta.set(k, { memberUserId: null, participantId: g.id });
        equityMap.set(k, 0);
      }
      for (const e of events) {
        const k = e.member_user_id
          ? `m:${e.member_user_id}`
          : e.participant_id
            ? `p:${e.participant_id}`
            : null;
        if (!k || !partyMeta.has(k)) continue;
        const cur = equityMap.get(k) || 0;
        if (e.kind === "contribute") equityMap.set(k, cur + e.amount);
        else if (e.kind === "withdraw") equityMap.set(k, cur - e.amount);
        else if (e.kind === "pnl") equityMap.set(k, cur + e.amount);
      }
      const allKeys = Array.from(partyMeta.keys());
      if (allKeys.length === 0) return "沒有可分攤的成員或訪客";
      const totalAmt = Number(opts.totalAmount);
      if (!Number.isFinite(totalAmt) || totalAmt === 0) return "金額無效";
      let weightSum = 0;
      const weights = new Map<string, number>();
      for (const k of allKeys) {
        const eq = Math.max(0, equityMap.get(k) || 0);
        weights.set(k, eq);
        weightSum += eq;
      }
      const keys =
        weightSum > 0
          ? allKeys.filter((k) => (weights.get(k) || 0) > 0)
          : allKeys;
      const now = Date.now();
      const ccy = opts.currency === "USD" ? "USD" : "TWD";
      const newEvents: PortfolioCapitalEvent[] = [];
      let allocated = 0;
      for (let idx = 0; idx < keys.length; idx++) {
        const k = keys[idx];
        const meta = partyMeta.get(k);
        if (!meta) continue;
        let share: number;
        if (weightSum > 0) {
          if (idx === keys.length - 1) share = totalAmt - allocated;
          else {
            share =
              Math.round(
                ((totalAmt * (weights.get(k) || 0)) / weightSum) * 100,
              ) / 100;
            allocated += share;
          }
        } else if (idx === keys.length - 1) {
          share = totalAmt - allocated;
        } else {
          share = Math.round((totalAmt / keys.length) * 100) / 100;
          allocated += share;
        }
        newEvents.push({
          id: `pcap_${now.toString(36)}_${Math.random().toString(36).slice(2, 8)}_${idx}`,
          book_id: bookId,
          kind: "pnl",
          member_user_id: meta.memberUserId,
          participant_id: meta.participantId,
          amount: share,
          currency: ccy,
          note: opts.note ?? "區段獲利",
          created_by: opts.createdBy ?? null,
          date: opts.date,
          updated_at: now,
          is_deleted: 0,
        });
      }
      if (newEvents.length === 0) return "無法分攤";
      set({
        portfolioCapitalEvents: [
          ...(get().portfolioCapitalEvents || []),
          ...newEvents,
        ],
      });
      requestSyncOnWrite();
      return null;
    },
  };
}
