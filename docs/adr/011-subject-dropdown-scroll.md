# ADR 011: PersonalCategorySelect 與 TankSummary 捲動權責

**Date**: 2026-09-27  
**Status**: Accepted  

## Context

個人科目下拉散落多處，群組／「未分類」／收入支出標籤邏輯重複；財務水箱垂直捲動在 `PersonalLayout` 外層，導致標題與淨資產在捲動時消失。

## Decision

1. **PersonalCategorySelect** — `entities/category` public API；元件內窄 selector 讀個人科目／群組；filter（含「全部科目」）與 payment（無「全部」、同具體科目集）兩模式。
2. **遷移界線** — 凡個人科目資料來源的選擇入口統一遷移；共享帳本 per-ledger 科目維持獨立。
3. **群組建構** — 可測純函式；保留可空表單語意，不以額外選項冒充科目。
4. **捲動** — 垂直捲動下移到 `TankSummary` 銀行／其他列表容器；標題與淨資產固定可見。

## Consequences

- **Positive**: 科目 UX／資料一致；第一欄標題不跟著滾走。
- **Negative**: 共享科目仍雙軌；漏遷移 call site 需清冊把關。
