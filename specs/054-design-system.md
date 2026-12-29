# 054 Design System 穩定化與硬編碼清除

Living spec for AI context. ADR: [docs/adr/054-design-system.md](../docs/adr/054-design-system.md)

## Overview & Requirements

以 `src/index.css` `:root` 的 `--ft-*` 為 SSOT，補齊 token 與共用 class，全站將裸 hex／rgba 改為 `var(--ft-*)`，粉紅／紫统一 ocean cyan，收斂 feature `*Styles.ts` 至 `shared/ui`，並修訂 constitution VI 與 living docs／agent 規則。提供 `check-no-hardcoded-colors` 防回歸。 **Note**: 程式變更已於 Cursor Plan 路徑落地；本 plan 為 Spec Kit 回填，與實作對齊。

| ID | Requirement |
|----|-------------|
| FR-001 | System MUST 在 `src/index.css` `:root` 定義完整 `--ft-*`（surface／text／accent／semantic／space／radius／type／control／z）。 |
| FR-002 | System MUST 讓日常視覺 class（`.glass-panel`、`.ft-btn*`、`.ark-input`、`.settings-toolbar-btn`、`.app-select*` 等）引用 token，而非散落字面色。 |
| FR-003 | System MUST 將 `src/**/*.{ts,tsx}` 中的裸 hex／rgba 遷移為 `var(--ft-*)`（殘留僅允許文件化例外）。 |
| FR-004 | System MUST 统一粉紅／紫 primary／active 為 ocean cyan token。 |
| FR-005 | System MUST 提供 shared 控制皮（`panelControlStyles`／`formPanelStyles`／對應 CSS class），並收斂 feature 級重複 `btnGhost`／`inputStyle`／`btnPrimary`。 |
| FR-006 | System MUST 更新 constitution（原則 VI）、`docs/ui-kit.md`、`docs/mobile-ui.md`、`.cursor/rules/ui-reuse.mdc`、`.agents/AGENTS.md`、plan-template Constitution Check。 |
| FR-007 | System MUST 提供 `scripts/check-no-hardcoded-colors.mjs`（支援 `--strict`）與 `yarn check:colors`。 |
| FR-008 | System MUST NOT 引入 light mode、Tailwind 當主路徑、或第二套 select／button 皮。 |
| FR-009 | System MUST NOT 把 Panda 當作第二套顏色真相來源。（**Superseded by [`055-panda-design-system`](../055-panda-design-system/spec.md)**：Panda codegen 成為 SSOT；本 FR 僅描述 054 當時約束。） |

**Success**: SC-001 `yarn check:colors --strict` 通過。; SC-002 目視無粉紅／紫 primary；accent 為 cyan。; SC-003 constitution `1.1.0` 含 VI；ui-kit token 表與實作一致。; SC-004 Feature 級 `*Styles.ts` 不再含裸 hex；控制皮以 shared／class 為準。

## Data Model

No dedicated data-model artifact; no new schema implied beyond existing entities.

## API Contracts

No dedicated HTTP/API contract files for this feature (UI / client-local or covered by existing sync).

## Architecture & ADR Link

Full decision record: [docs/adr/054-design-system.md](../docs/adr/054-design-system.md).
