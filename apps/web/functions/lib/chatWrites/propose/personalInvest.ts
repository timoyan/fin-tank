/** Proposal resolver for personal investment buy/sell/dividend drafts. */
import { choicesOf, matchByName } from "#fn/chatWrites/resolve";
import {
  investableTanks,
  matchPreferredCategory,
  pickNamed,
  pickTank,
  positiveNum,
  type ResolveContext,
  type ResolveOut,
} from "./helpers";

function resolveInstrument(ctx: ResolveContext): void {
  const { args, catalog, fields, missing, choices } = ctx;
  const instRows = catalog.instruments.map((i) => ({
    id: i.id,
    name: i.symbol ? `${i.name} ${i.symbol}` : i.name,
  }));
  const instMatch = matchByName(
    catalog.instruments.flatMap((i) => [
      { id: i.id, name: i.name },
      { id: i.id, name: i.symbol },
    ]),
    args.instrument,
  );
  if (instMatch.status === "unique") {
    fields.instrument_id = instMatch.row.id;
    const found = catalog.instruments.find((i) => i.id === instMatch.row.id);
    fields.instrument_name = found?.name ?? instMatch.row.name;
    if (instRows.length) choices.instrument = choicesOf(instRows);
    return;
  }
  missing.push("instrument");
  if (instRows.length) choices.instrument = choicesOf(instRows);
}

function resolveInvestBuySell(ctx: ResolveContext): void {
  const { kind, args, catalog, fields, missing, choices, amount } = ctx;
  const qty = positiveNum(args.quantity);
  if (qty == null) missing.push("quantity");
  else fields.quantity = qty;
  if (amount == null) missing.push("amount");
  else fields.amount = amount;
  const fee = positiveNum(args.fee);
  if (fee != null && fee > 0) fields.fee = fee;
  if (kind !== "personal_invest_sell") return;

  const realizedRows = catalog.categories.map((c) => ({
    id: c.id,
    name: c.name,
  }));
  if (realizedRows.length > 0) {
    choices.realized_category = choicesOf(realizedRows);
  }
  pickNamed(
    "realized_category",
    realizedRows,
    args.realized_category ?? args.category,
    fields,
    missing,
    choices,
    "realized_category_id",
    "realized_category_name",
    false,
  );
  if (!fields.realized_category_id) {
    const fallback = matchPreferredCategory(
      realizedRows,
      /已實現|投資損益|資本利得/,
    );
    if (fallback) {
      fields.realized_category_id = fallback.id;
      fields.realized_category_name = fallback.name;
      const idx = missing.indexOf("realized_category");
      if (idx >= 0) missing.splice(idx, 1);
    }
  }
}

function resolveDividend(ctx: ResolveContext): void {
  const { kind, args, fields, missing, amount } = ctx;
  if (amount == null) missing.push("amount");
  else fields.amount = amount;
  if (kind === "personal_dividend_drip") {
    const rq = positiveNum(args.reinvest_quantity);
    if (rq == null) missing.push("reinvest_quantity");
    else fields.reinvest_quantity = rq;
  }
}

export function resolvePersonalInvest(ctx: ResolveContext): ResolveOut {
  const { kind, args, catalog, userText, fields, missing, choices } = ctx;
  resolveInstrument(ctx);
  const investable = investableTanks(catalog.tanks);
  pickTank(
    "tank",
    investable,
    args.tank ?? args.tank_name,
    userText,
    fields,
    missing,
    choices,
    "cash_funding_id",
    "tank_name",
    investable.length === 1,
  );
  if (kind === "personal_invest_buy" || kind === "personal_invest_sell") {
    resolveInvestBuySell(ctx);
  } else {
    resolveDividend(ctx);
  }
  return { fields, missing, choices };
}
