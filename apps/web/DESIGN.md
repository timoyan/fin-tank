---
name: fin-tank
description: A daily bookkeeping desk for Traditional Chinese tanks, ledgers, and shared books.
colors:
  rail: "#2c241e"
  rail-deep: "#3d322a"
  ink: "#241910"
  ink-soft: "#3c2e24"
  ink-muted: "#5a4638"
  brick: "#9f2d2d"
  brick-wash: "rgba(159, 45, 45, 0.12)"
  brick-line: "rgba(159, 45, 45, 0.45)"
  settled: "#047857"
  clay: "#92400e"
  ground: "#d7c3ab"
  on-rail: "#f6f0e8"
  paper: "#f1e6d8"
  recessed: "#e4d3bf"
  hairline: "#c4b09a"
  border-faint: "#e3d2c0"
  border-muted: "#a89078"
  scrim: "rgba(36, 26, 20, 0.45)"
  focus-ring: "rgba(44, 36, 30, 0.35)"
typography:
  display:
    fontFamily: "\"Noto Sans TC\", \"PingFang TC\", \"Microsoft JhengHei\", -apple-system, BlinkMacSystemFont, \"Segoe UI\", sans-serif"
    fontSize: "36px"
    fontWeight: 600
    lineHeight: 1.15
    letterSpacing: "0"
    fontFeature: "tabular-nums"
  headline:
    fontFamily: "\"Noto Sans TC\", \"PingFang TC\", \"Microsoft JhengHei\", -apple-system, BlinkMacSystemFont, \"Segoe UI\", sans-serif"
    fontSize: "22px"
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: "0"
  title:
    fontFamily: "\"Noto Sans TC\", \"PingFang TC\", \"Microsoft JhengHei\", -apple-system, BlinkMacSystemFont, \"Segoe UI\", sans-serif"
    fontSize: "16px"
    fontWeight: 600
  body:
    fontFamily: "\"Noto Sans TC\", \"PingFang TC\", \"Microsoft JhengHei\", -apple-system, BlinkMacSystemFont, \"Segoe UI\", sans-serif"
    fontSize: "16px"
    fontWeight: 400
  label:
    fontFamily: "\"Noto Sans TC\", \"PingFang TC\", \"Microsoft JhengHei\", -apple-system, BlinkMacSystemFont, \"Segoe UI\", sans-serif"
    fontSize: "13px"
    fontWeight: 600
  wordmark:
    fontFamily: "\"Noto Sans TC\", \"PingFang TC\", \"Microsoft JhengHei\", -apple-system, BlinkMacSystemFont, \"Segoe UI\", sans-serif"
    fontSize: "18px"
    fontWeight: 700
  control:
    fontFamily: "\"Noto Sans TC\", \"PingFang TC\", \"Microsoft JhengHei\", -apple-system, BlinkMacSystemFont, \"Segoe UI\", sans-serif"
    fontSize: "0.85rem"
    fontWeight: 400
  control-md:
    fontFamily: "\"Noto Sans TC\", \"PingFang TC\", \"Microsoft JhengHei\", -apple-system, BlinkMacSystemFont, \"Segoe UI\", sans-serif"
    fontSize: "0.9rem"
    fontWeight: 400
  control-sm:
    fontFamily: "\"Noto Sans TC\", \"PingFang TC\", \"Microsoft JhengHei\", -apple-system, BlinkMacSystemFont, \"Segoe UI\", sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
  ui:
    fontFamily: "\"Noto Sans TC\", \"PingFang TC\", \"Microsoft JhengHei\", -apple-system, BlinkMacSystemFont, \"Segoe UI\", sans-serif"
    fontSize: "0.8rem"
    fontWeight: 400
  meta:
    fontFamily: "\"Noto Sans TC\", \"PingFang TC\", \"Microsoft JhengHei\", -apple-system, BlinkMacSystemFont, \"Segoe UI\", sans-serif"
    fontSize: "0.7rem"
    fontWeight: 600
    letterSpacing: "0.02em"
  fine:
    fontFamily: "\"Noto Sans TC\", \"PingFang TC\", \"Microsoft JhengHei\", -apple-system, BlinkMacSystemFont, \"Segoe UI\", sans-serif"
    fontSize: "0.65rem"
    fontWeight: 400
  dense:
    fontFamily: "\"Noto Sans TC\", \"PingFang TC\", \"Microsoft JhengHei\", -apple-system, BlinkMacSystemFont, \"Segoe UI\", sans-serif"
    fontSize: "0.95rem"
    fontWeight: 400
  wordmark-narrow:
    fontFamily: "\"Noto Sans TC\", \"PingFang TC\", \"Microsoft JhengHei\", -apple-system, BlinkMacSystemFont, \"Segoe UI\", sans-serif"
    fontSize: "1.05rem"
    fontWeight: 700
  figure-sm:
    fontFamily: "\"Noto Sans TC\", \"PingFang TC\", \"Microsoft JhengHei\", -apple-system, BlinkMacSystemFont, \"Segoe UI\", sans-serif"
    fontSize: "1.25rem"
    fontWeight: 600
