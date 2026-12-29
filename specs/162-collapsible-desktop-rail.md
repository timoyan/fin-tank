# Living Spec: 162 — Collapsible Desktop Navigation Rail

- **ADR**: [docs/adr/162-collapsible-desktop-rail.md](../docs/adr/162-collapsible-desktop-rail.md)
- **Scope**: Pure frontend (`apps/web/src/widgets/app-header/`, `apps/web/src/index.css`). Zero D1 schema, API, or store changes.

## 1. Overview & Requirements

- **Manual Collapse / Expand**: Desktop rail (`>= 768px`) toggles between `220px` expanded and `64px` icon-only collapsed via a top toggle button (`PanelLeftClose` / `PanelLeftOpen`, `aria-expanded`, 「收合側欄」/「展開側欄」, `>= 44px` hit target).
- **Responsive Auto-Collapse / Auto-Expand**: `useCollapsibleRail` listens to `window.matchMedia("(max-width: 1023px)")` (with `window.innerWidth < 1024` fallback):
  - Starts collapsed on compact desktop (`768px`–`1023px`) and expanded on wide desktop (`>= 1024px`).
  - Crossing `< 1024px` automatically collapses; crossing `>= 1024px` automatically expands.
  - Resizing within the same side of `1024px` preserves manual toggle state with zero continuous resize re-renders.
- **Collapsed Mode Parity & Accessibility**:
  - All workspace links (總覽、個人、共享帳本、共享投資、排程、退休、設定) and utility actions (快速搜尋、匯率表、同步狀態、PWA 點擊更新、登出) display `lucide-react` icons, retain `>= 44px` interactive height, `aria-label`, and `title` tooltips.
  - 「共享」heading collapses to a subtle hairline divider; user block collapses to a circular initial badge (trimmed, surrogate-pair-safe) with `title` showing nickname/email.
  - Styling uses `--ft-*` tokens only; `.ft-rail` animates `width 180ms ease` and disables transition under `prefers-reduced-motion: reduce`.

## 2. Key Touchpoints

- `apps/web/src/widgets/app-header/model/useCollapsibleRail.ts` (+ `.test.ts`)
- `apps/web/src/widgets/app-header/ui/AppHeader.tsx` (+ `.test.tsx`)
- `apps/web/src/index.css` (`.ft-rail` transition & `prefers-reduced-motion`)
- `apps/web/DESIGN.md` (updated shell rail specification)
