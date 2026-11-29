# Killboard Core checkpoint — 2026-11-29

## Current release and primary

- Primary worktree: `C:\Users\Trevor\.codex\worktrees\phase3-item-chapters-reset`; branch `codex/killboard-core-primary`.
- Deployed `origin/main`: `705fe94104cb237a07c6eb3af36bf374ac87c4ce` (`feat: add reset filters to guild register and storylines`). Feature workflow 46302371944 succeeded.
- KC-026 Guild Register and KC-027 Storyline Reset Filters are deployed and production-verified. Guild Register: 25 default rows, Kingsmen filter: one row, reset restored defaults. Greenskin Storyline #1: 36 entries, populated search and immediate reset verified; unrelated query state is preserved. Desktop/tablet/phone layouts passed without document overflow.
- Master workload: 75 requirements; 29 verified complete, 29 outstanding, 17 API/external dependencies. KC-028 remains Outstanding and is the next task.
- KC-028: inspect the Ranked Leaderboard selectors once, determine whether Reset Filters is required, implement only if criteria apply, and verify actual behavior/responsive layouts. Then continue KC-029 route inventory; Scenario detail reference is KC-030.
- Current primary has unrelated preserved local edits in `AGENTS.md` and `CONTINUOUS_IMPROVEMENT.md`; `KILLBOARD_CORE_MASTER_WORKLOAD.json`, this checkpoint and the production release record are being updated. No KC-028 code has been started. Keep these unrelated edits untouched.
- No worktree was created or removed. Gear Preview and its rollback documentation remain authorized and unchanged.

## Verification and deployment notes

- Exact KC-026/027 candidate passed `npm test` and `git diff --check` before release. Existing local Playwright evidence remains in `%TEMP%` as `kc026-guild-register-{desktop,768,390}.png` and `kc027-storyline-{desktop,768,390}.png`.
- Production Playwright verified immediate resets and populated records at desktop, tablet and phone sizes. Deep-link HTML requests return the static host's configured 404 fallback while the SPA hydrates and loads route data; no application data requests failed or page errors occurred.
- Reuse the working Playwright configuration in `AGENTS.md`; close browser sessions after checks.
## Historical recovery inventory (captured at the 2026-11-29 consolidation checkpoint)

The following inventory is retained as preservation context from the prior primary-baseline audit. Do not repeat or treat it as a fresh status report unless a concrete discrepancy appears.

There are 24 registered Git worktrees (23 Killboard DEV-02, one DEV-03 Gear Preview rollback validation); none has commits ahead of fetched `origin/main`. All remain intact. Ten are clean. Dirty worktrees and treatment:

- `C:\Users\Trevor\.codex\worktrees\phase3-instance-runs\equipment-phase2-main-release` — stale detached snapshot, 19 modified tracked files plus workload/checkpoint files. Its principal application files are already byte-identical to current `main`; local differences include superseded or potentially regressive shared CSS/locale changes. Preserve as-is; do not copy wholesale.
- `C:\Users\Trevor\.codex\worktrees\phase3-release-candidate-2026-11-29`, `phase3-quests\equipment-phase2-main-release`, `phase3-scenarios\equipment-phase2-main-release`, and `C:\Users\Trevor\Documents\Codex\2026-11-24\killboard\work\equipment-phase2-main-release` — overlapping copies of the stale snapshot; preserve, do not merge wholesale.
- `C:\Users\Trevor\.codex\worktrees\phase3-guild-register-reset` and `phase3-storyline-reset` — verified, unique single-file Reset Filters candidates; queued as KC-026 and KC-027.
- `C:\Users\Trevor\.codex\worktrees\phase3-source-reset-candidate` — unique `src/components/item/ItemDrops.tsx` change retained for later review. Its Creature Vendor Items change matches deployed `main`.
- `C:\Users\Trevor\Documents\Codex\2026-11-24\killboard\work\dalen-killboard-release` — preserve 29 untracked MYP texture files. Equipment-set files and most tracked feature edits are present on current `main`; its Gear Preview rollback document remains preserved.
- `C:\Users\Trevor\Documents\Codex\2026-11-24\killboard\work\gear-preview-rollback-validation` — DEV-03 has 92 staged rollback-rehearsal paths. Do not inspect-modify, stage, stop its server, or merge its rehearsal into Killboard.
- Other dirty reset/release snapshots contain already-deployed changes or stale documentation; keep them untouched until an exact unique delta is required.

No worktree has been deleted, cleaned, reset, overwritten or staged. The only reconciliation so far is the new named branch at deployed `main`, reviewed single-lead instructions, the canonical workload copy, and the DEV-02 project-board path update.

## Processes

Three DEV-02 Vite servers tied to inactive recovery copies were verified and stopped: old primary port 3013 (PID 73588), Quest candidate port 3022 (PID 81420), and Character Scenario summary port 3024 (PID 50204). Preserve the separate DEV-03 Gear Preview server and all unrelated project processes. No Playwright browser was left open.

## Verification evidence

- DCC project tests previously passed: 12 unit tests and Python compilation. Public/admin dashboard previously rendered all 75 requirements at desktop/tablet/phone; in-chat browser was unavailable, so headless Playwright was used.
- Dashboard verification completed once against the live public state and prior rendered capture; the authoritative workload and progress are reflected. Result receipts for EXEC-00 issues #9 and #10 were submitted successfully. KC-026 browser evidence: desktop 1440×960 (25 default rows; Kingsmen filter returns one; reset immediately restores default URL/controls/results), tablet 768×1024 and phone 390×844 (no document overflow; phone table scrolls within its container); zero browser errors or failed requests. Screenshots are in `%TEMP%` as `kc026-guild-register-desktop.png`, `kc026-guild-register-768.png`, and `kc026-guild-register-390.png`.
- Keep one project-owned browser session at a time, use the documented Playwright configuration, and close browser and temporary server in `finally`.
