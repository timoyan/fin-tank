import { jsonError, jsonOk, normalizeEmail } from "#fn/auth";
import {
  type AuthEnv,
  extractDeviceSummary,
  extractEmailDomain,
  purgeExpiredUnverifiedUserByEmail,
  recordAuthAuditEvent,
  requireStepUp,
} from "#fn/authn";
import {
  type EmailChangeEnv,
  emailChangeLinkForRequest,
  issueEmailChangeToken,
  sendEmailChangeVerificationEmail,
} from "#fn/authn/emailChange";
import { requireSessionCapability } from "#fn/authz";
import { resolveRequestLocale } from "#fn/locale";
import { AuthEmailChangeRequestBodySchema } from "#fn/schemas/auth";
import { safeParseSchema } from "#fn/schemas/parse";

const EMAIL_FORMAT_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * POST /api/auth/email-change/request
 * Initiates a verified email address change. Requires fresh step-up.
 */
export const onRequestPost: PagesFunction<AuthEnv & EmailChangeEnv> = async (
  context,
) => {
  const { env, request } = context;
  const principal = await requireSessionCapability(
    request,
    env,
    "account.session",
  );
  if (principal instanceof Response) return principal;

  const stepUpRes = requireStepUp(principal);
  if (stepUpRes) return stepUpRes;

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return jsonError("Invalid JSON", 400, "invalid_json");
  }

  const parsed = safeParseSchema(
    AuthEmailChangeRequestBodySchema,
    raw,
    "new_email is required",
  );
  if (!parsed.ok) return jsonError(parsed.message, 400, "email_required");

  const newEmail = normalizeEmail(parsed.data.new_email);
  if (!EMAIL_FORMAT_RE.test(newEmail)) {
    return jsonError("Invalid email format", 400, "email_required");
  }

  if (newEmail === normalizeEmail(principal.email)) {
    return jsonError(
      "New email must differ from current email",
      400,
      "email_same_as_current",
    );
  }

  await purgeExpiredUnverifiedUserByEmail(env.DB, newEmail);

  const existing = await env.DB.prepare(
    "SELECT id FROM users WHERE lower(email) = ? LIMIT 1",
  )
    .bind(newEmail)
    .first<{ id: string }>();

  if (existing) {
    return jsonError("Email is already in use", 409, "email_in_use");
  }

  const token = await issueEmailChangeToken(env.DB, principal.userId, newEmail);
  const link = emailChangeLinkForRequest(request, token, env.PUBLIC_APP_ORIGIN);
  const mailResult = await sendEmailChangeVerificationEmail(
    env,
    newEmail,
    link,
    resolveRequestLocale(request),
  );

  await recordAuthAuditEvent(env.DB, {
    userId: principal.userId,
    eventType: "email_change_request",
    outcome: "success",
    deviceSummary: extractDeviceSummary(request),
    metadata: { new_email_domain: extractEmailDomain(newEmail) },
  });

  if (mailResult.previewLink) {
    return jsonOk({
      ok: true,
      sent: true,
      preview_link: mailResult.previewLink,
    });
  }
  return jsonOk({ ok: true, sent: mailResult.sent });
};
