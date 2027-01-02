import { useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { i18n } from "@/shared/i18n";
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
        const { acceptLedgerInvite } = await import(
          "@/features/manage-ledgers"
        );
        const res = await acceptLedgerInvite(token);
        params.delete("invite");
        const q = params.toString();
        navigate(
          { pathname: "/share", search: q ? `?${q}` : "" },
          { replace: true },
        );
        window.alert(
          res.already_member
            ? i18n.t("common:inviteAccept.ledgerAlreadyMember")
            : i18n.t("common:inviteAccept.ledgerJoined"),
        );
        triggerSync("all");
      } catch (e) {
        console.warn("Accept invite failed:", e);
        window.alert(
          e instanceof Error
            ? e.message
            : i18n.t("common:inviteAccept.ledgerFailed"),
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
        const { acceptPortfolioInvite } = await import(
          "@/features/manage-portfolio-books"
        );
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
          res.already_member
            ? i18n.t("common:inviteAccept.bookAlreadyMember")
            : i18n.t("common:inviteAccept.bookJoined"),
        );
        triggerSync("all");
      } catch (e) {
        console.warn("Accept portfolio invite failed:", e);
        window.alert(
          e instanceof Error
            ? e.message
            : i18n.t("common:inviteAccept.bookFailed"),
        );
      }
    })();
  }, [triggerSync, navigate, location.search]);
}
