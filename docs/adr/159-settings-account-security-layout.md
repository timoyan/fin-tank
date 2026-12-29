# ADR 159: 設定「帳戶」與「密碼與安全」頁面空間重整

**Status**: Accepted  
**Date**: 2026-12-27  
**Living Spec**: [specs/159-settings-account-security-layout.md](../../specs/159-settings-account-security-layout.md)

## Context

在桌機 `/settings`（`.settings-desk`）中：
1. 「密碼與安全」的 6 個管理區塊原本以 `maxWidth: 420–560px` 單欄垂直堆疊，且罕用表單（變更密碼、變更電子信箱）常駐展開，導致右側大片留白且使用者需捲動多屏才能操作 Passkey、裝置與安全活動紀錄。
2. 「帳戶」在桌機寬螢幕仍沿用手機端分段切換（`銀行｜其他`），隱藏其他水箱且銀行清單單欄拉長、卡片內距偏寬鬆。

## Decisions

1. **密碼與安全採桌機雙欄暖紙卡片（`≥ 960px`）＋憑證表單按需展開**
   - 抽出 `PasswordSecurityTab`（`widgets/settings-drawer/ui/PasswordSecurityTab.tsx`），於 `.settings-desk` 且 `≥ 960px` 採 `.settings-security-grid` 雙欄佈局（左欄：帳號與憑證摘要＋OIDC＋Passkey；右欄：裝置工作階段＋安全活動紀錄），窄於 `960px` 或側邊抽屜自動退回單欄。
   - 電子信箱與密碼改為預設收合摘要列，透過互斥狀態 `expandedCredential: "email" | "password" | null` 原地展開與取消（避免以 Modal 疊加 Step-Up Modal），同步縮短手機端捲動距離。
   - 右欄裝置清單與安全活動紀錄於桌機加區塊內捲動上限（`.settings-security-scroll-list`、`max-height: 260px`；`.settings-security-audit-scroll`、`max-height: 360px`）。
   - 7 個既有安全子元件新增向後相容的 `embedded?: boolean`（及 `onCancel`／`onSuccess`）prop，保留獨立元件單元測試完全相容。

2. **帳戶頁採桌機雙欄並排（`≥ 1024px`）＋窄螢幕分段保留**
   - `FundingManager` 接受 `allowSplitColumns?: boolean`（由桌機 `SettingsPanel` `layout="list"` 經 `AccountsSettingsTab` 傳入）並訂閱 `matchMedia("(min-width: 1024px)")`。
   - 寬螢幕同時渲染 `.funding-accounts-columns`（`minmax(0, 1.55fr) minmax(200px, 1fr)`）左「銀行」右「其他水箱」，各欄有獨立欄頭計數（`4px` 圓角對齊 `DESIGN.md` Short Radius Rule）、新增入口與獨立捲動區；跨欄共用單一 `activeFormSlot` 與未儲存放棄確認。
   - 跨越 `1024px` 寬窄切換時同步 `accountsSegment`、重設 `activeFormSlot(null)` 並清空 `dirtyCheckersRef`，避免 remount 後殘留舊閉包觸發幽靈未儲存確認。

3. **零後端／Schema 異動與視覺真源一致**
   - 全部佈局樣式以具名語意 class 寫於 `apps/web/src/index.css`，僅使用既有 `--ft-*` Token（無裸色碼、無陰影、無 Tailwind utility）。

## Consequences

- **正面**：1280×800 桌機首屏即可完整掃描密碼與安全全部 6 大區域，帳戶頁不需分段切換即可並排檢視與操作所有水箱；手機端憑證表單預設收合亦顯著減少捲動。
- **取捨**：跨 `1024px` 縮放視窗時進行中的帳戶表單會收合以維持狀態一致性；可接受且比幽靈未儲存確認更安全。
