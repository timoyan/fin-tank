import { jsonOk } from "#fn/auth";
import {
  getActiveOidcPendingLink,
  getOidcProviderLabelByIssuer,
  type OidcEnv,
  oidcPendingTokenFromCookie,
} from "#fn/authn";
import { requireSessionCapability } from "#fn/authz";

export const onRequestGet: PagesFunction<OidcEnv> = async (context) => {
  const { env, request } = context;
  const principal = await requireSessionCapability(
    request,
    env,
    "account.session",
  );
  if (principal instanceof Response) return principal;

  const cookieToken = oidcPendingTokenFromCookie(request);
  if (!cookieToken) {
    return jsonOk({ pending: null });
  }

  const row = await getActiveOidcPendingLink(env.DB, cookieToken, {
    kind: "email_mismatch",
    targetUserId: principal.userId,
  });
  if (!row) {
    return jsonOk({ pending: null });
  }

  const info = getOidcProviderLabelByIssuer(row.issuer);
  return jsonOk({
    pending: {
      provider: row.provider,
      providerLabel: info.label,
      idpEmail: row.email_snapshot,
      accountEmail: principal.email,
      expiresAt: row.expires_at,
    },
  });
};
