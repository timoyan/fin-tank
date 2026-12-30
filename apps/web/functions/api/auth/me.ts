import { jsonError, jsonOk } from "#fn/auth";
import { isThemePreset, normalizeThemePreset } from "#fn/authn/theme";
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

  const row = await env.DB.prepare("SELECT theme FROM users WHERE id = ?")
    .bind(principal.userId)
    .first<{ theme?: string | null }>();

  return jsonOk({
    user: {
      id: principal.userId,
      email: principal.email,
      nickname: principal.nickname,
      theme: normalizeThemePreset(row?.theme),
    },
  });
};

export const onRequestPatch: PagesFunction<Env> = async (context) => {
  const { env, request } = context;
  const principal = await requireSessionCapability(
    request,
    env,
    "account.session",
  );
  if (principal instanceof Response) return principal;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON body", 400, "INVALID_THEME");
  }

  const candidate =
    body && typeof body === "object" && "theme" in body
      ? (body as { theme?: unknown }).theme
      : undefined;

  if (!isThemePreset(candidate)) {
    return jsonError("Invalid theme preset", 400, "INVALID_THEME");
  }

  await env.DB.prepare("UPDATE users SET theme = ? WHERE id = ?")
    .bind(candidate, principal.userId)
    .run();

  return jsonOk({
    user: {
      id: principal.userId,
      email: principal.email,
      nickname: principal.nickname,
      theme: candidate,
    },
  });
};
