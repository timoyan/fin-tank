import { useEffect } from "react";
import LedgerPanel from "./LedgerPanel";

interface MonthReportDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

/** 月度統計：原財務表降級為報表覆蓋層 */
export default function MonthReportDrawer({
  isOpen,
  onClose,
}: MonthReportDrawerProps) {
  // 與其他 Drawer 相同：開啟時鎖 body 捲動，關閉時恢復
  useEffect(() => {
    if (!isOpen) return;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, [isOpen]);

  if (!isOpen) return null;
  return <LedgerPanel variant="report" onClose={onClose} />;
}
