# 005 URL path＝page、query＝該 page UI

Living spec for AI context. ADR: [docs/adr/005-fix-share-deeplink.md](../docs/adr/005-fix-share-deeplink.md)

## Overview & Requirements

path＝page；query＝該 page UI（＋全域殼層鍵）。錯配不改 path，`replace` 清非法鍵；僅在合法鍵上 canonicalize。`/dashboard?shareTab&book` 不進共享；正規為 `/share?…`。

| ID | Requirement |
|----|-------------|
| FR-001 | Page×key 矩陣決定合法 query |
| FR-002 | 非法鍵清除；不意圖導正改 path |
| FR-003 | 殼層一次套用 sanitizer／canonicalize |
| FR-004 | 稽核應用內連結與 `/`·`*` 轉址 |

## Data Model

無持久化。UI 鍵約：drawer／settingsTab／tab／shareTab／ledger／book／new／邀請鍵等。

## API Contracts

文件契約 `url-ui-matrix`（非 HTTP）。純函式：`shared/lib/urlPageUi.ts`。

## Architecture & ADR Link

- 規則在 `shared/lib`；副作用在 `App`；消費於 dashboard／personal／share
- `docs/patterns.md` path＝page 說明

Full decision record: [docs/adr/005-fix-share-deeplink.md](../docs/adr/005-fix-share-deeplink.md).
