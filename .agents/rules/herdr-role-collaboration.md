# 多角色協作（Orca／Herdr — 全 Agent 必讀）

**適用**：本 repo 內所有自動化 agent——**Cursor**（Composer / Agent / Cloud）、**Agy**（Antigravity）、**Claude Code**、Grok、Copilot、Codex 等。不分整合入口，規則相同。

**角色定義**：[`agent-roles/`](../../agent-roles/)（`project-coordinator`、`project-implementer`、`project-checker`、`project-reviewer`）。

---

## 1. 開工前必做（Orca 優先 → Herdr 次之 → Local 保底）

1. **不要只靠 `$env:HERDR_ENV`／`$env:HERDR_SESSION` 判斷**（Agy／IDE 的工具子 shell 常不繼承父視窗環境變數）。
2. **Orca 優先**：若 PATH 有 `orca`，先執行 `orca terminal list --worktree active --json` 與 `orca agent list --json`，依 `paneTitle`（`project-implementer`、`project-checker`、`project-reviewer`）比對當前可見 panes，取得 `term_...` handle 與 `orcaSessionId`。
3. **Herdr 次之**：若 Orca 無對應 live panels，再執行 `herdr session list`（若 PATH 有 `herdr`），找出狀態為 `running` 的 session（優先 `$env:HERDR_SESSION`，否則對應本 repo 的命名 session `speckit-fin-tank`，或 `default`），並執行 `herdr --session <session> agent list`（`default` 或已繼承 `HERDR_SESSION` 時可省略 `--session`）。
4. 若 `project-implementer` 在 Orca 或 Herdr 中為 live，**不要**在 coordinator 視窗大量改 `apps/**` 原始碼。

---

## 2. 委派方式（Orca／Herdr）

### A. Orca 當前 panels（優先）

| 工作 | 負責 pane | 指令流程 |
|------|-----------|----------|
| Spec Kit `specify` → `analyze`、converge、docs／CHANGELOG／git／PR | **project-coordinator** | 本對話 |
| `implement`、reviewer **Blocking**、使用者確認的 **Suggestion／Nit** 程式修改 | **project-implementer** | `orca orchestration send --to <term_handle> --from <my_term_handle> --type handoff --subject "<主題>" --body "<任務>" --json` → `orca terminal wait --terminal <term_handle> --for tui-idle --timeout-ms 240000 --json` |
| biome／typecheck／vitest（依 diff Scope） | **project-checker** | 同上（送出後 `wait --for tui-idle`） |
| `git diff` 品質與邊界審查 | **project-reviewer** | 同上（送出後 `wait --for tui-idle`） |

- **讀回覆**：`orca agent read <orcaSessionId> --json`（`antigravity` 終端會回傳 `agent_no_transcript`，改以 `orca agent list --json` 的 `lastAssistantMessage` 與 `orca terminal read --terminal <term_handle> --screen --json` 讀取）。
- **禁止**用 `orca terminal send` 對其他 agent pane 硬打字；一律走 `orca orchestration send`。
- **同頁多格配置**：可在單一分頁（如 tab 名稱 `agent-roles`）以 `orca terminal split`（`--direction vertical` 左右切割、`--direction horizontal` 上下切割）配置角色 pane，並各別以 `orca terminal set-pane-title` 命名；或直接執行 `node scripts/start-orca-roles.mjs --kind agy`（加 `--workers` 僅啟動三個 worker panes，`--dry-run` 預覽）。`--kind cursor-agent` 會逐一啟動 pane，並在 Windows 上若 `cursor-agent` 因 `cli-config.json` 的 `EPERM` rename 失敗而退出，於同一 pane 重試。

### B. Herdr（當 Orca 無 live role panels 時）

| 工作 | 負責 pane | 指令 |
|------|-----------|------|
| `implement`／修復 | **project-implementer** | `herdr --session <session> agent prompt project-implementer "<task>" --wait --timeout 240000` |
| 驗證工具鏈 | **project-checker** | `herdr --session <session> agent prompt project-checker "<task>" --wait` |
| `git diff` 審查 | **project-reviewer** | `herdr --session <session> agent prompt project-reviewer "<task>" --wait` |

- **讀結果**：`herdr --session <session> agent read <name> --source recent-unwrapped`（摘要被截斷時必做；`default` 或已繼承 `HERDR_SESSION` 時可省略 `--session`）。

**順序（implement 之後）**：

```
implementer（或已完成實作）→ checker → reviewer → [Blocking] → implementer → checker → …
```

**禁止**：

- 未經使用者指示，不自動執行 `node scripts/start-orca-roles.mjs` 或 `node scripts/start-herdr-roles.mjs` 開啟 role panes。
- coordinator 在已委派 **checker** 後**重複**跑同一套 vitest／typecheck（pre-commit 除外）。
- review 未乾淨前自動 `/speckit-converge`。
- 用 `orca terminal send` 對其他 agent pane 派工或傳任務文字（`/clear` 僅限 `/speckit-converge` 收斂後對已閒置之 Orca worker pane 重置上下文時使用）。

---

## 3. 無可用 Orca／Herdr pane（Local 保底）

- 當 Orca 與 Herdr 皆無可用 live role pane 時，套用對應 [`agent-roles/*.md`](../../agent-roles/) **在本對話**執行。
- 回覆使用者時**明確寫出**：哪些角色 **Orca 派發**、哪些 **Herdr 派發**、哪些 **local**（若曾嘗試偵測但無 live pane 也要說明）。

---

## 4. 對使用者的收斂說明

每次 feature 實作或修 review 結束，coordinator 應簡短列出：

- 派發了誰（或全 local）
- checker 結論（pass／fail）
- reviewer：Blocking／已處理的 Suggestion／Nit
- 是否可進 `/speckit-converge` 或 commit
- **`/speckit-converge` 完成後（Context 衛生）**：若 Orca 的 `project-implementer`、`project-checker`、`project-reviewer` 目前處於閒置（idle，切勿中斷執行中 pane），執行 `orca terminal send --terminal <handle> --text "/clear" --enter` 重置其 context，並在收斂／PR／部署回覆結尾提醒使用者於 coordinator 視窗執行 `/compact`（或 `/compact <下一個任務>`）。

---

## 5. 相關文件

- Pipeline：[`.cursor/rules/speckit-pipeline.mdc`](../../.cursor/rules/speckit-pipeline.mdc)、[`.specify/presets/chained-sdd/rules/pipeline-rules.md`](../../.specify/presets/chained-sdd/rules/pipeline-rules.md)
- Coordinator 細節：[`agent-roles/project-coordinator.md`](../../agent-roles/project-coordinator.md)