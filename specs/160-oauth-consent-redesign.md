# Living Spec 160: OAuth 代理授權同意頁重設計與捲動修正

## 1. Overview & Requirements

重設計獨立路由 `/oauth/authorize`（`AuthorizeConsentPage` 與 `ConsentResourceSelector`），修正固定視窗根節點下長清單無法捲動的問題，對齊 Fin Tank「The Daily Desk」視覺系統，並讓不同銀行下的同名個人水箱（如多個「台幣活存」）可直接辨識。

- **FR-001（獨立捲動視口）**：同意頁所有狀態（主同意頁、未登入轉導、缺參數錯誤）皆包於全高可捲動容器 `.oauth-consent-viewport`（`height: 100%; overflow-y: auto; -webkit-overflow-scrolling: touch; overscroll-behavior-y: contain;`），搭配 `.oauth-consent-sheet` 之 `flex-shrink: 0` 與 `margin: auto 0`，避免桌機／行動端與 WebKit 捲動失效或頂部裁切。
- **FR-002（可達操作列）**：底部 `.oauth-consent-footer` 顯示即時選取摘要（僅在實際存在個人水箱時顯示「不限水箱」）、錯誤提示與 `拒絕`／`同意` 按鈕（`min-height: 44px`）；`< 880px` 採 `position: sticky; bottom: 0;` 並含 `env(safe-area-inset-bottom)` 安全區內距。
- **FR-003（響應式版面）**：`≥ 880px` 且有可選資源時呈現單一暖紙卡片雙欄佈局（左：存取權限、右：資源存取範圍）；`< 880px` 或無可選資源時收合為單欄。
- **FR-004（頁首識別帶）**：明確呈現 Fin Tank 字標、`授權代理存取` 標題、登入帳號 Email、應用程式名稱、回呼主機與再次同意橫幅（`reconsent-banner`）。
- **FR-005（權限列一致性）**：5 項 scope 統一繁中描述、技術代碼顯示與短圓角狀態標籤（`4px`：`已授權`／`新請求`／`必選`）；`finance:read` 預設鎖定開啟，其餘選配 scope 預設不勾選，並維持既有核取方塊無障礙名稱。
- **FR-006（同名水箱辨識）**：`GET /api/oauth/client` 向後相容地回傳選填 `bank_name` 與 `currency`，使同名水箱可依銀行與幣別區分。
- **FR-007（限高清單與快選篩選）**：啟用限縮時清單置於限高捲動容器（`.oauth-consent-resource-list`），提供 `全選`（對可見項目取聯集，保留隱藏已選項）、`清除`、已選計數、超過 6 筆時顯示即時搜尋欄（比對名稱、銀行名稱與幣別），以及 0 筆選取警告。
- **FR-008（Daily Desk 視覺與觸控規範）**：全數使用 `--ft-*` token 與 `.oauth-consent-*` 命名樣式；零硬編碼色值、零 Tailwind utility、零靜止陰影、Noto Sans TC 字體、`≥ 44px` 互動列與按鈕高度、行動端防放大字級。
- **FR-009（既有 OAuth 安全語意）**：維持未登入暫存返回路徑導向登入、缺必要參數時顯示錯誤且不發 `GET /api/oauth/client`、再次同意預填 `resource_constraints`、送出期間鎖定重複點擊（`處理中…`）與既有 `POST /api/oauth/consent` payload。

## 2. Data Model

零 D1 schema 異動。僅擴充 `GET /api/oauth/client` 回傳之唯讀投影：

- `available_resources.funding_locations[]`：`{ id: string; name: string; kind: string; currency?: string | null; bank_name?: string | null }`
  - 來源：`funding_locations f LEFT JOIN banks b ON b.user_id = f.user_id AND b.id = f.bank_id AND b.is_deleted = 0 WHERE f.user_id = ? AND f.is_deleted = 0 ORDER BY COALESCE(b.name, '') COLLATE NOCASE, f.name COLLATE NOCASE`。
- `available_resources.shared_ledgers[]` 與 `GrantResourceConstraints`（`fundingIds`、`ledgerIds`）維持不變。

## 3. API & UI Contracts

- **Backend**：`GET /api/oauth/client?client_id=<id>`（`apps/web/functions/api/oauth/client.ts`）於 `available_resources.funding_locations` 新增選填 `currency` 與 `bank_name` 欄位，既有狀態碼與欄位完全相容。
- **Frontend**：
  - `apps/web/src/shared/oauth/oauthApi.ts`：擴充 `OAuthAvailableResources["funding_locations"]` 選填欄位。
  - `apps/web/src/pages/oauth/ui/AuthorizeConsentPage.tsx`：全高捲動殼層、響應式單卡雙欄、頁首摘要、權限列、anchored/sticky 操作列（3 `useState` + 1 `useActionState`）。
  - `apps/web/src/pages/oauth/ui/ConsentResourceSelector.tsx`：限高捲動資源清單、銀行／幣別顯示、`全選`／`清除`、超過 6 筆即時篩選（2 `useState`）。
  - `apps/web/src/index.css`：`.oauth-consent-*` 命名樣式。
- **Verification**：
  - `apps/web/src/pages/oauth/ui/AuthorizeConsentPage.test.tsx`（8 tests）
  - `apps/web/functions/api/oauth.api.test.ts`（4 tests）

## 4. Architecture & ADR Link

- 架構決策與取捨詳見 [ADR 160: OAuth 代理授權同意頁重設計與捲動架構修正](../docs/adr/160-oauth-consent-redesign.md)。
