import { useEffect, useRef, useState } from "react";
import { confirmEmailChange } from "@/shared/auth/sessionOpsApi";
import { i18n } from "@/shared/i18n";

export type EmailChangeBanner = {
  kind: "status" | "error";
  text: string;
};

export function useEmailChangeConfirmOnLoad(onConfirmed?: () => void) {
  const ranRef = useRef(false);
  const [banner, setBanner] = useState<EmailChangeBanner | null>(null);

  useEffect(() => {
    if (ranRef.current || typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const token = params.get("emailChangeToken");
    if (!token) return;

    ranRef.current = true;
    params.delete("emailChangeToken");
    const nextSearch = params.toString();
    const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ""}${window.location.hash}`;
    window.history.replaceState({}, "", nextUrl);

    void confirmEmailChange(token)
      .then((res) => {
        setBanner({
          kind: "status",
          text: i18n.t("emailChange.success", {
            ns: "common",
            email: res.email,
          }),
        });
        onConfirmed?.();
      })
      .catch(() => {
        setBanner({
          kind: "error",
          text: i18n.t("emailChange.error", { ns: "common" }),
        });
      });
  }, [onConfirmed]);

  return {
    emailChangeBanner: banner,
    dismissEmailChangeBanner: () => setBanner(null),
  };
}
