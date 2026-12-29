# 讀模型現況：React Query ＋ API ＋ Sync invalidation

**狀態：** P0–P4、105–114 已落地（ladder 收束）  
**刷新：** 2026-10-03  
**關聯：** [adr/README.md](./adr/README.md)（090–114）、[store.md](./store.md)、[patterns.md](./patterns.md) §5.6–5.7、[roadmap.md](./roadmap.md)

---

## 1. 層職責（現況）

| 層 | 職責 |
|----|------|
| **專用 GET API** | 列表／統計／目錄的讀取真相（D1）— 按需加載 |
| **TanStack Query** | 讀取快取；寫入後／WS dirty 後 `invalidateQueries` → refetch |
| **WebSocket** | 輕量 dirty → **直接** `applySyncInvalidate`（109／110）；不為通知打 sync pull |
| **`/api/sync`** | 寫入協調（push＋LWW）；GET pull＝斷線／冷啟動／heal＋`invalidate[]`／watermark |
| **Zustand** | 寫入緩衝／UI 草稿／LWW overlay（`mergeLwwRows`），不是大包讀快取 |

**一句話：** Sync＝寫入協調＋稀有 heal；React Query＝讀取快取與重抓。

```ts
type SyncInvalidateDomain =
  | "funding" | "categories" | "transactions" | "stats"
  | "instruments" | "schedules" | "loans" | "billPayments"
  | "ledgers" | "portfolio";
```

QueryClient（`apps/web/src/app/main.tsx`）：`staleTime: Infinity`；`refetchOnWindowFocus`／`Reconnect` = false（重抓靠 sync／WS invalidate）。

---

## 2. 已落地讀 API（代表）

| 領域 | Endpoint（代表） | ADR |
|------|------------------|-----|
| 流水／水箱月明細 | `GET /api/transactions` | 090／098 |
| 月報／日曆／投資統計／近期／淨資產 | `GET /api/stats/*` | 091–095／097 |
| 個人 catalog | `GET /api/banks`／`funding`／`categories`／`tank-types`／`ledger-category-templates` | 100／107 |
| 個人 domain | `GET /api/instruments`／`positions`／`loans`／`schedules`／`bank-bill-payments` | 101 |
| 共享 | `GET /api/ledgers`／`…/expenses`／`…/categories`；`portfolio-books`／capital；members／participants | 102／105 |
| Merge | `useMerged*`＋`useMergedReadQuery`／`sharedRead/*` | 115／116 |

Personal keys：`["personal", …]`；shared：`["shared", …]`（`personal`-only settle 不 invalidate shared）。

---

## 3. 寫入與離線

1. UI → Zustand 樂觀 → `requestSyncOnWrite` → push → settle → domain `invalidate`
2. 共編／多裝置：WS dirty → `applySyncInvalidate`；斷線仍 poll／focus sync
3. 冷啟動：`personalReadsGate` 等首次 sync 再開 personal queries
4. 離線：RQ 可 persist `fin_tank_rq:<userId>`；寫入仍靠 store dirty＋push
5. **禁止**第二套平行財務 store

---

## 4. 已知缺口（非主線 blocker）

- 帳戶列水位仍本機；日後可選 tanks-list API
- 流水列表硬上限約 100；無限捲未做
- 現金 soft-delete tombstone 經 sync 傳播有限（096）
- Native 與 Web query key 對齊（不擋主線）

結構下一刀（sharing UI 殼等）→ [codebase-health.md](./codebase-health.md)，不是再開讀模型 mega-phase。

---

## 5. 明確不做

- 一次砍掉 Zustand 或一次改完所有 sync keys
- 無 list API 時停該實體 merge
- 單一 `dirty: true` 或每列 id 級 invalidation 當預設
- 恢復對帳單 OCR／語音記帳

遷移細節與各 phase ADR → [adr/README.md](./adr/README.md)；commit 史 → [CHANGELOG.md](../CHANGELOG.md)。
