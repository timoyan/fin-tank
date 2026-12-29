import { jsonOk } from "#fn/auth";
import { requireSessionCapability } from "#fn/authz";
import { listSharedPortfolioBooks } from "#fn/sharedReads";

interface Env {
  DB: D1Database;
}

/** GET /api/portfolio-books — accessible shared books (tombstones included). */
export const onRequestGet: PagesFunction<Env> = async (context) => {
  const principal = await requireSessionCapability(
    context.request,
    context.env,
    "portfolio.read",
  );
  if (principal instanceof Response) return principal;

  const portfolioBooks = await listSharedPortfolioBooks(
    context.env.DB,
    principal.userId,
  );
  return jsonOk({ portfolioBooks });
};
