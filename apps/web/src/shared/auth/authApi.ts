import { HTTPError } from "ky";
import { api } from "@/shared/api/apiClient";
import { readHttpErrorJson } from "@/shared/api/apiErr";
import type { ThemePreset } from "@/shared/theme";
import {
  AuthChangePasswordBodySchema,
  AuthForgotPasswordBodySchema,
  AuthLoginBodySchema,
  AuthRegisterBodySchema,
  AuthResetPasswordBodySchema,
} from "@/shared/validation/schemas/auth";
import { safeParseSchema } from "@/shared/validation/schemas/parse";

export type AuthUser = {
  id: string;
  email: string;
  nickname: string;
  theme?: ThemePreset;
};

export class AuthValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AuthValidationError";
  }
}

export type OidcProviderSummary = {
  id: string;
  label: string;
};

export type RegisterConfig = {
  mode: "invite" | "closed" | "open";
  bootstrap_open: boolean;
  oidc_providers?: OidcProviderSummary[];
};

export type RegistrationInviteRow = {
  id: string;
  status: string;
  expires_at: number;
  used_by: string | null;
  used_at: number | null;
  created_at: number;
};

let prefetchedMePromise: Promise<AuthUser | null> | null = null;

async function fetchMeFromNetwork(): Promise<AuthUser | null> {
  try {
    const data = await api.get("auth/me").json<{ user: AuthUser }>();
    return data.user;
  } catch {
    return null;
  }
}

/**
 * Starts a single in-flight `auth/me` request early (e.g. alongside `initI18n()`).
 * The next `fetchMe()` call consumes and clears this promise; subsequent calls hit the network.
 */
export function prefetchMe(): Promise<AuthUser | null> {
  if (!prefetchedMePromise) {
    prefetchedMePromise = fetchMeFromNetwork();
  }
  return prefetchedMePromise;
}

export async function fetchMe(): Promise<AuthUser | null> {
  if (prefetchedMePromise) {
    const pending = prefetchedMePromise;
    prefetchedMePromise = null;
    return pending;
  }
  return fetchMeFromNetwork();
}

export async function updateThemePreference(
  theme: ThemePreset,
): Promise<AuthUser> {
  const data = await api
    .patch("auth/me", { json: { theme } })
    .json<{ user: AuthUser }>();
  return data.user;
}

export async function fetchRegisterConfig(): Promise<RegisterConfig> {
  try {
    return await api.get("auth/register-config").json<RegisterConfig>();
  } catch {
    return { mode: "open", bootstrap_open: false };
  }
}

export async function loginRequest(
  email: string,
  password: string,
): Promise<AuthUser> {
  const parsed = safeParseSchema(
    AuthLoginBodySchema,
    { email, password },
    "請輸入 Email 與密碼",
  );
  if (!parsed.ok) {
    throw new AuthValidationError(parsed.message);
  }
  const data = await api
    .post("auth/login", { json: parsed.data })
    .json<{ user: AuthUser }>();
  prefetchedMePromise = null;
  return data.user;
}

export async function registerRequest(
  email: string,
  password: string,
  nickname: string,
  inviteToken?: string,
): Promise<AuthUser> {
  const payload = {
    email,
    password,
    nickname,
    ...(inviteToken ? { invite_token: inviteToken } : {}),
  };
  const parsed = safeParseSchema(
    AuthRegisterBodySchema,
    payload,
    "註冊資料不完整或格式錯誤",
  );
  if (!parsed.ok) {
    throw new AuthValidationError(parsed.message);
  }
  const data = await api
    .post("auth/register", { json: parsed.data })
    .json<{ user: AuthUser; message?: string }>();
  if (data.message) {
    throw new Error(`REGISTER_SUCCESS:${data.message}`);
  }
  prefetchedMePromise = null;
  return data.user;
}

export async function forgotPasswordRequest(email: string): Promise<void> {
  const parsed = safeParseSchema(
    AuthForgotPasswordBodySchema,
    { email },
    "請輸入 Email",
  );
  if (!parsed.ok) {
    throw new AuthValidationError(parsed.message);
  }
  await api.post("auth/forgot-password", { json: parsed.data }).json();
}

export async function resetPasswordRequest(
  token: string,
  password: string,
): Promise<void> {
  const parsed = safeParseSchema(
    AuthResetPasswordBodySchema,
    { token, password },
    "請輸入新密碼",
  );
  if (!parsed.ok) {
    throw new AuthValidationError(parsed.message);
  }
  await api.post("auth/reset-password", { json: parsed.data }).json();
}