rounded:
  xs: "4px"
  sm: "6px"
  md: "8px"
  lg: "12px"
  xl: "16px"
  panel: "10px"
spacing:
  "1": "4px"
  "2": "6px"
  "3": "8px"
  "4": "10px"
  "5": "12px"
  "6": "16px"
  "7": "1rem"
components:
  button-primary:
    backgroundColor: "{colors.brick}"
    textColor: "{colors.on-rail}"
    rounded: "{rounded.md}"
    padding: "0 12px"
    height: "40px"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.ink-muted}"
    rounded: "{rounded.md}"
    padding: "0 12px"
    height: "40px"
  button-cancel:
    backgroundColor: "{colors.brick-wash}"
    textColor: "{colors.brick}"
    rounded: "{rounded.md}"
    padding: "0 12px"
    height: "40px"
  button-quiet:
    backgroundColor: "{colors.recessed}"
    textColor: "{colors.rail}"
    rounded: "{rounded.sm}"
    padding: "8px 12px"
  button-signin:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.on-rail}"
    rounded: "{rounded.md}"
    padding: "10px 14px"
    height: "44px"
  button-signin-busy:
    backgroundColor: "{colors.ink-muted}"
    textColor: "{colors.on-rail}"
    rounded: "{rounded.md}"
    padding: "10px 14px"
    height: "44px"
  button-submit:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.on-rail}"
    rounded: "{rounded.md}"
    padding: "10px 16px"
    height: "40px"
  button-submit-warning:
    backgroundColor: "{colors.clay}"
    textColor: "{colors.on-rail}"
    rounded: "{rounded.md}"
    padding: "10px 16px"
    height: "40px"
  field:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "0 12px"
    height: "40px"
  rail-item:
    backgroundColor: "transparent"
    textColor: "{colors.on-rail}"
    rounded: "{rounded.sm}"
    padding: "8px 12px"
    height: "44px"
  rail-item-active:
    backgroundColor: "{colors.on-rail}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
    padding: "8px 12px"
    height: "44px"
  tab-active:
    backgroundColor: "{colors.recessed}"
    textColor: "{colors.ink}"
    padding: "10px 8px"
    height: "48px"
  paper-table:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
---

# Design System: fin-tank

## Overview

**Creative North Star: "The Daily Desk"**

fin-tank is a daily bookkeeping desk. Warm stone ground, warm paper, and a brown rail hold a Traditional Chinese ledger someone opens every day. Density is a month table and a side inspector, not a grid of metric cards. The month is the subject. Money figures use tabular numbers. Shared books stay marked and never rewrite personal tanks.

