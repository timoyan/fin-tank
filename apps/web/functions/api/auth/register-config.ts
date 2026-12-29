import { jsonOk } from "#fn/auth";
import { getConfiguredOidcProviders, type OidcEnv } from "#fn/authn";
import {
  countUsers,
  isBootstrapOpen,
  parseRegisterMode,
} from "#fn/registrationInvites";

interface Env extends OidcEnv {
  DB: D1Database;
  REGISTER_MODE?: string;
  REGISTER_BOOTSTRAP_OPEN?: string;
}

/** GET /api/auth/register-config — public */
export const onRequestGet: PagesFunction<Env> = async (context) => {
  const { env } = context;
  const mode = parseRegisterMode(env.REGISTER_MODE);
  const userCount = await countUsers(env.DB);
  const bootstrap_open = isBootstrapOpen(
    mode,
    env.REGISTER_BOOTSTRAP_OPEN,
    userCount,
  );
  const oidc_providers = getConfiguredOidcProviders(env);
  return jsonOk({ mode, bootstrap_open, oidc_providers });
};
