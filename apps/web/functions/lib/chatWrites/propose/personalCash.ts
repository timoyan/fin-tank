/** Proposal resolvers for personal cash and transfer drafts. */
import {
  type ChatTankMatchRow,
  matchByName,
  matchTank,
  matchTankFromUtterance,
  payableTanks,
  tankChoices,
} from "#fn/chatWrites/resolve";
import {
  pickNamed,
  pickTank,
  type ResolveContext,
  type ResolveOut,
  str,
} from "./helpers";

function resolveCashFlow(ctx: ResolveContext): "income" | "expense" {
  const { args, catalog } = ctx;
  const namedCategory = matchByName(
    catalog.categories.map((c) => ({ id: c.id, name: c.name })),
    args.category ?? args.category_name,
  );
  const explicitFlow = str(args, "cash_flow");
  if (explicitFlow === "income" || explicitFlow === "expense") {
    return explicitFlow;
  }
  if (namedCategory.status === "unique") {
    const cat = catalog.categories.find((c) => c.id === namedCategory.row.id);
    if (cat?.type === "income" || cat?.type === "expense") {
      return cat.type;
    }
  }
  return "expense";
}

function resolveCashTank(
  ctx: ResolveContext,
  payable: ChatTankMatchRow[],
): void {
  const { args, userText, fields, missing, choices } = ctx;
  const tankNeedle = args.tank ?? args.tank_name;
  let tankMatch = matchTank(payable, tankNeedle);
  if (tankMatch.status === "none") {
    tankMatch = matchTankFromUtterance(payable, userText);
  }
  const askedForeign =
    typeof tankNeedle === "string" && /usd|eur|jpy|外幣/i.test(tankNeedle);
  if (tankMatch.status === "many" && !askedForeign) {
    const twdHits = tankMatch.rows.filter((row) => {
      const tank = payable.find((item) => item.id === row.id);
      return (tank?.currency || "TWD").toUpperCase() === "TWD";
    });
    if (twdHits.length === 1) {
      fields.source_funding_id = twdHits[0].id;
      fields.tank_name = twdHits[0].name;
      choices.tank = tankChoices(payable);
      return;
    }
  }
  pickTank(
    "tank",
    payable,
    tankNeedle,
    userText,
    fields,
    missing,
    choices,
    "source_funding_id",
    "tank_name",
    true,
  );
}

export function resolvePersonalCash(ctx: ResolveContext): ResolveOut {
  const { args, catalog, fields, missing, choices, amount } = ctx;
  const cashFlow = resolveCashFlow(ctx);
  fields.cash_flow = cashFlow;
  if (amount == null) missing.push("amount");
  else fields.amount = amount;

  const payable =
    cashFlow === "income"
      ? payableTanks(catalog.tanks)
      : payableTanks(catalog.tanks, { allowCreditCard: true });
  resolveCashTank(ctx, payable);

  const cats = catalog.categories.filter((c) => c.type === cashFlow);
  pickNamed(
    "category",
    cats.map((c) => ({ id: c.id, name: c.name })),
    args.category ?? args.category_name ?? args.description,
    fields,
    missing,
    choices,
    "category_id",
    "category_name",
    false,
  );
  if (
    typeof fields.category_id === "string" &&
    catalog.categories.find((c) => c.id === fields.category_id)?.type !==
      cashFlow
  ) {
    delete fields.category_id;
    delete fields.category_name;
    if (!missing.includes("category")) missing.push("category");
  }
  if (payable.length === 0) {
    missing.push("tank");
    fields.no_payable_tank = true;
  }
  return { fields, missing, choices };
}

export function resolvePersonalTransfer(ctx: ResolveContext): ResolveOut {
  const { args, catalog, userText, fields, missing, choices, amount } = ctx;
  if (amount == null) missing.push("amount");
  else fields.amount = amount;
  const transferPayable = payableTanks(catalog.tanks);
  pickTank(
    "source",
    transferPayable,
    args.tank ?? args.tank_name,
    userText,
    fields,
    missing,
    choices,
    "source_funding_id",
    "tank_name",
    false,
  );
  pickTank(
    "dest",
    transferPayable,
    args.dest_tank ?? args.dest_tank_name,
    null,
    fields,
    missing,
    choices,
    "dest_funding_id",
    "dest_tank_name",
    false,
  );
  return { fields, missing, choices };
}