The accent is rail ink. Brick is reserved for outflows, negative amounts, the solid 記帳 button, and cancel/error states (`brick-wash` / `brick-line`). Depth is a hairline, a recessed wash on the selected row, and a scrim when a drawer covers the desk. Resting surfaces are solid. There is no backdrop blur. The one signature motion is the inspector body settling over 180ms; the content is already visible, and reduced motion removes that animation.

The shell is the same on every workspace. At 768px and up, a 220px rail carries 設定 at top, 總覽, 個人, 共享 (帳本, 投資), 排程, and 退休, with utilities at the foot. Below that, a bottom bar carries 總覽, 個人, 共享, and 更多, while 排程, 退休, and 設定 move under 更多. The side-by-side month table and 320px inspector belong to 總覽 at 1280px and up. They are not a template for every screen. The desk refuses a nocturnal translucent theme, a bright teal accent, a white-and-blue KPI card grid, and anything louder than a book opened every day.

**Key Characteristics:**

- Warm stone ground, ink text, warm paper, and hairline borders
- Rail ink as the accent; brick reserved for outflows, negative amounts, 記帳, and cancel/error states
- Flat paper; drawers cover the desk with a scrim
- Noto Sans TC, with emphasis at weight 600
- Traditional Chinese labels; the glossary names stay stable
- Selection is a recessed wash or a light block on the rail, not a glow

## Colors

The palette is a warm desk: brown-black ink, warm paper, and one brick reserved for money leaving and for recording.

### Primary

- **Rail Ink** (`{colors.rail}`): The accent. It fills the desktop rail, focus borders, and the sign-in button. It is the color family for structure, not a highlight sprinkled on cards.
- **Ink** (`{colors.ink}`): Body text, the sign-in button fill, and the stronger step of the same family. Month-desk inflows stay this color.
- **Rail Deep** (`{colors.rail-deep}`): Selected text on a quiet underline tab, a slightly lifted rail ink.

### Secondary

- **Brick** (`{colors.brick}`): Outflows on the month desk, negative amounts, the expense dot, the solid 記帳 button, and cancel/error states (via wash and line). Not the global accent.
- **Brick Wash** (`{colors.brick-wash}`) and **Brick Line** (`{colors.brick-line}`): The cancel button and the error box. The wash is a tinted ground; the words on it are brick, not a light pink.

### Tertiary

- **Settled** (`{colors.settled}`): The live sync dot, income dots, and positive amounts outside the month desk. The month table does not turn inflows green.
- **Clay** (`{colors.clay}`): Warning copy, the syncing stroke, and the fill of an edit submit. The label on that fill is on-rail.

### Neutral

- **Warm Stone** (`{colors.ground}`): The signed-in page ground. **On Rail** (`{colors.on-rail}`) is a lighter step of the same warmth: text and the selected block on the dark rail, and the label on a brick button or any other dark fill.
- **Paper** (`{colors.paper}`): The month table, the inspector, drawers, menus, fields, and the sign-in card.
- **Recessed** (`{colors.recessed}`): The selected month-desk row, the selected tank, hover on a field, the active bottom tab, and quiet button fills.
- **Hairline** (`{colors.hairline}`): The 1px edge of paper, the inspector, and drawers.
- **Faint Line** (`{colors.border-faint}`): Row rules, the mobile bar edges, and the sign-in card border.
- **Muted Line** (`{colors.border-muted}`): Ghost buttons, menu frames, and field borders that need more than a hairline.
- **Soft Ink** (`{colors.ink-soft}`): Secondary text.
- **Muted Ink** (`{colors.ink-muted}`): Column headers, inactive tabs, placeholders, and ghost labels. The tokens whose names say pale, faint, dim, or muted and point here or at brick, settled, or rail are dark text colors. They are not light pastels.
- **Scrim** (`{colors.scrim}`): The drawer overlay. Menu and dialog shadows are cut from the same ink.
- **Focus Ring** (`{colors.focus-ring}`): The 2px halo on a focused field.

### Named Rules

**The Brick Rule.** Brick is reserved for outflows, negative amounts, the solid 記帳 button, and cancel/error states (`brick-wash` / `brick-line`). It is not the accent. The accent is rail ink.

