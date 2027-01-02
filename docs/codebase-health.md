# 程式碼健康（結構審查）

**對象：** 要動共享／App 殼／肥 drawer／RQ merge 層前，先讀這份。  
**性質：** 路線與約束，**不是** Spec Kit feature、也不是逐條 checklist。  
**審查日：** 2026-12-20（刷新；原審查 2026-09-02）。  
**範圍：** `apps/web/src/` + `apps/web/functions/`（不含 `node_modules`／`styled-system`／歷史 spec）。預設行為正確；審的是結構會不會讓下一輪更貴。

落地實作時：**一次只開一刀 Spec Kit**（`specs/<nnn>-…`）。不要把本文整份變成一個 mega-spec，也不要從 Drawer 裡隨便抽檔。

---

## 結論

FSD 分層與單一 finance store 是對的。067–073、115–119 已把 App 殼、workspace、shared 讀、merge 工廠、tx workspace、sync rhythm helpers、sharing invite／Members 收斂落地；讀模型 RQ P0–P4／109–114 已落地。

產品不是「沒架構」，主幹 sharing 殼（Panel／Header／Members）與後端 API factory（invites／members／revoke）已完成三刀收斂。新的擴充點若要新增第三種共享容器，直接複用現有殼與 `#fn/sharing` 工廠即可。

**已處理結構收斂：** 本表追蹤的三輪架構整理皆已完成（見下表）；不再複製第三份產品樹。

---

## 下一刀（未開）

目前結構健康清單的排程切割已全數收斂；新產品功能請走 [roadmap.md](./roadmap.md) 與 Spec Kit。

2026-12-20 衛生整理已完成：
- 三個輔助 Worker（`apps/cron`、`apps/mail`、`apps/presence`）納入 root `typecheck`、`test:harness` 與 pre-commit `test:related`（`f3b102f`）。
- `AppContext` 下沉至 `shared/model/appContext.tsx`，自 `apps/web/.fallowrc.json` 移除 `features`/`widgets`/`pages` 對 `app` 的放行白名單，FSD 單向依賴閉環（`5858778`）。
- 問帳後端 `chatReads.ts`（`1,025 → 125L`）與 `chatReadDomains.ts`（`1,177 → 28L`）拆分為 `functions/lib/chatReads/` 與 `domains/` 子模組（`620f659`、`f6c1e6a`）。
- 移除無生產引用之 `dropTanksGate`、消除 7 處重複 `default`／具名別名並收斂 7 個主要 barrel 未用 re-export（`c63aabe`）。
- `BanksPanel.tsx` 表單狀態聚合（`10 → 3` 個 `useState`）並補齊 `BanksPanel.test.tsx`（`a673339`）。
- 清理根目錄 `package.json` 已無效／不匹配的 9 條手動 `resolutions`。

---

## 已合入（勿再開）

| 刀 | Spec／ADR／PR |
|----|----------------|
| Sharing kernel（paths／roles） | [067](../specs/067-sharing-kernel.md) |
| App 生命週期 hook | [068](../specs/068-app-lifecycle-hooks.md) |
| 瘦 workspace panels | [069](../specs/069-slim-workspace-panels.md) |
| 瘦 `LedgerExpenseForm` | [070](../specs/070-slim-ledger-expense-form.md) |
| 瘦 `PersonalPortfolioPanel` | [071](../specs/071-slim-personal-portfolio-panel.md) |
| 瘦 `DashboardWorkspace` | [072](../specs/072-slim-dashboard-workspace.md) |
| 瘦 `TransactionListPanel` | [073](../specs/073-slim-transaction-list-panel.md) |
| 拆 `sharedRead/*` | [115](../specs/115-split-shared-read-query.md) |
| `useMergedReadQuery`／`mergeLwwRows` | [116](../specs/116-merged-read-query.md) |
| 瘦 tx workspace | [117](../specs/117-slim-tx-workspace.md) |
| sync rhythm helpers | [118](../specs/118-sync-rhythm-extract.md) |
| Sharing 收斂第二刀 | [119](../specs/119-sharing-converge.md) |
| Sharing 收斂第三刀 | [126](../specs/126-sharing-shell-converge.md)（Drawer／Panel 殼＋members／revoke 工廠） |

---

## 1. Sharing 架構（三刀已完成收斂）

067 抽出 `shared/sharing`（paths／writeAccess／roles）；**119** 收斂 SPA invite／member／participant 客戶端、Members 編排控制器與後端 invites factory；**126** 完成剩餘外殼與端點收斂：

| 層級 | 共享帳本 | 共享投資簿 |
|------|----------|------------|
| API client／controller | `createSharingContainerApi` + `useShareMembersController` | 同左 |
| Panel／Header 殼 | `ShareBooksPanelShell` + `ShareDetailHeaderShell` | 同左（含已關閉篩選切換） |
| 後端端點工廠 | `createInviteHandlers`、`createMemberHandlers`、`createInviteRevokeHandler` | 同左（D1 表名仍分） |

下一個「共享 X」應直接複用 `@/shared/ui` 殼與 `119/126` 前後端工廠，不要再複製樹。

