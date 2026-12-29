# 003 狀態管理與 API 邊界評估

Living spec for AI context. ADR: [docs/adr/003-state-mgmt-assessment.md](../docs/adr/003-state-mgmt-assessment.md)

## Overview & Requirements

文件級評估單一財務 SOT＋同步／API 邊界（不改 runtime、不改憲章正文）。002 前列完成後才能 Accepted。採納多 SOT 須 ≥2 類痛點＋單一來源增量不足。

| ID | Requirement |
|----|-------------|
| FR-001 | 產出 inventory＋exchange-boundary |
| FR-002 | 002 閘門後產出 Accepted decision |
| FR-003 | 多 SOT 評估（adopt｜reject｜defer） |
| FR-004 | 可選 backlog＋governance-proposal 草稿 |

**Decision outcome**: Choice **A_incremental** — 維持單一 SOT；reject 多 SOT（2026-08-08）。

## Data Model

文件實體：痛點列、邊界代表路徑、決策枚舉、backlog 列。無 D1／store schema 變更。

## API Contracts

無 runtime API。產物形狀：`inventory`、`exchange-boundary`、`replan-decision`、`improvement-backlog`、`governance-proposal`。

## Architecture & ADR Link

- 評估範圍：`shared/model/finance`、`shared/sync`、`functions/api/sync`、feature API 分類
- 後續：004 selector（S1）等 backlog

Full decision record: [docs/adr/003-state-mgmt-assessment.md](../docs/adr/003-state-mgmt-assessment.md).