**The Pale-Is-Ink Rule.** A token named pale, faint, dim, or muted is a dark text color in this desk. Do not paint a light pastel from the name.

**The Dark Label Rule.** A fill of ink, rail ink, muted ink, or clay takes an on-rail label. Body text is the same ink, or too close to clay to read.

## Typography

**Display Font:** Noto Sans TC (PingFang TC, Microsoft JhengHei, then the system sans)
**Body Font:** Noto Sans TC (the same stack)
**Label/Mono Font:** The same stack. An invite code may drop to monospace; that is a field exception, not a second brand face.

**Character:** One Traditional Chinese gothic, used quiet and close. Emphasis is weight 600. The product name on the rail is weight 700. There is no display serif and no separate Latin display face. 水箱, 交易流水, 共享帳本, 共享投資簿, and 新增 are product words, not a type style.

### Hierarchy

- **Display** (600, 36px, line-height 1.15, tabular numbers): The open tank balance in the inspector. It is a figure, not a marketing hero.
- **Headline** (600, 22px, line-height 1.3): The month heading on the desk. Below 768px that heading is 18px.
- **Title** (600, 16px): Rail destinations and the inspector tank name. The rail wordmark is 18px at weight 700. The mobile wordmark is 1.05rem at weight 700.
- **Body** (400, 16px): Month-table cells. Inspector lines and most panel copy sit at 0.85rem. Controls use 0.75rem, 0.85rem, or 0.9rem from the token ramp.
- **Label** (600, 13px): Month-table column headers, in muted ink. Field labels are 0.75rem. Section titles in a form are 0.7rem at weight 600 with a 0.02em tracking.
- **Control ramp:** 0.65rem, 0.7rem, 0.75rem, 0.8rem, 0.85rem, 0.9rem, 0.95rem, and 1.05rem are the sizes panels already use. 1.25rem is a small figure. These sit under the desk sizes above. They are not a second family.

### Named Rules

**The One Face Rule.** Set Noto Sans TC, then PingFang TC, then Microsoft JhengHei, then the system sans. Emphasis is weight 600, never 650. Do not introduce a second display face.

**The Tabular Money Rule.** Amounts use tabular numerals. On the month desk, an inflow stays ink and an outflow turns brick.

**The Glossary Rule.** Keep 水箱, 交易流水, 共享帳本, 共享投資簿, and 新增 as Traditional Chinese product words. Do not restyle them into a tracking treatment or another face.

## Layout

The signed-in app is a full-viewport shell. From 768px up, every workspace is a row: a collapsible rail (220px expanded, 64px icon-only collapsed; auto-collapses below 1024px and auto-expands at 1024px and up, with a manual top toggle) and a fluid main column. The rail is top to bottom: the Fin Tank wordmark and collapse toggle, 快速搜尋, 設定 (`/settings`), 總覽, 個人, 共享 (帳本, 投資), 排程, 退休, then a foot group (匯率表, sync, the person, 登出). Rail padding is 18px 12px 16px (18px 10px 16px when collapsed). Items are at least 44px tall.

Below 768px the rail is gone. A paper header holds the wordmark and the sync control. The main column fills what remains. A paper bottom bar, at least 48px tall, is 總覽, 個人, 共享, 更多. The routes `/schedule`, `/retirement`, and `/settings` redirect to `/more?tab=schedule|retirement|settings`.

總覽 is the daily desk, not the shell law. Its main pad is 18px 22px 28px (14px 12px 8px below 768px). The month heading and 記帳 sit on one row. The table follows. At 1280px and up the desk becomes two columns: the month, and a 320px inspector on the right. Below 1280px the inspector stacks under the table with a top hairline instead of a left one. Selecting a row or a tank fills that pane without a route change.

The spacing ramp is 4, 6, 8, 10, 12, 16px, then 1rem. Use it for controls and stacks. Desk page padding is the exception above, not a new step. Touch targets that people hit with a thumb (rail items, bottom tabs, 記帳, inspector rows, the mobile primary) are at least 44px. The shared control height is 40px.