export async function changePasswordRequest(
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  const parsed = safeParseSchema(
    AuthChangePasswordBodySchema,
    { current_password: currentPassword, new_password: newPassword },
    "請輸入目前密碼與新密碼",
  );
  if (!parsed.ok) {
    throw new AuthValidationError(parsed.message);
  }
  await api.post("auth/change-password", { json: parsed.data }).json();
}

export async function verifyEmailRequest(token: string): Promise<void> {
  await api.post("auth/verify-email", { json: { token } }).json();
}

export async function resendVerificationRequest(email: string): Promise<void> {
  await api.post("auth/resend-verification", { json: { email } }).json();
}

export async function logoutRequest(): Promise<void> {
  prefetchedMePromise = null;
  try {
    await api.post("auth/logout").json();
  } catch {
    // still clear local
  }
}

export async function listRegistrationInvites(): Promise<
  RegistrationInviteRow[]
> {
  const data = await api
    .get("auth/registration-invites")
    .json<{ invites: RegistrationInviteRow[] }>();
  return data.invites || [];
}

export async function createRegistrationInvite(): Promise<{
  id: string;
  token: string;
  expires_at: number;
}> {
  return api
    .post("auth/registration-invites", { json: {} })
    .json<{ id: string; token: string; expires_at: number }>();
}

export async function revokeRegistrationInvite(
  inviteId: string,
): Promise<void> {
  await api
    .post(`auth/registration-invites/${encodeURIComponent(inviteId)}/revoke`, {
      json: {},
    })
    .json();
}

/** Map API / HTTP errors to user-facing Traditional Chinese messages. */
export async function authErrorMessage(
  err: unknown,
  mode: "login" | "register" | "forgot" | "reset" | "change",
): Promise<string> {
  if (err instanceof AuthValidationError) {
    return err.message;
  }
  if (err instanceof HTTPError) {
    const body = await readHttpErrorJson<{ error?: unknown }>(err);
    const apiError = typeof body?.error === "string" ? body.error.trim() : "";

    const status = err.response.status;
    const lower = apiError.toLowerCase();

    if (status === 401 || lower.includes("invalid email or password")) {
      return "帳號或密碼錯誤，請再試一次";
    }
    if (status === 429 || lower.includes("too many attempts")) {
      return "嘗試次數過多，請稍後再試";
    }
    if (status === 409 || lower.includes("already registered")) {
      return apiError === "email_unverified"
        ? "此 Email 已註冊但尚未驗證，請至信箱收取驗證信"
        : "此 Email 已經註冊，請改用登入";
    }
    if (status === 403 && apiError === "email_unverified") {
      return "此帳號尚未驗證信箱，請先收取驗證信";
    }
    if (lower.includes("registration is closed")) {
      return "目前未開放註冊";
    }
    if (
      lower.includes("invite invalid") ||
      lower.includes("already used") ||
      (status === 403 && mode === "register" && lower.includes("invite"))
    ) {
      return "邀請無效或已使用";
    }
    if (status === 403 && mode === "register") {
      return apiError.toLowerCase().includes("closed")
        ? "目前未開放註冊"
        : "邀請無效或已使用";
    }
    if (lower.includes("nickname required")) {
      return "請輸入暱稱";
    }
    if (lower.includes("nickname too long")) {
      return "暱稱最多 32 個字元";
    }
    if (lower.includes("at least 8")) {
      return "密碼至少需要 8 個字元";
    }
    if (lower.includes("current password is incorrect")) {
      return "目前密碼不正確";
    }
    if (lower.includes("must differ from the current")) {
      return "新密碼不能與目前密碼相同";
    }
    if (lower.includes("invalid or expired")) {
      return "連結無效或已過期，請重新申請";
    }
    if (lower.includes("valid email") || lower.includes("email required")) {
      return "請輸入有效的 Email";
    }
    if (lower.includes("email and password")) {
      return "請輸入 Email 與密碼";
    }
    if (apiError) return apiError;
    if (status === 400) {
      if (mode === "register") return "註冊資料不完整或格式錯誤";
      if (mode === "forgot") return "請輸入 Email";
      if (mode === "reset" || mode === "change")
        return "請檢查密碼是否符合規則";
      return "登入資料不完整";
    }
    if (status >= 500) return "伺服器暫時無法處理，請稍後再試";
    if (mode === "register") return "註冊失敗，請稍後再試";
    if (mode === "forgot") return "無法送出重設請求，請稍後再試";
    if (mode === "reset") return "無法重設密碼，請稍後再試";
    if (mode === "change") return "無法變更密碼，請稍後再試";
    return "登入失敗，請稍後再試";
  }

  if (err instanceof TypeError) {
    return "無法連線到伺服器，請確認網路或本機服務是否啟動";
  }

  if (err instanceof Error && err.message) {
    return err.message;
  }

  return mode === "register" ? "註冊失敗" : "登入失敗";
}
