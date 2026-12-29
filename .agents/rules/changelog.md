# Changelog on every main commit

## Required

Whenever you create a git commit that will land on **`main`** (direct commit on `main`, or a PR merge into `main`):

1. **Update [`CHANGELOG.md`](CHANGELOG.md) in the same commit** (or in the merge commit / a follow-up on the same PR before merge).
2. Put new work under `## [Unreleased]` while developing on a branch; when landing on `main`, move entries under a `## YYYY-MM-DD` heading (commit date, Asia/Taipei if ambiguous).
3. Each new bullet includes a conventional type section (`Added` / `Changed` / `Fixed` / `Docs` / `Chore` / `Refactor` / `Removed` / `Security`) and a user-facing summary. **Do not add new commit-SHA links.** A commit cannot contain its own hash, and a bot that stamps SHAs onto `main` races with other merges.
4. Trace new work with the **pull request number**, which stays stable after `gh pr create`. Format: ``- summary（[#48](https://github.com/timoyan/fin-tank/pull/48)）``. Add that link on the PR branch after the PR exists, in a follow-up commit **without** `[skip ci]` (a `[skip ci]` tip skips the whole `pull_request` workflow). Direct commits on `main` have no PR number — leave the summary unlinked. Do not rewrite historical SHA links already on `main`.

## Do not

- Skip CHANGELOG for “tiny” or “docs-only” commits on `main` — still add a `Docs` / `Chore` line.
- Skip CHANGELOG when a UI action says “commit only these staged files” — still include `CHANGELOG.md` in the **same** commit, or land a follow-up CHANGELOG commit **before** push.
- Rewrite unrelated historical entries.
- Replace CHANGELOG with only `git log` paste; keep categorized bullets.
- On Windows PowerShell, rewrite `CHANGELOG.md` via `Set-Content` without UTF-8 encoding (causes mojibake). Edit with ApplyPatch／StrReplace; see [shell-encoding.md](shell-encoding.md).

## When the user asks to commit

1. Stage CHANGELOG updates with the code (preferred: same commit as the change).
2. If you forgot CHANGELOG before committing, fix in the next commit immediately and note it — never land on `main` without a CHANGELOG line for that work.
3. Do not amend or rebase to insert a commit SHA. After the PR exists, append the PR link and push it without `[skip ci]`.

## Reference

Full history and policy intro: root `CHANGELOG.md`. Roadmap: `docs/roadmap.md`. Doc layout: `docs/README.md`. New features: Spec Kit (`specs/`).
