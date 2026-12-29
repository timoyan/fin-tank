import { jsonError, jsonOk } from "#fn/auth";
import { requireSessionCapability } from "#fn/authz";
import {
  createRegistrationInvite,
  listRegistrationInvitesForCreator,
  registrationInviteCreateAllowed,
} from "#fn/registrationInvites";

interface Env {
  DB: D1Database;
}

/**
 * GET /api/auth/registration-invites — list own invites (no plaintext token)
 * POST /api/auth/registration-invites — create; returns token once
 */
export const onRequestGet: PagesFunction<Env> = async (context) => {
  const { env, request } = context;
  const principal = await requireSessionCapability(
    request,
    env,
    "account.session",
  );
  if (principal instanceof Response) return principal;

  const invites = await listRegistrationInvitesForCreator(
    env.DB,
    principal.userId,
  );
  return jsonOk({ invites });
};

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const { env, request } = context;
  const principal = await requireSessionCapability(
    request,
    env,
    "account.session",
  );
  if (principal instanceof Response) return principal;

  if (!(await registrationInviteCreateAllowed(env.DB, principal.userId))) {
    return jsonError("Too many invite creates; try again later", 429);
  }

  let expiresInMs: number | undefined;
  try {
    const body = (await request.json()) as { expires_in_ms?: number };
    if (
      typeof body.expires_in_ms === "number" &&
      body.expires_in_ms >= 60_000 &&
      body.expires_in_ms <= 30 * 24 * 60 * 60 * 1000
    ) {
      expiresInMs = body.expires_in_ms;
    }
  } catch {
    // empty body OK
  }

  const created = await createRegistrationInvite(
    env.DB,
    principal.userId,
    expiresInMs,
  );
  return jsonOk({
    id: created.id,
    token: created.token,
    expires_at: created.expires_at,
  });
};
