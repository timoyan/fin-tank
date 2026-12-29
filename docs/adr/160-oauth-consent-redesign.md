# ADR 160: OAuth 代理授權同意頁重設計與捲動架構修正

- **狀態**：已採用（2026-12-27）
- **對應 Spec**：[`specs/160-oauth-consent-redesign.md`](../../specs/160-oauth-consent-redesign.md)
- **分支**：`feat/160-oauth-consent-redesign`

## 背景

`apps/web/src/index.css` 為防止行動端鍵盤與主殼層橡皮筋捲動，將 `html, body, #root` 鎖定為 `position: fixed; height: 100dvh; overflow: hidden;`。獨立路由 `/oauth/authorize`（`AuthorizeConsentPage`）原本直接掛在 `#root` 下、無獨立捲動容器，且採 `max-width: 480px` 單欄與未限高核取清單；當使用者勾選「限縮為指定水箱」展開 15+ 個水箱時，底部「同意／拒絕」按鈕被裁切且完全無法捲動。此外，`GET /api/oauth/client` 僅回傳水箱 `name`，導致不同銀行下的同名「台幣活存」無法區分。

## 關鍵決策

1. **獨立捲動視口與防壓縮安全置中**：
   - 所有狀態（登入導回、缺參數錯誤、主同意頁）統一包在 `.oauth-consent-viewport`（`height: 100%; overflow-y: auto; -webkit-overflow-scrolling: touch; overscroll-behavior-y: contain;`）。
   - `.oauth-consent-sheet` 使用 `margin: auto 0` 與 `flex-shrink: 0`（而非 flex `justify-content: center`），避免內容溢出時頂部裁切，也避免 WebKit/Safari 因 `overflow: clip` 將 flex 子項高度壓縮至視口高度而再度鎖死捲動。
   - 不移除全域 `#root` 的 `overflow: hidden`，以維持主工作區行動端捲動隔離。
2. **Daily Desk 響應式單卡雙欄與窄螢幕 Sticky Footer**：
   - 於 `≥ 880px` 且存在可選資源時，單一暖紙卡片（`--ft-surface`、`1px solid --ft-border`、`12px` 圓角、無陰影）內部切換為雙欄（左：存取權限、右：資源存取範圍）；`< 880px` 或無可選資源時收合為單欄。
   - 窄螢幕（`≤ 879px`）底部操作列採 `position: sticky; bottom: 0;` 並加上 `padding-bottom: max(12px, env(safe-area-inset-bottom, 0px))`，確保「拒絕／同意」永不被 iOS Home Indicator 遮擋。
   - 全部改用 `--ft-*` token 與命名 `.oauth-consent-*` class，短圓角標籤（`4px`、無 `999px` 膠囊）、Noto Sans TC 字體與 `≥ 44px` 觸控高度。
3. **向後相容的水箱銀行／幣別投影與限高快選清單**：
   - `GET /api/oauth/client` 改以 `LEFT JOIN banks b ON b.user_id = f.user_id AND b.id = f.bank_id AND b.is_deleted = 0` 回傳選填 `bank_name` 與 `currency`（零 D1 migration，不依賴前端 Zustand store 暖機），並依 `COALESCE(b.name, ''), f.name` 排序。
   - `ConsentResourceSelector` 以限高捲動容器（`.oauth-consent-resource-list`）承載清單，提供 `全選`（對可見項目取聯集，不洗掉被篩選隱藏的已選項）、`清除` 與超過 6 筆時的即時篩選（比對名稱、銀行與幣別）。

## 取捨與後果

- **優點**：徹底根除 `/oauth/authorize` 捲動失效與按鈕不可達問題，桌機無需垂直長捲動即可同時檢視權限與資源限縮，同名水箱一目了然，且完全維持既有 OAuth 安全語意與測試無障礙名稱。
- **限制**：`GET /api/oauth/client` 多一次輕量 `LEFT JOIN banks`（同使用者索引範圍內，開銷可忽略）；歷史未綁定銀行的水箱 `bank_name` 為 `null`，前端優雅降級僅顯示名稱與幣別。
