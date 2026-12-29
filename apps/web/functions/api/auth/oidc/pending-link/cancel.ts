import { isHttps } from "#fn/auth";
import {
  clearOidcPendingCookieHeader,
  discardOidcPendingLink,
  type OidcEnv,
  oidcPendingTokenFromCookie,
} from "#fn/authn";
import { requireSessionCapability } from "#fn/authz";

export const onRequestPost: PagesFunction<OidcEnv> = async (context) => {
  const { env, request } = context;
  const principal = await requireSessionCapability(
    request,
    env,
    "account.session",
  );
  if (principal instanceof Response) return principal;

  const cookieToken = oidcPendingTokenFromCookie(request);
  if (cookieToken) {
    await discardOidcPendingLink(env.DB, cookieToken);
  }

  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Set-Cookie": clearOidcPendingCookieHeader(isHttps(request)),
    },
  });
};
