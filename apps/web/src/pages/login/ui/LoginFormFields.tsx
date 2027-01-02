import { useTranslation } from "react-i18next";
import { EmailInput } from "@/shared/ui/EmailInput";
import { authFieldStyle } from "@/shared/ui/panelControlStyles";
import type { LoginFormValues, LoginMode } from "./useLoginForm";

type LoginFormFieldsProps = {
  mode: LoginMode;
  emailId: string;
  fields: LoginFormValues;
  needInvite: boolean;
  onChange: <K extends keyof LoginFormValues>(
    key: K,
    value: LoginFormValues[K],
  ) => void;
};

export function LoginFormFields({
  mode,
  emailId,
  fields,
  needInvite,
  onChange,
}: LoginFormFieldsProps) {
  const { t } = useTranslation("auth");

  return (
    <>
      {mode === "register" ? (
        <label style={{ fontSize: "0.75rem", color: "var(--ft-text-muted)" }}>
          {t("login.nicknameLabel")}
          <input
            type="text"
            autoComplete="nickname"
            required
            maxLength={32}
            value={fields.nickname}
            onChange={(e) => onChange("nickname", e.target.value)}
            placeholder={t("login.nicknamePlaceholder")}
            style={{ ...authFieldStyle, marginTop: 6 }}
          />
        </label>
      ) : null}

      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <label
          htmlFor={emailId}
          style={{ fontSize: "0.75rem", color: "var(--ft-text-muted)" }}
        >
          {t("login.emailLabel")}
        </label>
        <EmailInput
          id={emailId}
          autoComplete="email"
          required
          value={fields.email}
          onValueChange={(value) => onChange("email", value)}
          suggestMode={mode === "login" ? "at" : "always"}
          style={authFieldStyle}
        />
      </div>

      {mode !== "forgot" ? (
        <label style={{ fontSize: "0.75rem", color: "var(--ft-text-muted)" }}>
          {t("login.passwordLabel")}
          <input
            type="password"
            autoComplete={
              mode === "login" ? "current-password" : "new-password"
            }
            required
            minLength={8}
            value={fields.password}
            onChange={(e) => onChange("password", e.target.value)}
            style={{ ...authFieldStyle, marginTop: 6 }}
          />
        </label>
      ) : null}

      {mode === "register" && needInvite ? (
        <label style={{ fontSize: "0.75rem", color: "var(--ft-text-muted)" }}>
          {t("login.inviteLabel")}
          <input
            type="text"
            autoComplete="off"
            required
            value={fields.inviteToken}
            onChange={(e) => onChange("inviteToken", e.target.value)}
            placeholder={t("login.invitePlaceholder")}
            style={{
              ...authFieldStyle,
              marginTop: 6,
              fontFamily: "monospace",
            }}
          />
        </label>
      ) : null}
    </>
  );
}
