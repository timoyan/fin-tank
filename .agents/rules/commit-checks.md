# Commit gate：format／typecheck／related tests

## Required

**任何** `git commit`（含 docs-only、CHANGELOG follow-up、agent／人類）在提交前都必須通過：

1. **Biome check（lint & format）**：`npx biome check --error-on-warnings .`（check-only；與 CI／pre-commit 相同）
2. **Design tokens check**：`npx yarn check:colors --strict`（禁止未經 token 化的裸色 hex/rgba）
3. **Architecture Boundaries check**：`npx yarn fallow:boundaries`（驗證 FSD 分層與匯入邊界）
4. **Type check**：`npx yarn typecheck`
5. **Test check（相關測試）**：`npx yarn test:related-staged`
   - 對 **staged** 的 `.ts`／`.tsx` 跑 `vitest related --run`
   - 沒有 staged TS／TSX（純 docs 等）→ skip（通過）
   - **PR CI** 跑 `test:harness --related`；**`main` push** 仍全量 sharded harness。不要指望 pre-commit／PR related 覆蓋全庫

Husky `pre-commit`：`lint-staged` → `biome check --error-on-warnings` → `check:colors --strict` → `fallow:boundaries` → typecheck → `test:related-staged`。失敗則不可提交。`pre-push` 不再重複 format／typecheck（遠端仍靠 CI）。

## Agent 行為

1. 使用者要求 commit（或 `/commit-push-deploy`）時：先 `git add` 後再跑上述檢查；失敗則修好並納入同批變更，通過後才 `git commit`。
2. Biome check 失敗：先執行 `npx biome check --write .`（套用安全自動修復），手動修正剩餘 warning／error 並納入 staged，再重跑 `npx biome check --error-on-warnings .`。
3. **禁止**用 `--no-verify` 略過此閘道（除非使用者**明確**要求）。
4. 改到共用核心（例如 store／sync）時，`related` 可能仍拉出不少測試——屬正常；若要自評全量可另跑 `npx yarn test`。

## Do not

- 不要用全量 `yarn test` 取代 `test:related-staged` 當唯一 pre-commit 閘道（太慢）；也不要以為 related（含 PR CI）等同 `main` 全量 harness。
- 不要把完整 `test:harness`（全量測試矩陣）當成 pre-commit 必跑；但輕量快速的靜態檢查（format、check:colors、fallow:boundaries、typecheck）與相關測試必須通過。