---

## 2. `App.tsx` 生命週期（068 已合入）

[`src/app/App.tsx`](../apps/web/src/app/App.tsx) 組裝殼、路由與四個生命週期 hook：`useSessionBootstrap`、`useClientSyncRhythm`、`useInviteAcceptOnLoad`、`useOAuthAuthorizeReturn`。

FSD 刻意不設 `processes`。**不要**恢復 `processes/` 目錄名。節奏純函式已抽至 `clientSyncRhythmHelpers`（118）— 勿改 watermark／WS invalidate／skipPull 語意。

---

## 3. 剩餘較厚檔案不是 page

Pages 大多很薄。069–073／117 後 panel／tx workspace 已瘦；`nativeHome.ts` 已隨 Expo 移除刪除（共享權益抽出至 `functions/lib/sharedEquity.ts`）。現存厚點：

| 檔 | 行數（約） | 問題 |
|----|------------|------|
| `shared/model/finance/portfolioBooks.ts` | ~601 | 純投影；Judo＝保持純，勿硬拆十檔 |
| `app/useClientSyncRhythm.ts` | ~371 | 節奏狀態機；helpers 已抽 |
| `widgets/transaction-list/…/useTransactionListWorkspace.ts` | ~168 | 117 後已瘦；勿為行數重拆 |
| `LedgerBooksDrawer`／`DashboardWorkspace` 等 | 已瘦 | 見 069–073 |

拆是為了**概念數**與改動半徑，不是過線。

---

## 4. Store 不是主戰場

[`financeActions.ts`](../apps/web/src/shared/model/finance/financeActions.ts) 已是薄 compose（spec 002）。**維持單一 Zustand**，不要拆第二個 store。細節見 [store.md](./store.md)。RQ＝讀快取；store＝寫緩衝／LWW overlay（見 [react-query-read-model.md](./react-query-read-model.md)）。

---

## 5. 後端

`apps/web/functions/api/sync.ts` 當編排器可接受。ledgers 與 portfolio-books 的 invites／members／revoke Pages Functions 已於 Sharing 第二／三刀（119、126）收斂至 `#fn/sharing` 工廠，僅保留各自容器資料表專屬的薄 CRUD 端點。

`QueryDef` 的 `any[]` 是邊界模糊、次優先。Sync POST `changes` 的 personal／ledgers key 清單以 `#fn/syncScope` 為準，SPA 鏡像＋parity 測防漂移（members／participants **刻意不在** push keys：server-authoritative）。

---

## 6. 小項（不開獨立 mega-spec）

`useActionState` 後續行為對，模型仍繞：`preventDefault`／`onClick` → `startTransition` → `dispatch`。再動這些檔時改用 `<form action>`／`formAction`。Login 的 `"submit" \| "reset"` 可用 `{ mode, error }`。

Inline `style={{` 海 vs Panda：碰檔再改；**不要**全庫搬家。

這些**不是**全庫 blocker。

---

## 健康的部分（不要為了審查重寫）

- FSD 依賴方向 + Fallow `autoDiscover` 有在擋 feature↔feature。
- Pages 薄；動詞 slice 命名清楚。
- 單一 store + `financeActions/*` 分領域。
- 對帳單 OCR／parse 已拆除。
- Sync scope、WS dirty→invalidate、RQ 讀模型是有意識的切分。
- 067–073／115–119 已落地。

**不要：** 拆多 store、恢復 `processes/`、平行 `features/mobile/**`、把純投影硬拆成十個檔、重寫 sync 語意、為整份審查開一個 mega-spec。

---

## 與其他文件

| 文件 | 關係 |
|------|------|
| 本檔 | **結構債路線**；下一刀從這裡挑，再開 Spec Kit |
| [fsd.md](./fsd.md) | 目錄與依賴規則 |
| [store.md](./store.md) | finance 模組職責 |
| [react-query-read-model.md](./react-query-read-model.md) | RQ 讀／store overlay **現況** |
| [roadmap.md](./roadmap.md) | 產品完成／不做；本檔不取代產品 backlog |
| [task.md](./task.md) | **僅未完成**可選待辦 |

---

## 檔案大小快照（生產碼 Top；約值）

供對照，不是待辦：

- `shared/model/finance/financeActions/personalPortfolio.ts`（薄編排器）~46L（已拆出 `personalPortfolio{Instruments,Trades,Edits,Rows}.ts`）
- `functions/lib/syncPush/personal.ts` ~824L
- `features/portfolio-actions/ui/PositionDetailDialog.tsx` ~771L
- `features/retirement-plan/ui/ParamsAndEventsSection.tsx`（已於 173 拆為 `RetirementCoreInputsCard`、`AdvancedAssumptionsSection`、`CashflowEventsSection` 並移除）
- `functions/lib/chatReads/domains/retirement.ts` ~734L
- `shared/model/finance/persistMerge.ts` ~676L
- `shared/model/finance/portfolioBooks.ts`（投影）~665L
- `functions/lib/chatReads.ts`（薄 barrel）~125L；`chatReadDomains.ts`（薄 barrel）~28L