### Named Rules

**The Shell Break Rule.** From 768px up every workspace uses the collapsible rail (220px expanded at 1024px+, 64px icon-only collapsed below 1024px or via manual toggle) with 設定, 總覽, 個人, 共享 (帳本, 投資), 排程, and 退休, plus utilities at the foot. Below 768px the bottom bar is 總覽, 個人, 共享, and 更多, while 排程, 退休, and 設定 live under 更多.

**The Desk Split Rule.** Only 總覽, and only from 1280px up, places the month table beside a 320px inspector. Below that the inspector stacks under the list. Do not turn that split into the layout of every workspace.

## Elevation & Depth

The desk is flat. Paper, the rail, and the page ground do not cast shadows. A selected row is a recessed wash. A resting panel border is a 1px hairline, with no shadow. When a drawer covers the desk, a scrim dims the page and the panel may cast that same scrim as a soft shadow. Menus and the small confirm panel do the same. That shadow is coverage, not a lifted card style.

The inspector body is the signature motion: 180ms, `cubic-bezier(0.16, 1, 0.3, 1)`, from opacity 0.72 and 6px down, to fully visible and unshifted. The content is visible without the animation. `prefers-reduced-motion: reduce` sets that animation to none. Drawers still use a 0.3s slide. The sync mark spins at 0.8s while work is in flight. Reduced motion does not restyle the desk.

The sign-in screen is separate from the stone ground: a solid paper card on a quiet wash from paper to the recessed tone. The card does not blur what is behind it.

### Shadow Vocabulary

- **None** (`box-shadow: none`): Resting paper, the rail, the month table, and the inspector.
- **Drawer** (`box-shadow: -8px 0 32px 0 var(--ft-overlay-scrim)`): The side drawer while it covers the desk. The overlay itself is the scrim.
- **Menu** (`box-shadow: 0 8px 24px var(--ft-overlay-scrim)`): A small overflow or add menu on paper.
- **Confirm** (`box-shadow: 0 12px 32px var(--ft-overlay-scrim)`): The compact confirm panel.
- **Field focus** (`box-shadow: 0 0 0 2px var(--ft-focus-ring)`): A focused or open field. This is a ring, not elevation.

### Named Rules

**The Flat Desk Rule.** Resting paper and the rail stay flat. Separate them with a hairline or a recessed wash. Reach for the scrim only when a layer covers the desk.

**The Visible First Rule.** Inspector content is readable before it moves. The settle is 180ms from opacity 0.72 and `translateY(6px)`. Reduced motion disables that animation and leaves the content in place.

## Shapes

Corners are short. Dense chips and the smallest form buttons use 4px. The month table, the selected rail block, rail utilities, and quiet panel buttons use 6px. Standard buttons, fields, the error box, and menus use 8px. Some grouped sheets, including a tank card and a member panel, use 10px. Lighter grouped panels use 12px. The sign-in card uses 16px. Nothing in the shell is a capsule. The sync state is an 8px disc. A category kind is a 6px disc. Borders are 1px and solid.

### Named Rules

**The Short Radius Rule.** Use 4px on a dense chip, 6px on the table and the rail mark, 8px on controls and fields, 10px or 12px on a grouped panel, and 16px on the sign-in card. Do not turn a selected destination into a pill.

## Components

Controls feel like desk tools: solid when they record, quiet when they sit in a list, and labeled in words on the rail. Primary recording is brick. Sign-in is ink. Everything else stays on paper.

### Buttons

