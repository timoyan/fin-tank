# ADR 005: URL path＝page、query＝該 page UI

**Date**: 2026-09-27  
**Status**: Accepted  

## Context

深連與應用內連結曾出現「錯 path＋他頁 UI query」（如 `/dashboard?shareTab&book`），使用者以為會進共享。需明確 path／query 契約，且不破壞 drawer push／返回關覆蓋層。

## Decision

1. **規則** — path（不含 query）＝page；query＝該 page UI 狀態＋全域殼層鍵。
2. **錯配** — 不改 path；`replace` 清非法 query；僅在當前 page 合法鍵上 canonicalize（例：`/share` 僅有 `book` → 補 `shareTab=portfolio`）。
3. **實作** — 純規則 `shared/lib/urlPageUi.ts`；副作用一次掛 `App` 殼層；稽核 `/`·`*` 轉址與應用內連結。
4. **產品預期** — `/dashboard?shareTab&book` 不自動進共享；正規深連為 `/share?…`。

## Consequences

- **Positive**: 深連語意穩定；pages 不各自清鍵。
- **Negative**: 矩陣隨新 UI 鍵擴充需同步文件與 sanitizer。
