import { useEffect, useRef, useState } from "react";
import { confirmEmailChange } from "@/shared/auth/sessionOpsApi";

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
          text: `信箱已成功變更為 ${res.email}，其他裝置已登出。`,
        });
        onConfirmed?.();
      })
      .catch(() => {
        setBanner({
          kind: "error",
          text: "信箱變更連結已失效、過期或信箱已被使用。",
        });
      });
  }, [onConfirmed]);

  return {
    emailChangeBanner: banner,
    dismissEmailChangeBanner: () => setBanner(null),
  };
}