- **Shape:** Standard controls are 8px, 40px tall, padding 0 12px, weight 600, label size 0.75rem. Disabled shared buttons drop to opacity 0.85 and a default cursor.
- **Primary (記帳):** Solid brick, 1px brick border, on-rail text. The desk copy also forces a 44px minimum height. This is the only brick button.
- **Hover / Focus:** The brick button has no separate hover fill. Focus uses the page rule: 2px rail-ink outline, 2px offset.
- **Ghost:** Transparent, 1px muted line, muted ink, weight 500. Used for a quiet action such as the mobile sync control.
- **Cancel:** Brick wash, brick line, brick text, 40px, 8px radius. This is a tinted ground with dark brick words, not a pale button.
- **Quiet:** Recessed fill, hairline border, rail-ink text, weight 600, 6px radius, padding 8px 12px. A panel action that must not compete with 記帳.
- **Sign-in:** Solid ink, on-rail text, no border, 8px radius, at least 44px, padding 10px 14px. While the form is busy the fill becomes muted ink and the label stays on-rail. Do not paint this button brick.
- **Submit:** Solid ink, on-rail text, no border. This is 建立, 儲存, 新增, and an invite. An edit that replaces a record uses clay with the same on-rail label. A disabled submit that sits on a muted line keeps ink text, because on-rail would disappear on that tan. This is not the brick 記帳 button.

### Chips

- **Style:** A short category mark uses the recessed wash and rail-ink text. It is a label, not a filter bar.
- **State:** Income and expense are 6px discs, settled and brick. They sit beside a word; they do not replace it.

### Cards / Containers

- **Corner Style:** The month table is 6px. The sign-in card is 16px. Inline form panels are 8px.
- **Background:** Paper. The page behind signed-in work is warm stone. The sign-in page washes from paper to recessed and centers one solid card (max-width 380px, padding 28px 24px, 1px faint line).
- **Shadow Strategy:** None on the table, the inspector, or the sign-in card. See Elevation for drawers and menus.
- **Border:** 1px hairline on the table and the inspector. 1px faint line on the sign-in card.
- **Internal Padding:** Table cells 8px 12px. Inspector 16px 18px 28px.

### Inputs / Fields

- **Style:** Paper fill, 1px hairline, 8px radius, 40px tall, padding 0 12px, text at 0.9rem in ink. Sign-in fields use the same paper and an 8px radius with a muted line and padding 10px 12px.
- **Focus:** Border becomes rail ink and a 2px focus ring appears. The page focus outline is the same ink at 2px with a 2px offset.
- **Hover:** The field wash shifts to recessed and the border stays a hairline.
- **Error / Disabled:** Errors sit in a brick-wash box with brick text and a brick line, 8px radius, padding 10px 12px. A disabled select drops to opacity 0.5. Below 768px, text fields, textareas, and selects are 16px so focus does not zoom the page.

### Navigation

- **Desktop rail:** 220px expanded / 64px collapsed (180ms ease width transition, disabled under `prefers-reduced-motion: reduce`), rail ink, on-rail type and icons. Destinations are icons + words at 16px, weight 600, at least 44px, padding 8px 12px, radius 6px (centered icon-only with `aria-label` and `title` when collapsed). The active item is an on-rail block with ink text. Inactive items are bare. Foot actions are full width, on-rail text, transparent fill, a 1px line mixed from on-rail at 28%, radius 6px, 14px type, at least 44px. Sync is a word plus an 8px disc: settled when live, brick when offline, clay stroke while spinning.
- **Mobile bar:** Paper, faint top line. Four equal words at 0.85rem, weight 600, at least 48px. Active is ink on recessed. Inactive is muted ink. There is no icon row.

### Tank Inspector

The right-hand pane, 320px from 1280px up and stacked below that. Paper, hairline against the month, padding 16px 18px 28px. The tank name is 16px weight 600. The balance is 36px weight 600, tabular. Lines are 0.85rem with faint rules and at least 44px when they are buttons. The current tank takes the recessed wash. Shared books sit under the heading 不進水箱 and read 共享帳本 · 不進水箱 or 共享投資簿 · 不進水箱. They link out. They are not tanks. The body settles in 180ms as described in Elevation. Empty, the pane says to pick a row or a tank.

## Do's and Don'ts

### Do:

