/** Proposal resolver for bank bill payment drafts. */
import { payableTanks } from "#fn/chatWrites/resolve";
import {
  pickNamed,
  pickTank,
  type ResolveContext,
  type ResolveOut,
  str,
} from "./helpers";

export function resolveBankBillPay(ctx: ResolveContext): ResolveOut {
  const { args, catalog, userText, fields, missing, choices, amount } = ctx;
  if (amount == null) missing.push("amount");
  else fields.amount = amount;
  pickNamed(
    "bank",
    catalog.banks,
    args.bank,
    fields,
    missing,
    choices,
    "bank_id",
    "bank_name",
    catalog.banks.length === 1,
  );
  pickTank(
    "tank",
    payableTanks(catalog.tanks),
    args.tank ?? args.tank_name,
    userText,
    fields,
    missing,
    choices,
    "debit_funding_id",
    "tank_name",
    true,
  );
  const ym = str(args, "bill_year_month");
  fields.bill_year_month =
    ym && /^\d{4}-\d{2}$/.test(ym) ? ym : String(fields.date).slice(0, 7);
  return { fields, missing, choices };
}
