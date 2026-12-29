import { FundingManager } from "@/features/manage-funding";

/** 設定「帳戶」tab：桌機寬頁並排雙欄，窄螢幕維持分段；各列表獨立捲動（外層不整頁捲） */
export function AccountsSettingsTab({
  embedded = false,
  allowSplitColumns = false,
}: {
  embedded?: boolean;
  allowSplitColumns?: boolean;
}) {
  if (!embedded) {
    return (
      <FundingManager embedded={false} allowSplitColumns={allowSplitColumns} />
    );
  }

  return (
    <div className="funding-accounts-shell">
      <FundingManager embedded allowSplitColumns={allowSplitColumns} />
    </div>
  );
}
