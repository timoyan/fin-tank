# Living Spec 159: 設定「帳戶」與「密碼與安全」頁面空間重整

**Status**: Implemented & Converged (2026-12-27)  
**ADR**: [docs/adr/159-settings-account-security-layout.md](../docs/adr/159-settings-account-security-layout.md)

## 1. Overview & Requirements

重設計「設定 → 密碼與安全」與「設定 → 帳戶」兩個分頁的版面配置與資訊密度，解決桌機右側大面積留白與反覆長距離捲動的問題，同時維持手機／窄螢幕觸控與防縮放規範（零後端 API、零 D1 schema 變更）。

- **密碼與安全（`PasswordSecurityTab`）**：
  - 桌機寬頁（`.settings-desk` 且 `≥ 960px`）以雙欄暖紙卡片呈現：左欄為「帳號與憑證摘要（電子信箱＋密碼狀態）」→「第三方登入（OIDC）」→「Passkey」；右欄為「裝置與登入工作階段」→「安全活動紀錄」。窄於 `960px` 或側邊抽屜自動退回單欄。
  - 移除各子區塊 `420px–560px` 固定窄寬與外層頂部邊框，統一收容於 `.settings-security-card`。
  - 電子信箱變更與密碼變更／新增改為預設收合摘要列，點擊原地展開表單（互斥 `expandedCredential`），支援「取消」收合與完成後狀態提示，保留既有驗證與 Step-Up 步進驗證流程；無密碼（OIDC）帳號顯示「尚未設定密碼／設定密碼」，完成後立即切換為「已設定密碼／變更密碼」。
  - 右欄裝置清單（`max-height: 260px`）與安全活動紀錄（`max-height: 360px`）在桌機具區塊內獨立捲動上限。
- **帳戶（`AccountsSettingsTab` / `FundingManager`）**：
  - 桌機寬頁（`allowSplitColumns && ≥ 1024px`）改為 `.funding-accounts-columns`（`minmax(0, 1.55fr) minmax(200px, 1fr)`）左右並排同時顯示「銀行（含旗下帳號／信用卡）」與「其他水箱（身上現金／自訂水箱）」，各自有欄頭計數、新增入口與獨立列表捲動。
  - 窄於 `1024px` 或非桌機頁維持既有「銀行｜其他」分段切換與獨立捲動。
  - 兩欄共用單一 `activeFormSlot` 與未儲存放棄確認；跨越 `1024px` 切換時同步 `accountsSegment`、重設 `activeFormSlot(null)` 並清空 `dirtyCheckersRef`。
  - 銀行與其他水箱清單套用緊湊 `.funding-card` 與細分隔子列，保留「編輯」與「⋯」溢出選單語意。
- **視覺與行動端**：嚴格沿用「The Daily Desk」既有 `--ft-*` Token 與 `apps/web/src/index.css` 具名 class（無裸色碼、無陰影、無 Tailwind utility）；`< 768px` 維持 `--ft-control-h`／`--ft-touch-min` 觸控高度、16px 輸入防縮放與零水平溢出。

## 2. Data Model

無任何後端 D1、API payload、Zustand store 或 localStorage schema 異動。僅包含前端局部 UI 狀態：
- `PasswordSecurityTab`：`hasPassword: boolean | null`、`expandedCredential: "email" | "password" | null`、`credentialNotice: string | null`。
- `FundingManager`：`isWideDesktop: boolean`（`matchMedia("(min-width: 1024px)")`）、`accountsSegment: "banks" | "other"`、`activeFormSlot: "bank" | "child" | "other" | null`。

## 3. UI & Component Contracts

- **Widget**：
  - `apps/web/src/widgets/settings-drawer/ui/PasswordSecurityTab.tsx`（含單元測試 `PasswordSecurityTab.test.tsx`）
  - `apps/web/src/widgets/settings-drawer/ui/AccountsSettingsTab.tsx`（傳遞 `allowSplitColumns`）
  - `apps/web/src/widgets/settings-drawer/ui/SettingsDrawer.tsx`（桌機 `isList` 傳遞 `allowSplitColumns` 並掛載 `PasswordSecurityTab`）
- **Features**：
  - `ChangePasswordForm`（`embedded?`, `onCancel?`, `onSuccess?`）
  - `AddPasswordSection`、`EmailChangeSection`（`embedded?`, `onCancel?`）
  - `OidcIdentitiesManager`、`PasskeyManager`、`SessionsManager`、`SecurityAuditLog`（`embedded?`）
  - `FundingManager`（`allowSplitColumns?`）、`BanksPanel`、`OtherFundingPanel`（緊湊 `.funding-card`）
- **CSS (`apps/web/src/index.css`)**：`.settings-security-grid`、`.settings-security-col`、`.settings-security-card`、`.settings-credential-item`、`.settings-credential-row`、`.settings-security-scroll-list`、`.settings-security-audit-scroll`、`.funding-accounts-columns`、`.funding-accounts-col`、`.funding-col-header`、`.funding-card`。

## 4. Architecture & ADR Link

完整決策脈絡與取捨見 [ADR 159](../docs/adr/159-settings-account-security-layout.md)。
