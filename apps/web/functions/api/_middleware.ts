import { type CsrfEnv, verifyCsrfOrigin } from "#fn/authn";

/**
 * Global `/api/*` Pages Functions middleware.
 * Enforces same-origin CSRF checks on state-changing requests carrying the
 * `fin_tank_session` cookie.
 */
export const onRequest: PagesFunction<CsrfEnv> = async (context) => {
  const blocked = verifyCsrfOrigin(context.request, context.env);
  if (blocked) return blocked;
  return context.next();
};
