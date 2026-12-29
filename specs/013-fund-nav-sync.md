# 013 基金淨值同步

Living spec for AI context. ADR: [docs/adr/013-fund-nav-sync.md](../docs/adr/013-fund-nav-sync.md)

## Overview & Requirements

基金標的可連結瀚亞＋ISIN；手動／排程買入前／投資頁 >24h 新鮮度觸發同步；Workers 代理抓 HTML＋`system_configs` TTL 快取；寫回 `setInstrumentPrice`；幣別不符不寫價。

| ID | Requirement |
|----|-------------|
| FR-001 | 僅基金類別可連結；v1 瀚亞＋ISIN |
| FR-002 | `GET/POST` 內部 fund-nav 代理＋快取節流 |
| FR-003 | 手動＋排程 invest_buy 前＋頁面新鮮度觸發 |
| FR-004 | 幣別驗證失敗不寫價 |

## Data Model

擴充既有 `Instrument` 連結欄位（供應商／識別碼／上次同步等）。無新關聯表；快取用 `system_configs`。

## API Contracts

`fund-nav-api`：Pages Function 代抓／解析／TTL。

## Architecture & ADR Link

- UI：`portfolio-actions`；解析／幣別：`shared/model/finance`；排程觸發：`shared/sync`（不進純 scheduleEngine）

Full decision record: [docs/adr/013-fund-nav-sync.md](../docs/adr/013-fund-nav-sync.md).
