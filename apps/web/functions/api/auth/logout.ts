import {
  clearSessionCookieHeader,
  destroySession,
  isHttps,
  jsonOk,
} from "#fn/auth";
import {
  authenticate,
  extractDeviceSummary,
  recordAuthAuditEvent,
} from "#fn/authn";
import { authorizeSession } from "#fn/authz";

interface Env {
  DB: D1Database;
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const { env, request } = context;
  const principal = await authenticate(request, env);
  if (
    !(principal instanceof Response) &&
    authorizeSession(principal, "account.session") === null
  ) {
    await recordAuthAuditEvent(env.DB, {
      userId: principal.userId,
      eventType: "sign_out",
      outcome: "success",
      deviceSummary: extractDeviceSummary(request),
    });
  }
  await destroySession(env.DB, request);
  return jsonOk(
    { ok: true },
    { "Set-Cookie": clearSessionCookieHeader(isHttps(request)) },
  );
};
