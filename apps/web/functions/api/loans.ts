import { jsonOk } from "#fn/auth";
import { requireSessionCapability } from "#fn/authz";
import { listLoansWithRates } from "#fn/personalDomain";

interface Env {
  DB: D1Database;
}

/** GET /api/loans — personal loans + rate periods (soft-deleted rows included). */
export const onRequestGet: PagesFunction<Env> = async (context) => {
  const principal = await requireSessionCapability(
    context.request,
    context.env,
    "portfolio.read",
  );
  if (principal instanceof Response) return principal;

  const { loans, loanRatePeriods } = await listLoansWithRates(
    context.env.DB,
    principal.userId,
  );
  return jsonOk({ loans, loanRatePeriods });
};
