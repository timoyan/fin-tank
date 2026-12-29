import { useEffect } from "react";
import type { AuthUser } from "@/shared/auth/authApi";
import {
  consumeOAuthAuthorizeReturn,
  stashOAuthAuthorizeReturn,
} from "@/shared/oauth/oauthSession";

export function useOAuthAuthorizeReturn({
  user,
  authReady,
  onAuthenticated,
}: {
  user: AuthUser | null;
  authReady: boolean;
  onAuthenticated: (user: AuthUser) => Promise<void>;
}) {
  if (
    authReady &&
    !user &&
    typeof window !== "undefined" &&
    window.location.pathname === "/oauth/authorize"
  ) {
    stashOAuthAuthorizeReturn();
  }

  useEffect(() => {
    if (!authReady || !user || typeof window === "undefined") return;
    if (window.location.pathname === "/oauth/authorize") {
      consumeOAuthAuthorizeReturn();
      return;
    }
    const ret = consumeOAuthAuthorizeReturn();
    if (ret) {
      window.location.assign(ret);
    }
  }, [authReady, user]);

  const handleAuthenticated = async (next: AuthUser) => {
    await onAuthenticated(next);
    const ret = consumeOAuthAuthorizeReturn();
    if (ret) {
      window.location.assign(ret);
    }
  };

  return { handleAuthenticated };
}
