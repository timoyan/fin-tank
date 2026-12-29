# 新人導讀（從這裡開始）

目標：約 **60 分鐘**建立心智模型，能跑起本地、知道該改哪一層。細節以連結為準，本頁不重複手冊。

完整文件地圖：[README.md](./README.md)。

---

## 1. 產品一句話

**fin-tank**＝本機優先的個人財務水箱＋交易流水；另有**獨立**的共享帳本／共享投資簿（不進個人總帳、不扣水箱）。

| 概念 | 是什麼 | 不是 |
|------|--------|------|
| **水箱** | 有餘額的資金位置（現金／信用卡等） | 共享帳本、投資簿 |
| **交易流水** | 個人總帳 `Transaction`；水位／月統計由此投影 | `LedgerExpense` |
| **共享帳本** | 多人對帳／分攤（L2）；關閉帳本 ≠ 結算進總帳 | 個人日常總帳 |
| **共享投資簿** | 共編資本／持倉；**不**扣個人水箱 | 個人持倉（買賣會扣水箱） |

用語表：[glossary.md](./glossary.md)。行為細節：[requirements.md](./requirements.md)。完成／不做：[roadmap.md](./roadmap.md)。

---

## 2. 畫面地圖

| 路由 | 幹嘛 |
|------|------|
| `/dashboard` | 總覽：淨資產、本月、記帳、近期流水、共享捷徑 |
| `/personal` | 水箱｜貸款＋個人持倉｜流水 |
| `/share` | 共享帳本｜共享投資簿（列表→明細） |
| `/schedule` | 排程規則（手機在「更多」） |
| `/retirement` | 個人退休試算與養老規劃（手機在「更多」） |
| `/settings` | 設定（帳戶／密碼／科目／已關閉共享帳本／邀請／代理授權／資料；手機在「更多」） |

≥768px：左側導覽（總覽／個人／共享〔帳本・投資〕／排程／退休＋側欄上方獨立 `/settings` 頁；匯率表於側欄底部抽屜開啟）。&lt;768px：[`MobileLayout`](../apps/web/src/widgets/mobile-shell/ui/MobileLayout.tsx) 底欄。UI 規範：[mobile-ui.md](./mobile-ui.md)。

---

## 3. 資料流（必懂）

三條路：**讀**、**寫**、**別人改了／對齊**。Zustand 不是讀快取；RQ 才是。

### 總覽

```mermaid
flowchart TB
  subgraph writePath [寫入]
    UI1[UI] --> Store[Zustand 樂觀／dirty]
    Store -->|debounce| Push["POST /api/sync push"]
    Push --> D1[(D1)]
    Push -->|settle domains| Inv1[applySyncInvalidate]
    Inv1 --> RQ[TanStack Query]
  end
  subgraph readPath [讀取]
    UI2[UI] --> RQ
    RQ -->|cache miss 或 invalidated| GetAPI["GET /api/transactions stats catalog ledgers ..."]
    GetAPI --> D1
  end
  subgraph notifyPath [遠端變更]
    D1 -->|寫入成功 fan-out| WS[UserPresence WS dirty]
    WS -->|debounce| Inv2[applySyncInvalidate]
    Inv2 --> RQ
  end
  subgraph healPath [稀有對齊]
    Boot[冷啟動／上線／強制重抓／斷線 fallback／share heal] --> Pull["GET /api/sync"]
    Pull -->|invalidate 加可選 data| Inv3[applySyncInvalidate]
    Inv3 --> RQ
  end
```

### 讀：畫面要資料時

1. Hook（如 `useMerged*`／stats query）訂閱 RQ key，例如 `["personal","transactions",…]`、`["shared","ledgers",…]`。
2. Cache 命中且未 invalidate → **不打網路**（`staleTime: Infinity`；不靠 focus 自動 refetch）。
3. 未載入或剛被 invalidate → 打**專用讀 API**（不是 sync），例如：
   - 列表：`GET /api/transactions`、`/api/funding`、`/api/banks`、`/api/ledgers`、…
   - 統計：`GET /api/stats/year`、`/calendar`、`/recent`、`/net-worth`、…
4. 回傳列與 Zustand overlay 做 LWW merge（`mergeLwwRows`）後給 UI——store 裡可能有尚未 push 成功的樂觀列。

### 寫：使用者改資料時

1. UI 呼叫 store action → 本機立刻變（樂觀）。
2. `requestSyncOnWrite` debounce（約 500ms）→ `triggerSync`。
3. **POST** `/api/sync?scope=…`：把 dirty 列 LWW upsert 進 D1。
4. WS 健康時多半 **skipPull**（不 GET sync）；settle 後依 outbound 領域呼叫 `applySyncInvalidate` → RQ 重抓對應專用 GET。
5. 伺服器可再 fan-out WS dirty 給其他裝置（見下）。

