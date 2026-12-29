# 145 全域命令面板（Cmd/Ctrl + K）

Living spec. ADR [145](../docs/adr/145-command-palette.md)。

## 1. Overview & Requirements

在桌機版已登入工作區殼層（`AuthenticatedShell`）提供全域命令面板（`Cmd+K` / `Ctrl+K`，或點擊左側欄「快速搜尋」按鈕），支援鍵盤快速跳頁、喚出常用動作（記一筆、問帳 AI、匯率表、立即同步）與即時搜尋本機未刪除之個人日常流水直達修正抽屜。純前端實作，零 D1 schema 變更、零後端 API 變動、零新增 npm 依賴。

| ID | Requirement |
|----|-------------|
| FR-001 | 僅於桌機版已登入工作區殼層（`>= 768px`）掛載並註冊全域 `Cmd+K`（macOS）／`Ctrl+K`（Windows/Linux）切換快捷鍵 |
| FR-002 | 快捷鍵觸發時呼叫 `preventDefault()` 阻止瀏覽器預設行為；處於 IME 組字狀態（`isComposing`）時 MUST 忽略 |
| FR-003 | 提供 10 項「導覽」：總覽（`/dashboard`）、個人（`/personal`）、共享帳本（`/share`）、共享投資簿（`/share?shareTab=portfolio`）、排程（`/schedule`）、退休（`/retirement`）、設定（`/settings`）、帳戶設定（`/settings?settingsTab=tanks`）、科目設定（`/settings?settingsTab=categories`）、資料設定（`/settings?settingsTab=data`） |
| FR-004 | 提供 4 項「動作」：記一筆（`/dashboard?action=record`）、開啟問帳 AI、開啟匯率表、立即同步 |
| FR-005 | 搜尋字串去除前後空白後為空時，僅顯示「導覽」與「動作」群組，不顯示個人流水結果 |
| FR-006 | 搜尋字串非空時，對本機已載入且 `!is_deleted` 之個人日常流水執行不區分大小寫子字串比對（摘要、科目名、水箱名、`YYYY-MM-DD` 日期、金額），依 `date DESC, updated_at DESC` 排序，最多回傳 8 筆 |
| FR-007 | 選擇流水結果後關閉面板並導向 `/personal?tx=<encodeURIComponent(id)>` |
| FR-008 | 桌機左側欄提供可點擊的「快速搜尋」按鈕，並依平台顯示 `⌘K` 或 `Ctrl K` 提示 |
| FR-009 | 支援 `ArrowDown`／`ArrowUp` 循環切換（並對 `prev` clamp 防止列表縮減跳格）、`Enter` 執行、`Escape`／背景點擊關閉，重新開啟時清空查詢並聚焦輸入框 |
| FR-010 | 無符合結果時顯示「找不到符合的項目」，按 `Enter` 為安全 no-op |
| FR-011 | 純前端實作，零 D1 schema、零 API 變更、零新增 npm 套件 |
| FR-012 | 沿用 `DialogShell` 與 `"The Daily Desk"` 實底 `--ft-*` tokens（`--ft-surface`、`--ft-surface-raised`、`--ft-hover-wash`、`--ft-border-muted`），零裸 hex／rgba、零 Tailwind utility |

## 2. Data Model

純前端記憶體投影型別（`apps/web/src/features/command-palette/model/commands.ts`），零資料庫表新增：

- `PaletteGroup`: `"navigation" | "action"`
- `PaletteCommand`: `{ id, group, title, subtitle?, keywords, kind: "route" | "record" | "chat" | "rates" | "sync", to? }`
- `PaletteTxResult`: `{ id, date, title, meta, amountText, isOutflow, updatedAt }`
- `PaletteOption`: `{ key, type: "command", command } | { key, type: "transaction", tx }`（供鍵盤導覽統一扁平索引）

## 3. UI & Accessibility Contracts

- **公開 Barrel**：`apps/web/src/features/command-palette/index.ts` 匯出 `CommandPalette`、`type CommandPaletteProps`；平台快捷鍵標籤 helper `getCommandShortcutLabel` 位於 `apps/web/src/shared/lib/commandShortcut.ts`。
- **Widget 接線**：
  - `AppHeader`：新增可選 prop `onOpenCommandPalette?: () => void`，於側欄渲染「快速搜尋」與 `<kbd>` 平台快捷鍵提示。
  - `AiStreamPractice`：新增可選 prop `openRequestNonce?: number`，大於 `0` 時展開問帳對話面板。
  - `AuthenticatedShell`：註冊全域 `Cmd/Ctrl+K` 監聽、維護 `paletteOpen`／`hasOpenedPalette`／`chatOpenNonce` 並以 `React.lazy` 延遲掛載 `CommandPalette`。
- **無障礙與 IME**：
  - 外殼：`DialogShell`（`role="dialog"`, `aria-modal="true"`, `ariaLabel="全域命令面板"`）。
  - 輸入框：`role="combobox"`, `aria-expanded="true"`, `aria-controls="ft-command-palette-listbox"`, `aria-activedescendant={activeOptionId}`。
  - 清單與項目：`role="listbox"` + `role="option"` + `aria-selected`，`handleKeyDown` 最上方攔截 `e.nativeEvent.isComposing`。

## 4. Architecture & ADR Link

決策見 [ADR 145](../docs/adr/145-command-palette.md)。相關檔案：

- **Feature slice**：
  - `apps/web/src/features/command-palette/index.ts`
  - `apps/web/src/features/command-palette/model/commands.ts`（+ `commands.test.ts`）
  - `apps/web/src/features/command-palette/ui/CommandPalette.tsx`（+ `CommandPalette.test.tsx`）
- **Shared helper**：
  - `apps/web/src/shared/lib/commandShortcut.ts`（+ `commandShortcut.test.ts`）
- **Widgets 接線與測試**：
  - `apps/web/src/widgets/authenticated-shell/ui/AuthenticatedShell.tsx`（+ `AuthenticatedShell.test.tsx`）
  - `apps/web/src/widgets/app-header/ui/AppHeader.tsx`
  - `apps/web/src/widgets/settings-drawer/ui/AiStreamPractice.tsx`
