import { startAuthentication } from "@simplewebauthn/browser";
import { HTTPError } from "ky";
import { api } from "@/shared/api/apiClient";
import { readHttpErrorJson } from "@/shared/api/apiErr";
import type { OidcProviderSummary } from "@/shared/auth/authApi";

export type FederatedIdentityItem = {
  id: string;
  provider: string;
  providerLabel: string;
  issuer: string;
  emailSnapshot: string | null;
  createdAt: number;
};

export type IdentitiesResponse = {
  hasPassword: boolean;
  passkeyCount: number;
  identities: FederatedIdentityItem[];
  configuredProviders: OidcProviderSummary[];
  stepUpValid: boolean;
  stepUpExpiresAt: number;
};

export type PendingOidcLinkInfo = {
  provider: string;
  providerLabel: string;
  idpEmail: string;
  accountEmail: string;
  expiresAt: number;
};

export function oidcStartUrl(
  providerId: string,
  options?: {
    intent?: "sign_in" | "link" | "step_up";
    inviteToken?: string;
    redirect?: string;
  },
): string {
  const params = new URLSearchParams();
  if (options?.intent) params.set("intent", options.intent);
  if (options?.inviteToken?.trim()) {
    params.set("invite_token", options.inviteToken.trim());
  }
  if (options?.redirect) params.set("redirect", options.redirect);
  const qs = params.toString();
  return `/api/auth/oidc/${encodeURIComponent(providerId)}/start${qs ? `?${qs}` : ""}`;
}

export async function fetchIdentities(): Promise<IdentitiesResponse> {
  return api.get("auth/identities").json<IdentitiesResponse>();
}

export async function unlinkIdentity(identityId: string): Promise<void> {
  await api.delete(`auth/identities/${encodeURIComponent(identityId)}`).json();
}

export async function fetchPendingOidcLink(): Promise<PendingOidcLinkInfo | null> {
  const data = await api
    .get("auth/oidc/pending-link")
    .json<{ pending: PendingOidcLinkInfo | null }>();
  return data.pending ?? null;
}

export async function confirmPendingOidcLink(): Promise<void> {
  await api.post("auth/oidc/pending-link/confirm", { json: {} }).json();
}

export async function cancelPendingOidcLink(): Promise<void> {
  await api.post("auth/oidc/pending-link/cancel", { json: {} }).json();
}

export async function stepUpWithPassword(
  password: string,
): Promise<{ ok: true; stepUpExpiresAt: number }> {
  return api
    .post("auth/step-up/password", { json: { password } })
    .json<{ ok: true; stepUpExpiresAt: number }>();
}

export async function stepUpWithPasskey(): Promise<{
  ok: true;
  stepUpExpiresAt: number;
}> {
  const { challengeId, options } = await api
    .post("auth/step-up/passkey/options", { json: {} })
    .json<{
      challengeId: string;
      options: Parameters<typeof startAuthentication>[0]["optionsJSON"];
    }>();
  const assertion = await startAuthentication({ optionsJSON: options });
  return api
    .post("auth/step-up/passkey/verify", {
      json: { challengeId, response: assertion },
    })
    .json<{ ok: true; stepUpExpiresAt: number }>();
}

export function oidcCallbackErrorMessage(code: string): string {
  switch (code) {
    case "cancelled":
      return "已取消第三方帳號登入或授權。";
    case "email_unverified":
      return "此第三方帳號的 Email 尚未驗證，無法用於登入或連結。";
    case "registration_restricted":
      return "目前註冊模式不允許以此第三方帳號建立新帳號，請確認邀請碼或聯絡管理員。";
    case "invalid_state":
      return "登入驗證狀態已失效或過期，請重新操作。";
    case "already_bound_other":
      return "此第三方帳號已綁定其他 Fin Tank 帳號，無法重複連結。";
    case "step_up_required":
      return "重新驗證已過期，請重新驗證後再進行綁定。";
    case "step_up_failed":
      return "第三方帳號身份驗證失敗，請再試一次。";
    default:
      return "第三方帳號驗證失敗，請稍後再試或改用其他登入方式。";
  }
}

export async function oidcApiErrorMessage(err: unknown): Promise<string> {
  if (err instanceof HTTPError) {
    const status = err.response.status;
    const body = await readHttpErrorJson<{ error?: unknown }>(err);
    const apiError = typeof body?.error === "string" ? body.error.trim() : "";
    const lower = apiError.toLowerCase();
    if (status === 409 && lower.includes("at least one")) {
      return "必須保留至少一種登入方式，無法解除最後一個連結。";
    }
    if (status === 409) {
      return "此第三方帳號已綁定其他 Fin Tank 帳號。";
    }
    if (status === 401) {
      return "驗證失敗，請確認密碼或重新驗證。";
    }
    if (status === 403 && lower === "step_up_required") {
      return "請先重新驗證身份後再連結第三方帳號。";
    }
    if (status === 429) {
      return "嘗試次數過多，請稍後再試。";
    }
    if (apiError) return apiError;
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return "操作失敗，請稍後再試。";
}
