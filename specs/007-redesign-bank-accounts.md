# 007 銀行中心資金位置

Living spec for AI context. ADR: [docs/adr/007-redesign-bank-accounts.md](../docs/adr/007-redesign-bank-accounts.md)

## Overview & Requirements

以銀行為中心：`banks`＋`funding_locations(kind)`；管理 IA＝銀行｜其他；信用卡 MVP 支付選擇；調撥同幣非卡。`tanks` 遷移保 id；外鍵 rename。

| ID | Requirement |
|----|-------------|
| FR-001 | 銀行下多帳號／信用卡；銀行無 currency |
| FR-002 | 其他：現金＋可支付自訂 |
| FR-003 | 遷移保 funding id；FK → `*_funding_id` |
| FR-004 | 去掉水箱類型建立主路徑 |

## Data Model

| Entity | Notes |
|--------|--------|
| `banks` | 銀行主檔 |
| `funding_locations` | kind＝account／card／cash／custom… |
| 舊 `tanks` | 遷移來源（008 卸除） |

## API Contracts

`funding-location-v1`、`funding-fk-rename`、`migration-map`；sync 交換新集合。

## Architecture & ADR Link

- D1／sync／finance store 新集合為真相；管理 UI 銀行｜其他

Full decision record: [docs/adr/007-redesign-bank-accounts.md](../docs/adr/007-redesign-bank-accounts.md).
