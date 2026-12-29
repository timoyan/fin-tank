import { CategoryGroupsPanel } from "./CategoryGroupsPanel";
import { CategoryManagerHeader } from "./CategoryManagerHeader";

interface CategoryManagerProps {
  /** 嵌在設定 drawer 時去掉外層玻璃面板與重複標題 */
  embedded?: boolean;
  /** 只渲染指定區塊（設定 tab 用）；tanks／all 不再掛水箱類型建立路徑 */
  section?: "all" | "tanks" | "categories";
}

export default function CategoryManager({
  embedded = false,
  section = "all",
}: CategoryManagerProps) {
  const showCategories = section === "all" || section === "categories";

  if (embedded && section === "categories") {
    return (
      <div className="categories-settings-shell">
        <CategoryGroupsPanel embedded />
      </div>
    );
  }

  return (
    <div
      className={embedded ? "settings-tab-stack" : "glass-panel"}
      style={
        embedded
          ? undefined
          : {
              padding: "1.5rem",
              display: "flex",
              flexDirection: "column",
              gap: "1.5rem",
            }
      }
    >
      <CategoryManagerHeader embedded={embedded} />

      {showCategories && <CategoryGroupsPanel embedded={embedded} />}
    </div>
  );
}
