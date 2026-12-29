# ADR 143: 問帳 AI 強化（13 項唯讀工具、`chatReadDomains`、`verifiedTxIds` `?tx=` 白名單與快捷晶片）

**Date**: 2026-12-20  
**Status**: Accepted  

## Context

既有問帳助理（`POST /api/chat` 與 `AiStreamPractice`）僅涵蓋 8 項唯讀工具（收支月/年統計、年度投資進出、支出摘要、水箱餘額、單筆現金搜尋與共享帳本結算/明細），尚未能查詢個人持倉、年度配息、進行中貸款、退休 FIRE 進度與跨月淨資產歷史快照；同時空白狀態缺乏高覆蓋率常用提問入口，且回覆提及單筆日常流水時無法安全點選開啟站內 `/personal?tx=<id>` 修正抽屜（亦須防範 AI 幻覺編造交易識別碼或跨帳號洩漏）。

## Decision

1. **獨立後端唯讀領域聚合模組（`apps/web/functions/lib/chatReadDomains.ts`）** —
   - 既有 `chatReads.ts` 已近千行，將新增的 5 個唯讀工具處理器（`readPortfolioHoldings`、`readDividendYear`、`readLoans`、`readRetirementSummary`、`readNetWorthHistory`）抽出至 `#fn/chatReadDomains`，使 `CHAT_READ_TOOLS` 由 8 項擴充至 **13 項**。
   - 全部讀取僅採 authenticated session `userId`、零 D1 schema 遷移，並對陣列與字串施加安全上限（持倉 25 檔、配息標的 15 檔、貸款 20 筆、淨資產快照預設 12 / 上限 24 個月）及使用 `currency.js` 避免浮點誤差。
2. **伺服器端退休試算口徑對齊（不跨層匯入 `@/`）** —
   - 依循憲法原則 II，Cloudflare Pages Functions 嚴格禁止匯入前端 `apps/web/src/features/retirement-plan/*`。於 `chatReadDomains.ts` 透過 `#fn/personalDomain`、`#fn/mcp/*` 與 `#fn/sharedEquity` 重現資產池構成、台灣勞保（B 式與展延/減給）、勞退（個人專戶複利與年資）、國保（A/B 式與 15 年併計鎖 B）及三種目標模式（`living_expense` / `passive_income` / `final_asset` 含貸款還款期程與里程碑事件），消除模型自行算數學造成的飄移。
3. **複用標準報表查詢與嚴格唯讀保證** —
   - `get_dividend_year` 直接包裝 `#fn/mcp/dividendYearStats`（`getDividendYearStats`，保留已清倉標的歷史配息並區分現金／DRIP）；`get_net_worth_history` 直接包裝 `#fn/mcp/netWorthHistory`（`listNetWorthSnapshots`，嚴格 `SELECT`-only，絕不觸發快照補算寫入）。
   - `get_portfolio_holdings` 將個人 `positions`/`instruments` 與 `shared_books_equity_twd` 獨立並列，嚴格遵守產品邊界（不發明「投資水箱」）。
4. **單回合已驗證 `?tx=` Deep Link 白名單（`verifiedTxIds`）與帳號隔離** —
   - 後端僅對可透過日常流水抽屜編輯之現金流水（`find_personal_transaction` 結果與 `list_spend_calendar` `largest` 中滿足 `dest_funding_id === null && (!kind || kind === "cash")` 者）輸出 `id`，排除轉帳與投資事件。
   - 前端於 SSE preamble 抵達時從 `context` 解析並去重收集最多 30 筆 `verifiedTxIds` 附掛於該助理 `Turn`；`keepLatestContext` 裁剪舊回合大包 `context` JSON 送往後端時，**仍保留 `verifiedTxIds`** 於記憶體與 `sessionStorage`（重整或追問後歷史回覆連結持續有效）。
   - `parseVerifiedPersonalTxId` 無條件強制 `url.origin !== origin`（阻擋 `//evil.example/personal?tx=...` 協定相對 URL）並比對 `verifiedSet`：命中才渲染 `react-router-dom` `<Link to="/personal?tx=...">`（手機 `dock === "phone"` 點擊自動收合面板），未命中或非法協定降級為不可點 `<span data-unverified-tx-link="true">`。
   - `AiStreamPractice` 將 `{ key, turns }` 狀態耦合並以 `activeKeyRef` 與 `!busy && thread.key === storageKey` 閘門保護所有 `await` 後更新與 `sessionStorage` 寫入，確保切換帳號時對話與白名單零交叉洩漏。
5. **抽出快捷提問與純函式（`ChatQuickPrompts.tsx` ＋ `chatHelpers.ts`）與 Design Token 複用** —
   - 將純 `Turn`/SSE/URL/白名單函式與 6 枚常用提問常數（本月收支、淨資產與水箱、今年配息、投資持倉、貸款餘額、退休進度）移入 `chatHelpers.ts`，空白狀態元件獨立為 `ChatQuickPrompts.tsx`，維持 `AiStreamPractice` 僅 6 個 `useState`（符合 `<= 10` 上限）。
   - 介面完全沿用 `.ft-btn ft-btn--ghost` 與 `--ft-*` token，採 `flexWrap: "wrap"` 與 `minWidth: 0`（零硬編碼色票、零 Tailwind，375px 無水平溢位），並於有對話且非串流時顯示標題列「新對話」一鍵清除按鈕。

## Consequences

- **Positive**: 問帳一次涵蓋個人收支、水箱、投資持倉、年度配息、貸款、退休 FIRE 進度與跨月淨資產走勢，並打通「查帳 → 站內修正抽屜」安全閉環與手機單手操作體驗，且零 D1 schema 變更。
- **Negative**: 伺服器端在 `chatReadDomains.ts` 保留一份與 `apps/web/src/features/retirement-plan/lib/*` 對齊的退休試算邏輯，後續若變更台灣年金公式或退休投影目標算法，須同步調整前後端兩處並透過單元測試驗證零誤差。
