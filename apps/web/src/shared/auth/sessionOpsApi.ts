import { HTTPError } from "ky";
import { api } from "@/shared/api/apiClient";
import { readHttpErrorJson } from "@/shared/api/apiErr";

export type ActiveSessionItem = {
  id: string;
  device_summary: string;
  created_at: number;
  last_seen_at: number;
  authenticated_at: number;
  idle_expires_at: number;
  expires_at: number;
  is_current: boolean;
};

export type AuthAuditEventItem = {
  id: string;
  event_type: string;
  outcome: "success" | "failure";
  device_summary: string;
  metadata: Record<string, string | number>;
  created_at: number;
};

export type EmailChangeRequestResponse = {
  ok: true;
  sent: boolean;
  preview_link?: string;
};

export class StepUpRequiredError extends Error {
  readonly code = "step_up_required";
  constructor(message = "請先重新驗證身份後再執行此操作。") {
    super(message);
    this.name = "StepUpRequiredError";
  }
}

export async function isStepUpRequiredError(err: unknown): Promise<boolean> {
  if (err instanceof StepUpRequiredError) return true;
  if (!(err instanceof HTTPError) || err.response.status !== 403) return false;
  const body = await readHttpErrorJson<{ code?: unknown; error?: unknown }>(
    err,
  );
  if (!body) return false;
  const code = typeof body.code === "string" ? body.code : "";
  const error = typeof body.error === "string" ? body.error : "";
  return (
    code === "step_up_required" ||
    error.trim().toLowerCase() === "step_up_required"
  );
}

export async function fetchActiveSessions(): Promise<ActiveSessionItem[]> {
  const res = await api
    .get("auth/sessions")
    .json<{ sessions: ActiveSessionItem[] }>();
  return res.sessions;
}

export async function revokeSession(sessionId: string): Promise<void> {
  await api.delete(`auth/sessions/${encodeURIComponent(sessionId)}`).json();
}

export async function revokeOtherSessions(): Promise<{
  ok: true;
  revoked_count: number;
}> {
  return api
    .post("auth/sessions/revoke-others", { json: {} })
    .json<{ ok: true; revoked_count: number }>();
}

export async function addPassword(newPassword: string): Promise<void> {
  await api
    .post("auth/password/add", { json: { new_password: newPassword } })
    .json();
}

export async function requestEmailChange(
  newEmail: string,
): Promise<EmailChangeRequestResponse> {
  return api
    .post("auth/email-change/request", { json: { new_email: newEmail } })
    .json<EmailChangeRequestResponse>();
}

export async function confirmEmailChange(
  token: string,
): Promise<{ ok: true; email: string }> {
  return api
    .post("auth/email-change/confirm", { json: { token } })
    .json<{ ok: true; email: string }>();
}

export async function revokeAllOAuthGrants(): Promise<{
  ok: true;
  revoked_count: number;
}> {
  return api
    .post("oauth/grants/revoke-all", { json: {} })
    .json<{ ok: true; revoked_count: number }>();
}

export async function fetchAuditEvents(): Promise<AuthAuditEventItem[]> {
  const res = await api
    .get("auth/audit-events")
    .json<{ events: AuthAuditEventItem[] }>();
  return res.events;
}