- **Do** keep signed-in surfaces on warm stone, ink text, and warm paper, separated by the hairline.
- **Do** use rail ink as the accent, including focus and the sign-in button.
- **Do** reserve brick for outflows, negative amounts, the solid 記帳 button (with on-rail text), and cancel/error states (`brick-wash` / `brick-line`).
- **Do** label an ink, rail, muted-ink, or clay fill with on-rail.
- **Do** keep the collapsible rail (220px expanded / 64px collapsed) from 768px up and the four-word bottom bar below it, on every workspace.
- **Do** put the 320px inspector beside the month table only from 1280px up, and stack it under the table below that.
- **Do** leave inspector content visible, and honor reduced motion by dropping the 180ms settle.
- **Do** set amounts in tabular numerals, and keep month-desk inflows in ink.
- **Do** mark shared books 不進水箱. Shared splits never post into personal tanks.
- **Do** keep the interface in Traditional Chinese and keep 水箱, 交易流水, 共享帳本, 共享投資簿, and 新增 stable.

### Don't:

- **Don't** build a nocturnal translucent theme, a backdrop blur, or a bright teal accent.
- **Don't** build a white-and-blue KPI card grid or a giant net-worth hero.
- **Don't** treat brick as the global accent, and don't paint month-desk inflows brick or green.
- **Don't** read a token named pale, faint, dim, or muted as a light pastel. Those values are dark text.
- **Don't** set a dark fill's label to the body text color. Ink on ink, and ink on clay, cannot be read.
- **Don't** swap in a geometric display face, and don't set a weight of 650.
- **Don't** turn the 總覽 split into the layout of 個人, 共享, 排程, or 退休.
- **Don't** present 共享帳本 or 共享投資簿 as personal tanks.
- **Don't** put a hard offset shadow on resting paper. Resting surfaces stay flat.
- **Don't** hide resting content behind an entrance animation. The inspector settle starts from opacity 0.72.

## Theme Presets (`170-theme-presets`)

Fin Tank supports three curated token-driven appearance presets defined solely in `apps/web/theme/ft-token-values.ts` and emitted as `:root` plus `[data-theme="..."]` CSS custom-property blocks by Panda CSS. The warm-paper palette documented above is preserved verbatim as the `warm-paper` preset.

| Preset ID | Display Name | Character | Rail (`theme-color`) | Canvas (`--ft-page-bg`) | Surface (`--ft-surface`) | Accent (`--ft-accent`) |
| --- | --- | --- | --- | --- | --- | --- |
| `water-drop` *(default)* | Water Drop / 澄澈水滴 | Crisp misty-blue canvas, clean white surfaces, deep ocean rail, cerulean accent | `#0f2438` | `#e6f0f7` | `#ffffff` | `#0369a1` |
| `deep-reservoir` | Deep Reservoir / 靜謐蓄水池 | Calm slate-blue canvas, cool-ivory cards, deep slate-teal rail, muted ocean-teal accent | `#122933` | `#d8e4e8` | `#f3f7f8` | `#0f766e` |
| `warm-paper` | Warm Paper / 暖紙本 | Classic warm stone canvas, cream paper cards, dark espresso rail | `#2c241e` | `#d7c3ab` | `#f1e6d8` | `#2c241e` |

- **Pre-paint cache:** `apps/web/index.html` reads `localStorage["ft-theme"]` synchronously before React mounts and updates `<html data-theme="...">` and `<meta name="theme-color">`.
- **Cross-device sync:** Authenticated users persist `users.theme` in D1 via `GET /api/auth/me` and `PATCH /api/auth/me`.
- **Brand icons:** `favicon.svg`, `apple-touch-icon.png` (180×180 opaque `#0f2438`), `pwa-192x192.png`, `pwa-512x512.png`, and `shortcut-record-192x192.png` use the cohesive Fin Tank water-drop emblem on `#0f2438` (with `?v=2` cache-busting query strings in `index.html` and the PWA manifest).
