import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  mapLocationForViewport,
  mapTxEditDeepLink,
  normalizeSearchForPath,
} from "@/shared/lib/urlPageUi";

/**
 * 正規化 search，並依窄／寬螢幕對應 /more/* 與 drawer。
 * 變更時一律 replace。
 */
export function useUrlPageUiSync(isMobile: boolean) {
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    const txMapped = mapTxEditDeepLink(location.pathname, location.search);
    const mapped = mapLocationForViewport(
      isMobile,
      txMapped.pathname,
      txMapped.search,
    );
    const nextSearch = normalizeSearchForPath(mapped.pathname, mapped.search);
    if (
      mapped.pathname === location.pathname &&
      nextSearch === location.search
    ) {
      return;
    }
    navigate(
      { pathname: mapped.pathname, search: nextSearch },
      { replace: true },
    );
  }, [isMobile, location.pathname, location.search, navigate]);
}
