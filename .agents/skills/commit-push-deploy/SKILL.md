---
name: Commit Push Deploy
description: Format/type/test checks, then commit, push, and deploy (fin-tank yarn deploy)
---

將目前工作區變更 **真正執行** **format／type／test 檢查** → `git commit` → `git push` → **deploy**（依序完成，不要只產生命令給使用者貼上）。

可選參數：`$ARGUMENTS`（若有）當作 commit 主題提示或範圍說明；沒有則依 diff 自行判斷。

## 安全與規範（必須遵守）

- Commit message：**英文**、Conventional Commits（`type(scope): subject` + 可選 body）。
- **不要**改 git config；**不要** `--force` push 到 `main`／`master`；**不要** `--no-verify`（除非使用者明確要求）。
- **不要** commit 疑似機密（`.env`、credentials 等）；若使用者堅持要加，先警告。
- Push／deploy 需要網路權限時，用具備足夠權限的 shell 執行。
- 若工作區沒有可提交變更：說明後停止，不要空 commit。

### fin-tank / landing on `main`

若當前分支是 `main`（或此次 commit 會進 `main`）：

1. **同一批變更必須更新** [`CHANGELOG.md`](CHANGELOG.md)（見 `.cursor/rules/changelog.mdc`）。
2. 開發中可暫放 `## [Unreleased]`；落地 `main` 時放到 `## YYYY-MM-DD`（Asia/Taipei）。
3. 新條目不要寫 commit SHA、不要用 `PENDING`。直接落在 `main`、沒有 PR 時不要捏造 PR 編號。不要跑 stamp bot。
4. 中文 CHANGELOG **只用編輯工具**改，不要用 PowerShell 無編碼覆寫。

## 執行步驟

### 1. 讀取狀態（平行）

- `git status`
- `git diff` 與 `git diff --staged`
- `git log -5 --oneline`（對齊 message 風格）
- `git branch -vv`（是否追蹤 remote、ahead/behind）

### 2. 預檢（任何 commit 皆須；此處先跑以免等 hook）

**全域政策**（見 [`.cursor/rules/commit-checks.mdc`](../.cursor/rules/commit-checks.mdc)、Husky `pre-commit`）：**任何** commit 都必須通過 format／typecheck／test，不限本指令。

在 **repo root** 依序執行；任一步失敗則**先修復**（含把自動 format 的 diff 納入本次 commit），再重跑該步，**不要**跳過檢查後直接 commit／push／deploy。

1. **Biome check（lint & format）**（check-only）：

```bash
npx biome check --error-on-warnings .
```

若失敗：先執行 `npx biome check --write .`（套用安全自動修復），手動修正剩餘 warning／error 後將 diff 納入 staged，再重跑 `npx biome check --error-on-warnings .`。

2. **Design tokens check**（禁止未經 token 化的裸色 hex/rgba）：

```bash
npx yarn check:colors --strict
```

3. **Architecture Boundaries check**（驗證 FSD 分層與匯入邊界）：

```bash
npx yarn fallow:boundaries
```

4. **Type check**：

```bash
npx yarn typecheck
```

5. **Test check**（staged 相關 Vitest；不含全量／E2E）：

```bash
npx yarn test:related-staged
```

（`vitest related`；無 staged `.ts`／`.tsx` 則 skip。全量仍靠 CI／`npx yarn test`。）

預檢全部通過後才進入下一步。（`git commit` 時 husky 會再跑一遍；勿用 `--no-verify`。）

### 3. Commit

1. 依變更草擬 Conventional Commit message（英文；著重 why）。
2. 需要時更新 `CHANGELOG.md`（見上）。
3. `git add` 相關檔案（不要加無關或機密檔；含預檢修好的 format／測試修正）。
4. 用 HEREDOC 提交：

```bash
git commit -m "$(cat <<'EOF'
<type>(<scope>): <subject>

<body optional>
EOF
)"
```

5. 若 hook 失敗：修好後 **新 commit**，不要 `--no-verify`。
6. `git status` 確認乾淨（或只剩預期未追蹤檔）。不要補 commit SHA。

### 4. Push

```bash
git push -u origin HEAD
```

（已設定 upstream 時可只用 `git push`。）

失敗時回報原因，不要擅自 force。

### 5. Deploy

在 **repo root** 執行（fin-tank）：

```bash
npx yarn deploy
```

（等同根目錄 `package.json` 的 `deploy`：轉發 `yarn workspace @fin-tank/web deploy` → `build` + `wrangler pages deploy dist --project-name=fin-tank --branch=main`。）

- 等 deploy 結束；從輸出擷取 Pages URL（若有）。
- 若 deploy 失敗：保留已 push 的 commit，報告錯誤與下一步。

若 `package.json` 沒有 `deploy` script：停止並說明，不要猜命令。

## 完成回報（精簡）

回覆使用者：

1. 預檢結果（format／typecheck／test 通過）  
2. Commit SHA（可連 GitHub）與 message 一行摘要  
3. Push 目標（remote／branch）  
4. Deploy 結果與預覽／正式 URL（若有）  

不要長篇重述 diff。
