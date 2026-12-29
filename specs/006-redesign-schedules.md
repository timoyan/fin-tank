# 006 個人自動排程獨立頁與規則 v2

Living spec for AI context. ADR: [docs/adr/006-redesign-schedules.md](../docs/adr/006-redesign-schedules.md)

## Overview & Requirements

排程獨立頁 `/schedule`；規則 v2 涵蓋收支／轉帳／個人投資買入；舊規則引導重建；不改貸款自動扣款。桌機左列表／右編輯；選中即編輯。

| ID | Requirement |
|----|-------------|
| FR-001 | `/schedule`＋Pages shell 深連 |
| FR-002 | v2 週期／起迄／啟停／種類 |
| FR-003 | 支援 invest_buy；舊規則停跑＋重建引導 |
| FR-004 | 左列表／右表單；窄螢幕 list→detail |

## Data Model

排程規則 v2 體驗欄位（週期、起迄、啟停、種類）；引擎狀態仍在 finance store。貸款扣款路徑不變。

## API Contracts

`schedule-rule-v2`（客戶端規則形狀／UI 契約；非新 Workers API）。

## Architecture & ADR Link

- `pages/schedule`＋schedule-workspace；feature 列表／表單；引擎於 finance store

Full decision record: [docs/adr/006-redesign-schedules.md](../docs/adr/006-redesign-schedules.md).
