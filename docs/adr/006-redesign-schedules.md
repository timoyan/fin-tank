# ADR 006: 個人自動排程獨立頁與規則 v2

**Date**: 2026-09-27  
**Status**: Accepted  

## Context

個人自動排程埋在設定 drawer，規則模型與體驗不足以涵蓋收支／轉帳／個人投資買入。需獨立工作區頁，且不改貸款自動扣款。

## Decision

1. **路由** — 獨立頁 `/schedule`（Pages shell `schedule.html`）；設定 drawer 不再當主入口。
2. **規則 v2** — 週期／起迄／啟停／種類；涵蓋收支、轉帳、個人投資買入；舊規則引導重建（對照可見、預設不再自動入帳）。
3. **版面** — 桌機左列表／右工作區；窄螢幕 list→detail；左側選中即右側編輯表單（非唯讀再點編輯）。
4. **結構** — `pages/schedule` 組裝 workspace；引擎仍單一真相於 finance store；不改貸款扣款。

## Consequences

- **Positive**: 排程可深連、可審閱；投資買入可排程。
- **Negative**: 舊規則需使用者重建；貸款路徑保持雙軌。
