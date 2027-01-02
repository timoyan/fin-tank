import { HTTPError } from "ky";
import type React from "react";
import {
  startTransition,
  useActionState,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  type AuthUser,
  authErrorMessage,
  fetchRegisterConfig,
  forgotPasswordRequest,
  loginRequest,
  type RegisterConfig,
  registerRequest,
  resendVerificationRequest,
} from "@/shared/auth/authApi";
import { oidcCallbackErrorMessage } from "@/shared/auth/oidcApi";

export type LoginMode = "login" | "register" | "forgot";

type OidcBanner =
  | { kind: "status"; i18nKey: "login.oidcLinkRequired" }
  | { kind: "error"; text: string };

export type LoginFormValues = {
  email: string;
  nickname: string;
  password: string;
  inviteToken: string;
};

type ResendStatus = {
  state: "idle" | "pending" | "sent" | "failed";
  errorKind: "fail" | "rate";
};

function readRegInviteFromUrl(): string {
  try {
    const q = new URLSearchParams(window.location.search);
    return (q.get("reg_invite") || "").trim();
  } catch {
    return "";
  }
}

function readOidcBannerFromUrl(): OidcBanner | null {
  try {
    const q = new URLSearchParams(window.location.search);
    const err = (q.get("oidc_error") || "").trim();
    const oidc = q.get("oidc");
    if (err || oidc) {
      q.delete("oidc_error");
      q.delete("oidc");
      const nextSearch = q.toString();
      const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ""}${window.location.hash}`;
      window.history.replaceState({}, "", nextUrl);
    }
    if (err) {
      return { kind: "error", text: oidcCallbackErrorMessage(err) };
    }
    if (oidc === "link_required") {
      return {
        kind: "status",
        i18nKey: "login.oidcLinkRequired",
      };
    }
  } catch {
    // ignore URL errors
  }
  return null;
}

export function useLoginForm(onAuthenticated: (user: AuthUser) => void) {
  const [mode, setMode] = useState<LoginMode>("login");
  const [fields, setFields] = useState<LoginFormValues>(() => ({
    email: "",
    nickname: "",
    password: "",
    inviteToken: readRegInviteFromUrl(),
  }));
  const [regConfig, setRegConfig] = useState<RegisterConfig | null>(null);
  const [oidcBanner] = useState(readOidcBannerFromUrl);
  const [forgotSent, setForgotSent] = useState(false);
  const [resend, setResend] = useState<ResendStatus>({
    state: "idle",
    errorKind: "fail",
  });
  const resendTicket = useRef(0);

  const registerAllowed =
    !regConfig ||
    regConfig.mode === "open" ||
    regConfig.mode === "invite" ||
    regConfig.bootstrap_open;
  const registerClosed = regConfig?.mode === "closed";
  const needInvite = regConfig?.mode === "invite" && !regConfig.bootstrap_open;

  const [error, dispatch, isPending] = useActionState(
    async (_prevError: string | null, intent: "submit" | "reset") => {
      if (intent === "reset") return null;
      try {
        if (mode === "forgot") {
          await forgotPasswordRequest(fields.email);
          setForgotSent(true);
          return null;
        }
        const user =
          mode === "login"
            ? await loginRequest(fields.email, fields.password)
            : await registerRequest(
                fields.email,
                fields.password,
                fields.nickname,
                needInvite || fields.inviteToken.trim()
                  ? fields.inviteToken.trim()
                  : undefined,
              );
        onAuthenticated(user);
        return null;
      } catch (err) {
        if (
          err instanceof Error &&
          err.message.startsWith("REGISTER_SUCCESS:")
        ) {
          const msg = err.message.replace("REGISTER_SUCCESS:", "");
          setMode("login");
          return msg;
        }
        return await authErrorMessage(err, mode);
      }
    },
    null,
  );

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const cfg = await fetchRegisterConfig();
      if (cancelled) return;
      setRegConfig(cfg);
      const fromUrl = readRegInviteFromUrl();
      if (fromUrl && cfg.mode === "invite") {
        setMode("register");
        setFields((prev) => ({ ...prev, inviteToken: fromUrl }));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const updateField = <K extends keyof LoginFormValues>(
    key: K,
    value: LoginFormValues[K],
  ) => {
    setFields((prev) => ({ ...prev, [key]: value }));
  };

  const resetError = () => {
    startTransition(() => {
      dispatch("reset");
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (resend.state !== "pending") {
      setResend((prev) => ({ ...prev, state: "idle" }));
    }
    startTransition(() => {
      dispatch("submit");
    });
  };

  const resetForm = () => {
    setFields((prev) => ({
      ...prev,
      email: "",
      nickname: "",
      password: "",
    }));
    setForgotSent(false);
    resendTicket.current += 1;
    setResend((prev) => ({ ...prev, state: "idle" }));
    resetError();
  };

  const openForgotMode = () => {
    setMode("forgot");
    setForgotSent(false);
    resendTicket.current += 1;
    setResend((prev) => ({ ...prev, state: "idle" }));
    resetError();
  };

  const backToLoginFromForgot = () => {
    setMode("login");
    setForgotSent(false);
    resetError();
  };

  const toggleAuthMode = () => {
    setMode((prev) => (prev === "register" ? "login" : "register"));
    resetForm();
  };

  const sendVerificationAgain = () => {
    const address = fields.email.trim();
    if (!address || resend.state === "pending") return;
    const ticket = resendTicket.current + 1;
    resendTicket.current = ticket;
    setResend((prev) => ({ ...prev, state: "pending" }));
    resetError();
    void (async () => {
      try {
        await resendVerificationRequest(address);
        if (resendTicket.current !== ticket) return;
        setResend((prev) => ({ ...prev, state: "sent" }));
      } catch (err) {
        if (resendTicket.current !== ticket) return;
        setResend({
          state: "failed",
          errorKind:
            err instanceof HTTPError && err.response.status === 429
              ? "rate"
              : "fail",
        });
      }
    })();
  };

  return {
    mode,
    fields,
    updateField,
    regConfig,
    oidcBanner,
    forgotSent,
    resendState: resend.state,
    resendErrorKind: resend.errorKind,
    error,
    isPending,
    registerAllowed,
    registerClosed,
    needInvite,
    handleSubmit,
    openForgotMode,
    backToLoginFromForgot,
    toggleAuthMode,
    switchToLogin: () => {
      setMode("login");
      resetForm();
    },
    sendVerificationAgain,
  };
}
