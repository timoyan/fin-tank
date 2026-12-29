---
name: Commit Push PR
description: Format/type/test checks, then commit, push to remote, and create a GitHub PR (gh pr create)
---

將目前工作區變更 **真正執行** **format／type／test 檢查** → `git commit` → `git push` → **建立 GitHub Pull Request (`gh pr create`)**（依序完成，不要只產生命令給使用者貼上）。

可選參數：`$ARGUMENTS`（若有）當作 commit 與 PR 主題提示或範圍說明；沒有則依 diff 與 commit history 自行判斷。

## 安全與規範（必須遵守）

- Commit message：**英文**、Conventional Commits（`type(scope): subject` + 可選 body）。
- **不要**改 git config；**不要** `--force` push 到 `main`／`master`；**不要** `--no-verify`（除非使用者明確要求）。
- **不要** commit 疑似機密（`.env`、credentials 等）；若使用者堅持要加，先警告。
- Push 與 `gh` 操作需要足夠權限時，以具備權限之 Shell 執行。
- 若工作區沒有可提交變更且分支已是最新無待開 PR：說明後停止。

### CHANGELOG 規範

- 同一批變更依 `.cursor/rules/changelog.mdc` 在 [`CHANGELOG.md`](CHANGELOG.md) 的 `## [Unreleased]` 下新增對應條目。
- 中文 CHANGELOG **只用編輯工具**（StrReplace／Write）改，不要用無編碼之指令整檔覆寫。

## 執行步驟

### 1. 讀取狀態（平行）

- `git status`
- `git diff` 與 `git diff --staged`
- `git log -5 --oneline`（對齊 commit message 風格）
- `git branch --show-current`（取得當前分支名稱）
- `git diff origin/main...HEAD` 或 `git log origin/main..HEAD`（若在 feature branch，瞭解與 base branch 差異）

### 2. 預檢 Commit Gate

在 **repo root** 依序執行；任一步失敗則**先修復**，再重跑該步，**不要**跳過檢查後直接 commit／push。

1. **Biome check（lint & format）**：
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

5. **Test check**（staged 相關測試）：
```bash
npx yarn test:related-staged
```

### 3. Commit

1. 依變更草擬 Conventional Commit message（英文；著重 why）。
2. 在 `CHANGELOG.md` 新增 Unreleased 項目。
3. `git add` 相關檔案。
4. 用 HEREDOC 提交：

```bash
git commit -m "$(cat <<'EOF'
<type>(<scope>): <subject>

<body optional>
EOF
)"
```

5. 若 hook 失敗：修好後 **新 commit**，不要 `--no-verify`。
6. CHANGELOG 新條目**不要**寫 commit SHA。PR 編號在下一步建立後才補。
7. `git status` 確認乾淨。

### 4. Push

```bash
git push -u origin HEAD
```

若失敗則回報原因，不要擅自 force push。

### 5. Create PR (`gh pr create`)

1. 分析所有變更（含 branch 自 main 分岔後的所有 commits）。
2. 草擬 PR 標題與內文（包含 `## Summary` 與 `## Test plan`）。
3. 用 HEREDOC 執行 `gh pr create`：

```bash
gh pr create --title "<PR title>" --body "$(cat <<'EOF'
## Summary
- <bullet points>

## Test plan
- [x] <test items>
EOF
)"
```

4. 擷取輸出的 PR URL（例如 `https://github.com/timoyan/fin-tank/pull/XX`）。
5. 若這次新增的 CHANGELOG 條目還沒有該 PR 編號，用編輯工具在條目末加上 ``（[#N](https://github.com/timoyan/fin-tank/pull/N)）``，再 commit 並 push。**不要**加 `[skip ci]`，否則 PR tip 不會跑 CI。不要寫 commit SHA，不要改既有歷史 SHA 連結。

## 完成回報（精簡）

回覆使用者：
1. 預檢結果（format／typecheck／test 通過 ✅）
2. Commit SHA（可點擊之 GitHub 連結）與 commit message 摘要
3. Push 目標分支
4. **Pull Request 連結（Markdown Link）**
