/** Proposal resolvers for shared portfolio drafts. */
import { parsePnlAmount } from "#fn/chatWrites/resolve";
import {
  pickNamed,
  type ResolveContext,
  type ResolveOut,
  str,
} from "./helpers";

export function resolvePortfolioCapital(ctx: ResolveContext): ResolveOut {
  const { userId, args, catalog, fields, missing, choices, amount } = ctx;
  const capitalKindRaw = str(args, "capital_kind") || "contribute";
  const capitalKind = ["contribute", "withdraw", "pnl"].includes(capitalKindRaw)
    ? capitalKindRaw
    : "contribute";
  fields.capital_kind = capitalKind;
  const capitalAmount =
    capitalKind === "pnl"
      ? (parsePnlAmount(args.amount) ?? parsePnlAmount(args.amount_text))
      : amount;
  if (capitalAmount == null) missing.push("amount");
  else fields.amount = capitalAmount;
  pickNamed(
    "book",
    catalog.books.map((b) => ({ id: b.id, name: b.name })),
    args.book,
    fields,
    missing,
    choices,
    "book_id",
    "book_name",
    catalog.books.length === 1,
  );
  fields.member_user_id = userId;
  return { fields, missing, choices };
}

export function resolvePortfolioInvestUnsupported(
  ctx: ResolveContext,
): ResolveOut {
  ctx.fields.unsupported =
    "共享投資簿目前只能新增資本異動（增資／減資／損益），沒有簿內標的買賣。請改提資本異動，或到個人持倉處理買賣。";
  ctx.missing.push("unsupported");
  return { fields: ctx.fields, missing: ctx.missing, choices: ctx.choices };
}
