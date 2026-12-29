import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { formatSearch } from "@/shared/lib/urlPageUi";
import DashboardWorkspace from "@/widgets/dashboard-workspace";
import { TransactionComposeHost } from "@/widgets/transaction-list";

/** `/dashboard` page — overview workspace; record drawer mounts on first 記帳. */
export default function DashboardPage() {
  const [openNonce, setOpenNonce] = useState(0);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get("action") !== "record") return;
    setOpenNonce((n) => n + 1);
    params.delete("action");
    navigate(
      {
        pathname: location.pathname,
        search: formatSearch(params),
        hash: location.hash,
      },
      { replace: true },
    );
  }, [location.pathname, location.search, location.hash, navigate]);

  return (
    <>
      <DashboardWorkspace onRecord={() => setOpenNonce((n) => n + 1)} />
      {openNonce > 0 ? <TransactionComposeHost openNonce={openNonce} /> : null}
    </>
  );
}
