# 產品路線圖 (Roadmap)

產品完成／不做／下一步。行為細節 → [requirements.md](./requirements.md)；結構債 → [codebase-health.md](./codebase-health.md)；未完成可選項 → [task.md](./task.md)；測試 → [testing.md](./testing.md)；地圖 → [README.md](./README.md)。新功能走 Spec Kit（[specs/README.md](../specs/README.md)）；變更 → [CHANGELOG.md](../CHANGELOG.md)。

---

## 狀態總覽

| 主題 | 狀態 |
|------|------|
| Per-user 多租戶（session + `user_id`） | **已完成** |
| 共享帳本 L2（邀請共編） | **已完成** |
| 共享帳本 L3（分帳進個人總帳） | **不做** |
| 帳本內實付／分攤／結算（不進總帳） | **已有** |
| 手機 `MobileLayout`（M1–M6＋047 IA） | **已完成**；[mobile-ui.md](./mobile-ui.md) |
| 桌機工作區路由（左側欄＋獨立 `/settings` 頁） | **已完成** |
| 個人／共享 sync `scope` | **已完成** |
| 共享 WS（dirty→invalidate；斷線 fallback sync） | **已完成**（P1–P4＋109–111） |
| 共享投資簿（不扣水箱） | **已完成** |
| 個人貸款 | **已完成** |
| 個人退休試算與目標模式／介面簡化（124、125、173） | **已完成**；[124](../specs/124-retirement-plan.md)、[125](../specs/125-retirement-target-modes.md)、[173](../specs/173-retirement-simplification.md) |
| 雙儲蓄率追蹤（廣義／流動性儲蓄率，127） | **已完成**；[127](../specs/127-dual-savings-rate.md) |
| 淨資產時間軸走勢圖＋月度自動快照（142） | **已完成**；[142](../specs/142-net-worth-history.md) |
| 年度配息報表與股息月曆（137、141） | **已完成**；[141](../specs/141-annual-dividend-report.md) |
| 台股／美股／ETF／境內外基金市價一鍵同步（140、147、148） | **已完成**；[140](../specs/140-tw-stock-price-sync.md)、[147](../specs/147-us-stock-price-sync.md)、[148](../specs/148-official-fund-nav.md) |
| 站內「聊聊」AI 財務助理（口語查帳／收據圖片分析／草稿卡，135–163） | **已完成**；[ai-chat-walkthrough.md](./ai-chat-walkthrough.md) |
| OAuth 2.1 + MCP Server（資源限縮／授權同意頁／稽核日誌，130–160） | **已完成**；[156](../specs/156-agent-grant-hardening.md)、[160](../specs/160-oauth-consent-redesign.md) |
| Passkey / WebAuthn＋Google OIDC＋Step-Up 驗證（138、151–153） | **已完成**；[138](../specs/138-passkey-webauthn.md)、[152](../specs/152-authn-oidc.md) |
| 命令面板（`Cmd/Ctrl+K`）、CSV 匯出、PWA Shortcuts、可收合側欄（139、144、145、162） | **已完成**；[144](../specs/144-csv-export.md)、[145](../specs/145-command-palette.md) |
| 多國語言 i18n（`en`／`zh-TW`／`ja`／`ko`，16 namespaces × 4 語系雙層按需載入＋後端多語，164–169） | **已完成**；[164](../specs/164-i18n-foundation-auth-shell.md)–[169](../specs/169-i18n-ja-ko.md) |
| 共享收據（多圖／R2） | **已完成** |
| 讀模型 RQ＋專用 GET＋invalidate | **已完成**（P0–P4／105–114）；[react-query-read-model.md](./react-query-read-model.md) |
| 結構健康 067–073、115–119、126 | **已全數收斂**；詳見 [codebase-health.md](./codebase-health.md) |
| 工程測試加深（Workers A0–A4、E2E B0–B4＋`/retirement`） | **已完成**；[testing.md](./testing.md)、[task.md](./task.md) |
| Expo 原生客戶端（`apps/mobile`＋`/api/native`） | **已移除**（2026-12-16；手機端統一走 Web PWA / `MobileLayout`） |
| 桌機收支看板兩欄（085）／忘記密碼（086） | **已完成** |
| 前端 FSD | **已完成**；[fsd.md](./fsd.md) |
| 頁內 Web Speech／貼上草稿／`parse-expense` | **不做／已移除** |
| 銀行對帳單 OCR／解析 | **已移除**（2026-08-17） |
| 雲端 Whisper／收據 OCR／總帳附圖 | **延後**；見 [task.md](./task.md) |
| 家庭／共享日常總帳 | **未排程**（≠ L2 共享帳本） |

過渡：&lt;768px → 登入閘道＋[`MobileLayout`](../apps/web/src/widgets/mobile-shell/ui/MobileLayout.tsx)；≥768px → 左側欄（總覽／個人／共享〔帳本・投資〕／排程／退休＋獨立設定頁 `/settings`）。

---

## Sync 節奏（現況摘要）

| 範圍 | 觸發 | 說明 |
|------|------|------|
| **個人** | 寫入 debounce（`all`）／focus・可見（`personal`）／開機・上線・手動（`all`） | 事件驅動 |
| **共享** | 進 `/share` heal；WS 健康時不 poll；dirty → 直接 invalidate（109）；斷線仍 poll／focus | 見 [react-query-read-model.md](./react-query-read-model.md) |
| **API** | `GET`／`POST` `/api/sync?scope=personal\|ledgers\|all` | pull＝heal／invalidate；寫入仍 push＋LWW |
| **Watermark** | `scope=ledgers` 不推進個人 `last_sync_time`；domain `versions`（114） | 細節 [store.md](./store.md) |

---

## 共享帳本：為何不做 L3

| 程度 | 意思 | 狀態 |
|------|------|------|
| L1 | 一人帳本；`payer` 字串 | 已有 |
| L2 | 多 `user_id` 共編同一 ledger | **已完成** |
| L2.5 | 帳本內實付／分攤／結算（不進總帳） | **已有** |
| L3 | 拆帳後寫入各人個人總帳／水箱 | **不做** |

個人總帳才有各自科目／水箱；共享＝對帳／共識。成員若需入個人帳自行補記。關閉帳本取代「結算進總帳」。

邀請：高熵 token、有期限、可撤銷、接受後失效；寫入只認 membership。未註冊分攤對象＝`ledger_participants`（無登入權）。

共享投資簿：獨立 `portfolio_*`；**不**扣個人水箱。

---

## 更之後／未排程

- **家庭／共享日常總帳**（跨帳本／共用日常水箱）— 不是 L2、也不是共享投資簿
- **管理後台**
- 收據 OCR、日常總帳附圖 → [task.md](./task.md)

### 明確不做

- 每用戶獨立 D1（維持單一 D1 + `user_id`）
- L3 分帳結算進總帳
- 結算進總帳（改關閉／reopen）
- 對帳單 OCR／語音記帳草稿
- Expo / React Native 原生客戶端（已移除；手機統一走 Web PWA）

---

## 相關入口

- Schema：`sql/schema.sql`；API：`apps/web/functions/api/`；前端：`apps/web/src/`
- [store.md](./store.md) · [react-query-read-model.md](./react-query-read-model.md) · [fsd.md](./fsd.md) · [mobile-ui.md](./mobile-ui.md)
- [adr/README.md](./adr/README.md) · [specs/README.md](../specs/README.md)
