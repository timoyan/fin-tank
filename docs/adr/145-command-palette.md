# ADR 145: 全域命令面板（Cmd/Ctrl + K：純前端 FSD Slice、延遲掛載與 IME 防護）

**Date**: 2026-12-21  
**Status**: Accepted  

## Context

桌機版使用者在跨工作區（總覽、個人、共享帳本／投資簿、排程、退休、設定）跳轉、喚出記帳抽屜／問帳 AI／匯率表或搜尋近期個人日常流水時，需要依賴左側欄點擊或切頁捲動。為了維持精簡的依賴與架構邊界，此功能應以純前端方式落地，不新增 D1 資料表、後端 API 或第三方 UI 套件（如 `cmdk`）。

## Decision

1. **獨立 FSD feature slice + `React.lazy` 延遲掛載（零新依賴）** —
   - 新增 `apps/web/src/features/command-palette/`（`model/commands.ts`、`ui/CommandPalette.tsx`、`index.ts`），嚴格只依賴 `@/shared/*` 並透過 barrel 對外匯出 `CommandPalette`（平台快捷鍵標籤 helper `getCommandShortcutLabel`／`isMacPlatform` 抽離至 `apps/web/src/shared/lib/commandShortcut.ts` 以避免 `AppHeader` 靜態匯入與 `React.lazy` 產生 Vite `[INEFFECTIVE_DYNAMIC_IMPORT]` 警告）。
   - 由桌機殼層 `AuthenticatedShell` 以 `React.lazy` 載入，僅在第一次開啟（`hasOpenedPalette === true`）後才掛載，不增加首次進入登入後畫面的 JS bundle 體積。
2. **複用既有 URL／動作契約與顯式 React prop** —
   - 導覽（10 項）與「記一筆」（`/dashboard?action=record`）、「流水直達修正」（`/personal?tx=<encodeURIComponent(id)>`）全數複用既有路由契約；匯率表與同步直接呼叫 `useUiDrawer().openDrawer("rates")` 與 `useApp().triggerSync("all")`。
   - 問帳 AI 改以 `AiStreamPractice` 新增可選 prop `openRequestNonce?: number` 由父層 `AuthenticatedShell` 顯式觸發，避免全域 CustomEvent。
3. **本機個人流水即時搜尋（非空白查詢限定、上限 8 筆）** —
   - 查詢字串去除前後空白後為空時僅顯示「導覽」與「動作」群組，避免傾倒大量流水。
   - 非空時僅針對本機 `!is_deleted` 之個人日常流水（排除共享帳本支出／投資交易／貸款）比對摘要、科目名稱、水箱名稱、`YYYY-MM-DD` 日期與金額（不區分大小寫子字串），依 `date DESC, updated_at DESC` 排序並截斷為前 8 筆。
4. **全域快捷鍵與輸入法（IME）安全、實底設計系統 tokens** —
   - `AuthenticatedShell` 全域 `keydown` 監聽忽略 `e.isComposing` 並排除 `Alt`/`Shift` 組合鍵；`CommandPalette.tsx` 將 `if (e.nativeEvent.isComposing) return;` 置於 `handleKeyDown` 最上方，防止中文／日文輸入法選字方向鍵誤移高亮，並於 `ArrowDown`/`ArrowUp` 更新前 clamp `prev` 至 `options.length - 1`。
   - 彈窗複用 `@/shared/ui/DialogShell`（`layer="dialog"`、`variant="center"`），嚴格採用 `apps/web/theme/ft-token-values.ts` 中實際存在的實底暖紙色 tokens（`--ft-surface`、`--ft-surface-raised`、`--ft-hover-wash`、`--ft-border-muted`、`--ft-border`），避免背景透明重疊與無效 CSS 變數。

## Consequences

- **Positive**: 零 D1 migration、零 API 變更與零新增 npm 套件即提供桌機鍵盤優先導覽、高頻動作執行與個人流水直達搜尋；完整涵蓋 ARIA `combobox`/`listbox`/`option`、IME 防護、實底不透明外觀與單元＋整合測試。
- **Negative**: v1 範圍限定桌機殼層（`>= 768px`）與已載入本機狀態之個人日常流水；行動版、共享帳本支出與投資交易搜尋留待後續需求。
