# ADR 015: 總覽拆交易／投資流水與共享投資捷徑

**Date**: 2026-09-27  
**Status**: Accepted  

## Context

`/dashboard` 單一「近期流水」混日常與投資事件；缺少進行中共享投資捷徑。需分區版面，無 schema／API／sync 變更。

## Decision

1. **分區** — 近期交易流水（日常）＋近期投資流水（個人投資事件）；分類依既有 `Transaction.kind`。
2. **共享投資捷徑** — 簿名＋本人持有 TWD；精準深連結；複用 `getBookPartyCapitalViews`／匯率。
3. **版面** — hero（淨資產＋本月收支）＋桌機左流水（交易→投資）／右共享（帳本→共享投資）；內容寬約 1280；窄螢幕單欄同序。
4. **結構** — UI 在 `pages/dashboard`；可測分類／列表邏輯抽 `shared/model/finance`。

## Consequences

- **Positive**: 總覽可掃讀日常 vs 投資；共享投資可一鍵進簿。
- **Negative**: 無新 API；列表長度／窗仍客戶端投影。
