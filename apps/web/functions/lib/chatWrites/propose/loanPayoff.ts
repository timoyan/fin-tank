/** Proposal resolver for personal loan payoff drafts. */
import { pickNamed, type ResolveContext, type ResolveOut } from "./helpers";

export function resolveLoanPayoff(ctx: ResolveContext): ResolveOut {
  const { args, catalog, fields, missing, choices, amount } = ctx;
  const openLoans = catalog.loans.filter((l) => l.status === "open");
  pickNamed(
    "loan",
    openLoans.map((l) => ({ id: l.id, name: l.name })),
    args.loan,
    fields,
    missing,
    choices,
    "loan_id",
    "loan_name",
    openLoans.length === 1,
  );
  const loan = openLoans.find((l) => l.id === fields.loan_id);
  const principal =
    typeof args.principal === "number" && args.principal > 0
      ? args.principal
      : (amount ?? (loan ? Number(loan.balance) : null));
  if (principal == null || !(principal > 0)) missing.push("amount");
  else fields.principal = principal;
  if (typeof args.fee === "number" && args.fee > 0) fields.fee = args.fee;
  return { fields, missing, choices };
}
