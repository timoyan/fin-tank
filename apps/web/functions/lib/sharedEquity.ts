/**
 * Shared-book equity calculations for the signed-in member.
 * Used by Web /api/stats/net-worth via mcp/netWorth.ts.
 */
import currency from "currency.js";
import { toTwd } from "#fn/mcp/projections";

export type SharedBookRow = {
  id: string;
  currency: string;
  is_deleted: number;
  status: string;
};

export type SharedCapitalEvent = {
  book_id: string;
  member_user_id: string | null;
  kind: string;
  amount: number;
  is_deleted: number;
};

export function isClosedBookStatus(status: string): boolean {
  return status === "closed" || status === "settled";
}

/**
 * Shared-book equity for the signed-in member only.
 * Closed/deleted books and guest rows are ignored. Loans are not an input.
 */
export function sharedMemberEquityTwd(
  books: ReadonlyArray<SharedBookRow>,
  memberBookIds: ReadonlySet<string>,
  events: ReadonlyArray<SharedCapitalEvent>,
  userId: string,
  rates: Record<string, number>,
): number {
  let total = currency(0);
  for (const book of books) {
    if (book.is_deleted === 1) continue;
    if (isClosedBookStatus(book.status)) continue;
    if (!memberBookIds.has(book.id)) continue;
    let equity = currency(0);
    for (const event of events) {
      if (event.is_deleted === 1) continue;
      if (event.book_id !== book.id) continue;
      if (event.member_user_id !== userId) continue;
      if (event.kind === "contribute") equity = equity.add(event.amount);
      else if (event.kind === "withdraw")
        equity = equity.subtract(event.amount);
      else if (event.kind === "pnl") equity = equity.add(event.amount);
    }
    const ccy = book.currency === "USD" ? "USD" : "TWD";
    total = total.add(toTwd(equity.value, ccy, rates));
  }
  return total.value;
}

export async function sharedEquityForUser(
  db: D1Database,
  userId: string,
  rates: Record<string, number>,
): Promise<number> {
  const [{ results: books }, { results: events }] = await Promise.all([
    db
      .prepare(
        `SELECT b.id, b.currency, b.is_deleted, b.status
           FROM portfolio_books b
           INNER JOIN portfolio_members m ON m.book_id = b.id AND m.user_id = ?
           WHERE b.is_deleted = 0`,
      )
      .bind(userId)
      .all<SharedBookRow>(),
    db
      .prepare(
        `SELECT book_id, member_user_id, kind, amount, is_deleted
           FROM portfolio_capital_events
           WHERE member_user_id = ? AND is_deleted = 0`,
      )
      .bind(userId)
      .all<SharedCapitalEvent>(),
  ]);
  const memberBookIds = new Set((books || []).map((row) => row.id));
  return sharedMemberEquityTwd(
    books || [],
    memberBookIds,
    events || [],
    userId,
    rates,
  );
}
