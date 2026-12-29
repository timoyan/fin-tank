/** Read-only catalog for colloquial chat. Never writes. */
import {
  formatChatTankLabel,
  loadPersonalCatalog,
} from "#fn/chatWrites/resolve";

export async function listChatCatalog(
  db: D1Database,
  userId: string,
): Promise<string> {
  const catalog = await loadPersonalCatalog(db, userId);
  return JSON.stringify({
    tanks: catalog.tanks.map((t) => ({
      name: formatChatTankLabel(t),
      tank_name: t.name,
      bank_name: t.bank_name,
      kind: t.kind,
      currency: t.currency,
    })),
    categories: catalog.categories.map((c) => ({
      name: c.name,
      type: c.type,
    })),
    instruments: catalog.instruments.map((i) => ({
      name: i.name,
      symbol: i.symbol,
    })),
    ledgers: catalog.ledgers.map((l) => ({
      name: l.name,
      role: l.role,
      status: l.status,
    })),
    books: catalog.books.map((b) => ({ name: b.name, role: b.role })),
    loans: catalog.loans
      .filter((l) => l.status === "open")
      .map((l) => ({ name: l.name })),
    banks: catalog.banks.map((b) => ({ name: b.name })),
  });
}
