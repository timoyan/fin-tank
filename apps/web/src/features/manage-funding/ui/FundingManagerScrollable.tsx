import { FundingManager } from "./FundingManager";

/** 設定帳戶 tab：上／下區塊內列表自行捲動（對齊 mobile-ui） */
export function FundingManagerScrollable({
  embedded = false,
}: {
  embedded?: boolean;
}) {
  return (
    <div
      className={embedded ? "settings-tab-body--fill" : undefined}
      style={
        embedded
          ? {
              display: "flex",
              flexDirection: "column",
              minHeight: 0,
              flex: 1,
              overflow: "hidden",
            }
          : undefined
      }
    >
      <FundingManager embedded={embedded} />
    </div>
  );
}