### 別人改了：WebSocket dirty

1. 他機／他成員寫入成功 → `UserPresence` 推 `personal_dirty`／`ledger_dirty`／`portfolio_dirty`（帶 domains）。
2. 本機 debounce → **直接** `applySyncInvalidate` → RQ refetch 專用 GET。
3. **不為通知**再打 sync GET。斷線時才退回 poll／focus 的 sync（heal）。

### 稀有 heal：何時才 GET `/api/sync`

| 時機 | 做什麼 |
|------|--------|
| 冷啟動／剛上線／手動同步／強制本機重抓 | `GET`（常 `scope=all`）對齊＋`invalidate[]` |
| 進 `/share` once heal | `GET scope=ledgers`（WS 健康時不重複） |
| WS 斷線／不健康 | poll 或 focus 才 `GET` 當 fallback |
| 日常寫入（WS 健康） | 只 POST，**不** GET |
| 收到 WS dirty | 只 invalidate RQ，**不** GET sync |

GET sync 回傳重點是 `invalidate: SyncInvalidateDomain[]`（可加 `versions` watermark）；客戶端映射到 query key 後 refetch。實體大包 dump 已縮到最小／heal 用。

Domain 例子：`transactions`／`stats`／`funding`／`ledgers`／`portfolio`… → 見 [`syncInvalidate.ts`](../apps/web/src/shared/sync/syncInvalidate.ts)。

現況細節：[react-query-read-model.md](./react-query-read-model.md)、[store.md](./store.md) §3.3。

---

## 4. 倉庫地圖

| 路徑 | 角色 |
|------|------|
| `apps/web` | SPA（Vite）＋ Pages Functions（`functions/api`） |
| `apps/presence` | `UserPresence` Durable Object（WS） |
| `apps/mail` | 寄信 Worker（`send_email`） |
| `apps/cron` | 月度淨資產快照排程 Worker（`crons`） |
| `sql/` | D1 schema |
| `specs/` | 壓平 living specs（[索引](../specs/README.md)） |
| `docs/adr/` | 決策庫（[索引](./adr/README.md)） |

前端 FSD（`app`／`pages`／`widgets`／`features`／`entities`／`shared`）：[fsd.md](./fsd.md)。  
Import：`@/` → `apps/web/src/`；`#fn/` → `apps/web/functions/lib/`。

---

## 5. 建議閱讀順序（約 60 分鐘）

| 順序 | 讀什麼 | 為何 |
|------|--------|------|
| 1 | 本頁 | 地圖 |
| 2 | [glossary.md](./glossary.md) | 用語不撞車 |
| 3 | [requirements.md](./requirements.md) §1–2 | 行為與路由 |
| 4 | [store.md](./store.md)＋[react-query-read-model.md](./react-query-read-model.md) | 讀寫邊界 |
| 5 | [fsd.md](./fsd.md) | 檔案該放哪 |
| 6 | 根 [README.md](../README.md)「快速開始」 | 跑起來 |

**先不要讀：** `docs/adr` 全文、`specs` 全文、`CHANGELOG` 全文。需要時再查索引。

---

## 6. 本機跑起來（摘要）

細節與踩坑見根 [README.md](../README.md)。順序不可反：

```bash
npx yarn install
npx yarn db:local:reset          # 或 db:local:smoke:reset 含 demo 帳
npx yarn dev:presence            # 終端 1，先就緒
npx yarn dev                     # 終端 2 → http://127.0.0.1:8788
```

Demo 帳（smoke seed 後）：`test@example.com`／`password123`。  
**不要**只開 Vite `:5173`（沒有 `/api`）。

---

## 7. 第一個改動怎麼開

1. 產品／結構方向：看 [roadmap.md](./roadmap.md)、[codebase-health.md](./codebase-health.md)（下一刀）。
2. **新功能只走 Spec Kit**：`specify → clarify → plan → tasks → analyze → implement` → review → `converge`。見 [`.agents/AGENTS.md`](../.agents/AGENTS.md)。
3. 小修／文件：直接改；commit 前過 format／typecheck／related tests（見 `.cursor/rules/commit-checks.mdc`）。
4. 共享相關：先讀 067／119 living spec；**不要**再複製一套 invite／Members 樹。

Agent 日常規則：[`.agents/AGENTS.md`](../.agents/AGENTS.md)。模式速查：[patterns.md](./patterns.md)。測試：[testing.md](./testing.md)。
