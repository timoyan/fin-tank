import { jsonOk } from "#fn/auth";
import { requireSessionCapability } from "#fn/authz";
import {
  formatPasskeyPublicRow,
  type PasskeyEnv,
  type PasskeyPublicSelectRow,
} from "#fn/passkeys";

export const onRequestGet: PagesFunction<PasskeyEnv> = async (context) => {
  const { env, request } = context;
  const principal = await requireSessionCapability(
    request,
    env,
    "account.session",
  );
  if (principal instanceof Response) return principal;

  const { results } = await env.DB.prepare(
    `SELECT id, name, device_type, backed_up, created_at, last_used_at
     FROM user_passkeys
     WHERE user_id = ?
     ORDER BY created_at DESC`,
  )
    .bind(principal.userId)
    .all<PasskeyPublicSelectRow>();

  return jsonOk({
    passkeys: (results || []).map(formatPasskeyPublicRow),
  });
};
