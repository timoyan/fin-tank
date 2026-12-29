import { jsonOk } from "#fn/auth";
import { requireSessionCapability } from "#fn/authz";
import { listBankBillPayments } from "#fn/personalDomain";

interface Env {
  DB: D1Database;
}

/** GET /api/bank-bill-payments — personal bill payments (soft-deleted rows included). */
export const onRequestGet: PagesFunction<Env> = async (context) => {
  const principal = await requireSessionCapability(
    context.request,
    context.env,
    "personal.read",
  );
  if (principal instanceof Response) return principal;

  const bankBillPayments = await listBankBillPayments(
    context.env.DB,
    principal.userId,
  );
  return jsonOk({ bankBillPayments });
};
