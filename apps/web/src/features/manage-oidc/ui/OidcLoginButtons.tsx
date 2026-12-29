import { ShieldCheck } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { OidcProviderSummary } from "@/shared/auth/authApi";
import { oidcStartUrl } from "@/shared/auth/oidcApi";
import { peekOAuthAuthorizeReturn } from "@/shared/oauth/oauthSession";

export type OidcLoginButtonsProps = {
  providers: OidcProviderSummary[];
  inviteToken?: string;
  disabled?: boolean;
};

export function OidcLoginButtons({
  providers,
  inviteToken,
  disabled = false,
}: OidcLoginButtonsProps) {
  const { t } = useTranslation("auth");
  if (!providers.length) {
    return null;
  }

  return (
    <div
      data-testid="oidc-login-buttons"
      style={{ display: "flex", flexDirection: "column", gap: "8px" }}
    >
      {providers.map((provider) => {
        return (
          <button
            key={provider.id}
            type="button"
            className="ft-btn"
            data-testid={`oidc-login-${provider.id}`}
            disabled={disabled}
            onClick={() => {
              const redirect = peekOAuthAuthorizeReturn() || "/";
              const href = oidcStartUrl(provider.id, {
                intent: "sign_in",
                inviteToken,
                redirect,
              });
              window.location.assign(href);
            }}
            style={{
              width: "100%",
              minHeight: 44,
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "8px",
              boxSizing: "border-box",
            }}
          >
            <ShieldCheck size={16} aria-hidden />
            <span>{t("login.oidcSignIn", { provider: provider.label })}</span>
          </button>
        );
      })}
    </div>
  );
}
