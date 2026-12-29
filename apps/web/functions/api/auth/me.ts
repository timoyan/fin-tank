import { jsonOk } from "#fn/auth";
import { requireSessionCapability } from "#fn/authz";

interface Env {
  DB: D1Database;
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const { env, request } = context;
  const principal = await requireSessionCapability(
    request,
    env,
    "account.session",
  );
  if (principal instanceof Response) return principal;
  return jsonOk({
    user: {
      id: principal.userId,
      email: principal.email,
      nickname: principal.nickname,
    },
  });
};
