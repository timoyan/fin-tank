# ADR 003: 狀態管理與 API 邊界評估

**Date**: 2026-09-27  
**Status**: Accepted  

## Context

002 前列拆分後，仍需文件級評估「單一財務 SOT＋同步／API 邊界」是否該改為多真相來源。評估期不改執行期程式、不改憲章正文；採納多來源須達「≥2 類獨立痛點＋單一來源增量不足」門檻。

## Decision

1. **Assessment-only** — 產物：inventory、exchange-boundary、decision、backlog、governance-proposal 草稿；閘門＝002 前列完成後才能 Accepted。
2. **Choice A（Accepted 2026-08-08）** — 維持單一財務狀態真相來源＋增量邊界整理；reject 多 SOT（增量路徑仍清楚）。
3. **Backlog 優先** — S1 selector 慣例（→004）、S2 action façade、S3 sync-on-write 文件、S4 persist 形狀研究；不直接改憲章。

## Consequences

- **Positive**: 有書面決策與可追蹤 backlog；避免過早拆多 store。
- **Negative**: 聚合面心智負擔仍在，靠後續增量 feature 消化。
