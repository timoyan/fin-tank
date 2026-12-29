/**
 * Security audit event recording & listing (153-authn-session-ops).
 * Strictly allowlists metadata keys so secrets, passwords, hashes, and tokens
 * can never be persisted.
 */

import { newId } from "./session";

export const AUDIT_RETENTION_MS = 90 * 24 * 60 * 60 * 1000;
export const AUDIT_DEFAULT_LIMIT = 50;

export type AuthAuditEventType =
  | "sign_in_password"
  | "sign_in_passkey"
  | "sign_in_oidc"
  | "sign_out"
  | "session_revoke"
  | "session_revoke_others"
  | "step_up_password"
  | "step_up_passkey"
  | "step_up_oidc"
  | "password_add"
  | "password_change"
  | "password_reset"
  | "passkey_add"
  | "passkey_delete"
  | "oidc_link"
  | "oidc_unlink"
  | "oidc_collision_link"
  | "oidc_takeover"
  | "email_change_request"
  | "email_change_confirm"
  | "oauth_revoke_all_grants";

export type AuthAuditOutcome = "success" | "failure";

const ALLOWED_METADATA_KEYS = new Set([
  "provider",
  "method",
  "reason",
  "target_session_id",
  "passkey_name",
  "revoked_count",
  "new_email_domain",
]);

export type AuthAuditMetadata = Partial<{
  provider: string;
  method: string;
  reason: string;
  target_session_id: string;
  passkey_name: string;
  revoked_count: number;
  new_email_domain: string;
}>;

export type RecordAuthAuditEventInput = {
  userId: string | null;
  eventType: AuthAuditEventType;
  outcome: AuthAuditOutcome;
  deviceSummary?: string;
  metadata?: Record<string, unknown>;
  now?: number;
};

export type AuthAuditEventItem = {
  id: string;
  event_type: AuthAuditEventType;
  outcome: AuthAuditOutcome;
  device_summary: string;
  metadata: AuthAuditMetadata;
  created_at: number;
};

/**
 * Strips any key outside the strict allowlist and keeps only safe primitives
 * (short strings, finite numbers). Never stores secrets, passwords, or tokens.
 */
export function sanitizeAuditMetadata(
  raw?: Record<string, unknown>,
): Record<string, string | number> {
  if (!raw || typeof raw !== "object") return {};
  const out: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (!ALLOWED_METADATA_KEYS.has(key)) continue;
    if (typeof value === "string") {
      out[key] = value.slice(0, 120);
    } else if (typeof value === "number" && Number.isFinite(value)) {
      out[key] = value;
    }
  }
  return out;
}

/**
 * Best-effort audit write. Never throws so a transient DB error on audit logging
 * cannot break active sign-in / sign-out / credential flows.
 */
export async function recordAuthAuditEvent(
  db: D1Database,
  input: RecordAuthAuditEventInput,
): Promise<void> {
  const now = input.now ?? Date.now();
  const id = newId("aud");
  const deviceSummary = (input.deviceSummary ?? "").slice(0, 120);
  const metadataJson = JSON.stringify(sanitizeAuditMetadata(input.metadata));
  try {
    await db
      .prepare(
        `INSERT INTO auth_audit_events (
          id, user_id, event_type, outcome, device_summary, metadata_json, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        id,
        input.userId,
        input.eventType,
        input.outcome,
        deviceSummary,
        metadataJson,
        now,
      )
      .run();

    // Opportunistic retention cleanup (~2% of writes).
    if (Math.random() < 0.02) {
      await db
        .prepare("DELETE FROM auth_audit_events WHERE created_at < ?")
        .bind(now - AUDIT_RETENTION_MS)
        .run();
    }
  } catch (err) {
    console.warn("auth audit event write failed", input.eventType, err);
  }
}

export function extractEmailDomain(email: string): string {
  const at = email.lastIndexOf("@");
  if (at < 0) return "";
  return email
    .slice(at + 1)
    .trim()
    .toLowerCase()
    .slice(0, 120);
}

export async function listAuthAuditEvents(
  db: D1Database,
  userId: string,
  limit = AUDIT_DEFAULT_LIMIT,
): Promise<AuthAuditEventItem[]> {
  const safeLimit = Math.max(
    1,
    Math.min(AUDIT_DEFAULT_LIMIT, Math.trunc(limit)),
  );
  const res = await db
    .prepare(
      `SELECT id, event_type, outcome, device_summary, metadata_json, created_at
       FROM auth_audit_events
       WHERE user_id = ?
       ORDER BY created_at DESC
       LIMIT ?`,
    )
    .bind(userId, safeLimit)
    .all<{
      id: string;
      event_type: AuthAuditEventType;
      outcome: AuthAuditOutcome;
      device_summary: string;
      metadata_json: string;
      created_at: number;
    }>();

  return (res.results ?? []).map((row) => {
    let metadata: AuthAuditMetadata = {};
    try {
      const parsed = JSON.parse(row.metadata_json) as Record<string, unknown>;
      metadata = sanitizeAuditMetadata(parsed) as AuthAuditMetadata;
    } catch {
      metadata = {};
    }
    return {
      id: row.id,
      event_type: row.event_type,
      outcome: row.outcome,
      device_summary: row.device_summary,
      metadata,
      created_at: row.created_at,
    };
  });
}
