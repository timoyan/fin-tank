# 055 Panda Design System SSOT

Living spec for AI context. ADR: [docs/adr/055-panda-design-system.md](../docs/adr/055-panda-design-system.md)

## Overview & Requirements

以 `theme/ft-token-values.ts` 為 raw SSOT，經 Panda codegen 發出 `--ft-*`、recipes（含 `appSelect`）、legacy BEM globalCss；`AppSelect` 改 slot recipe；關掉預設 preset；constitution VI 1.1.0→1.2.0。延續並 supersede 054「Panda 僅鏡像」條款。 **Note**: 程式已落地；本 plan 為 Spec Kit **retroactive backfill**，與實作對齊。

| ID | Requirement |
|----|-------------|
| FR-001 | System MUST 以 `theme/ft-token-values.ts` 為 raw token SSOT。 |
| FR-002 | System MUST 經 Panda（`panda.config.ts` + `yarn panda`）發出 `--ft-*`、theme tokens、recipes／slot recipes、legacy BEM globalCss。 |
| FR-003 | System MUST 提供 `@/shared/ui/panda` 匯出 `css`／`cx`／recipes。 |
| FR-004 | System MUST 將 `AppSelect` 接上 `appSelect` slot recipe。 |
| FR-005 | System MUST 自 `src/index.css` 移除 token SSOT 與已遷移控制皮（glass／ft-btn／ark-input／settings-toolbar／app-select 皮等）。 |
| FR-006 | System MUST 設 `presets: []`（關閉預設色板）；僅允許文件化的最小關鍵字 token。 |
| FR-007 | System MUST 修訂 constitution **1.2.0** 原則 VI，並對齊 ui-kit／ui-reuse／AGENTS／mobile-ui／plan-template／CHANGELOG。 |
| FR-008 | System MUST NOT 以 Tailwind-as-main、第二套 button／select 皮、或預設 pink／purple palette 作為產品路徑。 |
| FR-009 | System MUST 在 `package.json` 以 `yarn panda`（codegen + cssgen）接入 `prepare`／`build`。 |

**Success**: SC-001 `yarn panda` 與 `yarn typecheck` 通過；`styled-system/styles.css` 含 `--ft-*` 與 recipes／legacy classes。; SC-002 `styled-system` tokens 無預設 `colors.pink`／`colors.rose` 等 palette。; SC-003 constitution **1.2.0** 原則 VI 與 `docs/ui-kit.md` 描述 Panda SSOT。; SC-004 `AppSelect` 使用 slot recipe；Funding／CategoryGroups 相關測試通過。

## Data Model

No dedicated data-model artifact; no new schema implied beyond existing entities.

## API Contracts

No dedicated HTTP/API contract files for this feature (UI / client-local or covered by existing sync).

## Architecture & ADR Link

Full decision record: [docs/adr/055-panda-design-system.md](../docs/adr/055-panda-design-system.md).
