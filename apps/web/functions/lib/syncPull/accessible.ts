/**
 * Resolves accessible container IDs for a user (ownership UNION membership).
 * Returns distinct array of container IDs.
 */

export async function accessibleLedgerIds(
  db: D1Database,
  userId: string,
): Promise<string[]> {
  const sql = `
    SELECT id FROM ledgers WHERE user_id = ?
    UNION
    SELECT ledger_id AS id FROM ledger_members WHERE user_id = ?
  `;
  const res = await db.prepare(sql).bind(userId, userId).all<{ id: string }>();
  const rows = res.results || [];
  return rows.map((r) => r.id).filter(Boolean);
}

export async function accessibleBookIds(
  db: D1Database,
  userId: string,
): Promise<string[]> {
  const sql = `
    SELECT id FROM portfolio_books WHERE user_id = ?
    UNION
    SELECT book_id AS id FROM portfolio_members WHERE user_id = ?
  `;
  const res = await db.prepare(sql).bind(userId, userId).all<{ id: string }>();
  const rows = res.results || [];
  return rows.map((r) => r.id).filter(Boolean);
}
