# Shell encoding on Windows

## Do

- Edit UTF-8 docs with Chinese（尤其 [`CHANGELOG.md`](CHANGELOG.md)、`docs/**/*.md`、`.agents/**`）**只用編輯工具**（ApplyPatch／StrReplace／Write），不要用 shell 整檔覆寫。
- Commit message 可用 PowerShell here-string（`$msg = @"..."@`）；內容以 ASCII／簡短英文為主較穩。
- 若必須用 PowerShell 讀寫 UTF-8 文字檔，明確指定編碼，例如：
  - `Get-Content -Path $p -Encoding utf8`
  - `Set-Content -Path $p -Value $text -Encoding utf8`
- 優先用 Git Bash／WSL 做需要 `sed`／heredoc 改中文檔的腳本；預設終端可維持 PowerShell。

## Do not

- 不要用 Windows PowerShell 5.x 的預設 `Get-Content`／`Set-Content`（無 `-Encoding`）管線重寫含中文的 UTF-8 檔——易變成系統 ANSI（CP950）亂碼。
- 不要用 `(Get-Content … -Raw).Replace(…) | Set-Content …` 改 CHANGELOG；改為編輯工具替換單行。
- 不要為了「避開編碼」而改 git config 的 `core.quotepath`／全域 `i18n.commitEncoding`（除非使用者明確要求）。
