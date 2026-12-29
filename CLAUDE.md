# Project Instructions (Claude Code)

This repository follows [Spec-Driven Development (SDD)](https://github.com/github/spec-kit).
All workflow policies, role definitions, and capability tier routing are defined in:
👉 **[.agents/AGENTS.md](.agents/AGENTS.md)**

## Quick Reference
- **Multi-pane role collaboration (mandatory)**: [`.agents/rules/herdr-role-collaboration.md`](.agents/rules/herdr-role-collaboration.md) — check Orca first (`orca terminal list` / `orca agent list`), then Herdr; delegate implementer / checker / reviewer when live.
- **Workflow Pipeline**: `specify → clarify → plan → tasks → analyze → implement`, then `review-code` before `converge`.
- **Principles**: Spec-first. Always specify requirements in `specs/*/spec.md` before coding.
- **Autonomy**: Day-to-day implementation is autonomous; pause after clarify/analyze only when issues remain. After implement, dispatch live matching `agent-roles` agents if present; do not auto-start panes.
