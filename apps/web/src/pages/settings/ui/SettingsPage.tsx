import { SettingsPanel } from "@/widgets/settings-drawer";

/** 桌機 `/settings`：設定佔中間主區，項目清單留在這一頁。 */
export default function SettingsPage() {
  return <SettingsPanel variant="page" layout="list" />;
}
