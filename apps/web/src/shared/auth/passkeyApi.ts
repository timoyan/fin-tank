import type {
  AuthenticationResponseJSON,
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
  RegistrationResponseJSON,
} from "@simplewebauthn/browser";
import { HTTPError } from "ky";
import { api } from "@/shared/api/apiClient";
import { readHttpErrorJson } from "@/shared/api/apiErr";
import type { AuthUser } from "@/shared/auth/authApi";

export type PasskeyListItem = {
  id: string;
  name: string;
  device_type: string;
  backed_up: boolean;
  created_at: number;
  last_used_at: number | null;
};

export type PasskeyOptionsResponse<TOptions> = {
  challengeId: string;
  options: TOptions;
};

export async function requestPasskeyRegisterOptions(): Promise<
  PasskeyOptionsResponse<PublicKeyCredentialCreationOptionsJSON>
> {
  return api
    .post("auth/passkey/register/options", { json: {} })
    .json<PasskeyOptionsResponse<PublicKeyCredentialCreationOptionsJSON>>();
}

export async function verifyPasskeyRegister(
  challengeId: string,
  response: RegistrationResponseJSON,
  name?: string,
): Promise<PasskeyListItem> {
  const data = await api
    .post("auth/passkey/register/verify", {
      json: {
        challengeId,
        response,
        ...(name ? { name } : {}),
      },
    })
    .json<{ passkey: PasskeyListItem }>();
  return data.passkey;
}

export async function requestPasskeyLoginOptions(): Promise<
  PasskeyOptionsResponse<PublicKeyCredentialRequestOptionsJSON>
> {
  return api
    .post("auth/passkey/login/options", { json: {} })
    .json<PasskeyOptionsResponse<PublicKeyCredentialRequestOptionsJSON>>();
}

export async function verifyPasskeyLogin(
  challengeId: string,
  response: AuthenticationResponseJSON,
): Promise<AuthUser> {
  const data = await api
    .post("auth/passkey/login/verify", {
      json: { challengeId, response },
    })
    .json<{ user: AuthUser }>();
  return data.user;
}

export async function listPasskeys(): Promise<PasskeyListItem[]> {
  const data = await api
    .get("auth/passkeys")
    .json<{ passkeys: PasskeyListItem[] }>();
  return data.passkeys;
}

export async function deletePasskey(id: string): Promise<void> {
  await api.delete(`auth/passkeys/${encodeURIComponent(id)}`).json();
}

export function isPasskeyCancellationError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { name?: unknown; code?: unknown };
  return (
    e.name === "NotAllowedError" ||
    e.name === "AbortError" ||
    e.code === "ERROR_CEREMONY_ABORTED"
  );
}

export type PasskeyErrorMode = "register" | "login" | "delete" | "list";

export async function passkeyErrorMessage(
  err: unknown,
  mode: PasskeyErrorMode,
): Promise<string> {
  if (err && typeof err === "object") {
    const e = err as { name?: unknown; code?: unknown };
    if (
      e.name === "InvalidStateError" ||
      e.code === "ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED"
    ) {
      return "此裝置已經註冊過 Passkey";
    }
  }

  if (err instanceof HTTPError) {
    const status = err.response.status;
    if (status === 401) {
      return mode === "login"
        ? "Passkey 驗證失敗，請重試或改用 Email 密碼登入"
        : "登入狀態已失效，請重新登入";
    }
    if (status === 404 && mode === "delete") {
      return "找不到該 Passkey，可能已被刪除";
    }
    if (status === 409) {
      return "此 Passkey 已經註冊過了";
    }
    if (status === 429) {
      return "嘗試次數過多，請稍後再試";
    }
    if (status === 503) {
      return "此網域尚未設定 Passkey 服務";
    }
    const body = await readHttpErrorJson<{ error?: unknown }>(err);
    if (typeof body?.error === "string" && body.error.trim()) {
      return body.error;
    }
  }

  if (err instanceof TypeError) {
    return "無法連線到伺服器，請檢查網路";
  }

  if (mode === "register") return "新增 Passkey 失敗，請重試";
  if (mode === "login") return "Passkey 登入失敗，請重試";
  if (mode === "delete") return "刪除 Passkey 失敗，請重試";
  return "無法載入 Passkey 列表";
}
