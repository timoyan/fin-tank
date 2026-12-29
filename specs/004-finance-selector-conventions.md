# 004 Finance Store Selector 慣例

Living spec for AI context. ADR: [docs/adr/004-finance-selector-conventions.md](../docs/adr/004-finance-selector-conventions.md)

## Overview & Requirements

承接 003 backlog S1：文件化 selector 契約；收窄 ≥5 高頻 `useFinanceStore` 訂閱；行為等價；維持單一 finance store。

| ID | Requirement |
|----|-------------|
| FR-001 | `docs/store.md` 訂閱／selector 專節（窄 selector、`useShallow`、action／資料分離、禁整包） |
| FR-002 | ≥5 高頻訂閱點收窄 |
| FR-003 | 熱點清冊：路徑＋改前／改後摘要 |
| FR-004 | 行為等價；不新增第二 store |

## Data Model

訂閱點、Selector 契約、熱點清冊列。無 D1 變更。

## API Contracts

無 HTTP。慣例為文件契約；實作沿用 `zustand/shallow`。

## Architecture & ADR Link

- 單一 `shared/model/finance`；UI 呼叫點改窄 selector
- 交叉引用：`docs/store.md`／`docs/fsd.md`

Full decision record: [docs/adr/004-finance-selector-conventions.md](../docs/adr/004-finance-selector-conventions.md).
