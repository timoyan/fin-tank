import { jsonError, jsonOk } from "#fn/auth";
import { authorizeSession, requireSessionCapability } from "#fn/authz";
import {
  isPortfolioMemberRow,
  requirePortfolioMembership,
} from "#fn/portfolioBooks";
import { listSharedCapitalEvents } from "#fn/sharedReads";

interface Env {
  DB: D1Database;
}

/** GET /api/portfolio-books/:bookId/capital-events — ordered `date DESC, id`. */
export const onRequestGet: PagesFunction<Env> = async (context) => {
  const principal = await requireSessionCapability(
    context.request,
    context.env,
    "portfolio.read",
  );
  if (principal instanceof Response) return principal;

  const bookId = String(context.params.bookId || "");
  if (!bookId) return jsonError("Portfolio book not found", 404);

  const member = await requirePortfolioMembership(
    context.env.DB,
    bookId,
    principal,
    "viewer",
  );
  if (!isPortfolioMemberRow(member)) return member;

  const denied = authorizeSession(principal, "portfolio.read", {
    kind: "shared_container",
    containerKind: "portfolio_book",
    containerId: bookId,
    role: member.role,
  });
  if (denied) return denied;

  const portfolioCapitalEvents = await listSharedCapitalEvents(
    context.env.DB,
    bookId,
  );
  return jsonOk({ portfolioCapitalEvents });
};
