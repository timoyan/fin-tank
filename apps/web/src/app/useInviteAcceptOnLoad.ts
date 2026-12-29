import { useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { acceptLedgerInvite } from "@/features/manage-ledgers";
import { acceptPortfolioInvite } from "@/features/manage-portfolio-books";
import type { SyncScope } from "@/shared/sync/syncScope";

export function useInviteAcceptOnLoad(
  triggerSync: (scope?: SyncScope) => void,
) {
  const navigate = useNavigate();
  const location = useLocation();

  const inviteHandledRef = useRef(false);
  useEffect(() => {
    if (inviteHandledRef.current) return;
    const params = new URLSearchParams(location.search);
    const token = params.get("invite");
    if (!token) return;
    inviteHandledRef.current = true;
    (async () => {
      try {
        const res = await acceptLedgerInvite(token);
        params.delete("invite");
        const q = params.toString();
        navigate(
          { pathname: "/share", search: q ? `?${q}` : "" },
          { replace: true },
        );
        window.alert(
          res.already_member
            ? "你已是此共享帳本成員"
            : "已加入共享帳本，正在同步…",
        );
        triggerSync("all");
      } catch (e) {
        console.warn("Accept invite failed:", e);
        window.alert(
          e instanceof Error ? e.message : "接受邀請失敗，請確認連結是否有效",
        );
      }
    })();
  }, [triggerSync, navigate, location.search]);

  const bookInviteHandledRef = useRef(false);
  useEffect(() => {
    if (bookInviteHandledRef.current) return;
    const params = new URLSearchParams(location.search);
    const token = params.get("bookInvite");
    if (!token) return;
    bookInviteHandledRef.current = true;
    (async () => {
      try {
        const res = await acceptPortfolioInvite(token);
        params.delete("bookInvite");
        params.set("shareTab", "portfolio");
        if (res.book_id) params.set("book", res.book_id);
        const q = params.toString();
        navigate(
          { pathname: "/share", search: q ? `?${q}` : "" },
          { replace: true },
        );
        window.alert(
          res.already_member ? "你已是此投資簿成員" : "已加入投資簿，正在同步…",
        );
        triggerSync("all");
      } catch (e) {
        console.warn("Accept portfolio invite failed:", e);
        window.alert(
          e instanceof Error
            ? e.message
            : "接受投資簿邀請失敗，請確認連結是否有效",
        );
      }
    })();
  }, [triggerSync, navigate, location.search]);
}
