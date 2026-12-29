import type {
  StoreGet,
  StoreSet,
} from "@/shared/model/finance/financeActions/types";
import type {
  PortfolioCapitalEvent,
  PortfolioCapitalEventKind,
} from "@/shared/model/finance/types";
import { requestSyncOnWrite } from "@/shared/sync/syncOnWrite";

export function recordPortfolioCapital(
  get: StoreGet,
  set: StoreSet,
  opts: {
    bookId: string;
    kind: PortfolioCapitalEventKind;
    memberUserId?: string | null;
    participantId?: string | null;
    amount: number;
    currency?: string;
    date: string;
    note?: string | null;
    createdBy?: string | null;
    allowNegative?: boolean;
  },
): string | null {
  const memberUserId = opts.memberUserId || null;
  const participantId = opts.participantId || null;
  if (!!memberUserId === !!participantId) {
    return "請指定成員或訪客其一";
  }
  const amt = Number(opts.amount);
  if (!Number.isFinite(amt)) return "金額無效";
  if (!opts.allowNegative && amt <= 0) return "金額須大於 0";
  if (opts.allowNegative && amt === 0) return "金額無效";
  const now = Date.now();
  const ev: PortfolioCapitalEvent = {
    id: `pcap_${now.toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
    book_id: opts.bookId,
    kind: opts.kind,
    member_user_id: memberUserId,
    participant_id: participantId,
    amount: opts.kind === "pnl" ? amt : Math.abs(amt),
    currency: String(opts.currency || "TWD").toUpperCase(),
    date: opts.date,
    note: opts.note ?? null,
    created_by: opts.createdBy ?? null,
    updated_at: now,
    is_deleted: 0,
  };
  set({
    portfolioCapitalEvents: [...(get().portfolioCapitalEvents || []), ev],
  });
  requestSyncOnWrite();
  return null;
}
