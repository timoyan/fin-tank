/** Proposal resolver for shared ledger expense/income drafts. */
import { pickNamed, type ResolveContext, type ResolveOut } from "./helpers";

export async function resolveLedgerEntry(
  ctx: ResolveContext,
): Promise<ResolveOut> {
  const { db, args, catalog, fields, missing, choices, amount } = ctx;
  if (amount == null) missing.push("amount");
  else fields.amount = amount;
  pickNamed(
    "ledger",
    catalog.ledgers.map((l) => ({ id: l.id, name: l.name })),
    args.ledger,
    fields,
    missing,
    choices,
    "ledger_id",
    "ledger_name",
    catalog.ledgers.length === 1,
  );
  if (typeof fields.ledger_id === "string") {
    const cats = await db
      .prepare(
        `SELECT id, name FROM ledger_categories
          WHERE ledger_id = ? AND is_deleted = 0`,
      )
      .bind(fields.ledger_id)
      .all<{ id: string; name: string }>();
    pickNamed(
      "category",
      cats.results || [],
      args.category ?? args.category_name ?? args.description,
      fields,
      missing,
      choices,
      "category_id",
      "category_name",
      (cats.results || []).length === 1,
    );
    const ledger = catalog.ledgers.find((l) => l.id === fields.ledger_id);
    if (ledger && ledger.role === "viewer") {
      fields.permission_denied = true;
    }
  }
  return { fields, missing, choices };
}
