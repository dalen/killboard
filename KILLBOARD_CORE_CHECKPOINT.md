# Killboard Core checkpoint — 2026-11-29

## Current release and primary

- Primary worktree: `C:\Users\Trevor\.codex\worktrees\phase3-item-chapters-reset`; branch `codex/killboard-core-primary`, based on deployed main `74197d7`.
- Deployed KC-026/027 feature commit: `705fe94104cb237a07c6eb3af36bf374ac87c4ce`; GitHub Actions Build and Deploy run `46302371944` succeeded. Workload/release-record commit `74197d7ad7c056e3b48d6060df81884fc8db8361`; workflow `46302795322` succeeded. Production verification is complete.
- Current workload: 75 recorded requirements; 74 actionable, 29 verified complete (39.2%), 26 outstanding, 17 API/external, 2 implemented awaiting verification, 1 in development, and 1 retired. Retired work is separately counted and excluded from completion.
- EXEC-00 instruction #13 permanently retires Ranked Leaderboard and Ranked gameplay. KC-028 is `Retired — Out of Scope`; keep its local `src/pages/RankedLeaderboard.tsx` edit untouched as inactive recovery. Do not test, restore, release, or deploy it. Existing production routes/code remain unchanged. Ordinary Scenario leaderboards remain in scope.
- KC-029 non-Ranked route audit is implemented locally and awaiting production verification. The remaining missing reset was the Storylines catalogue search. Its shared reset passed populated Playwright on desktop/tablet/phone: 9 default cards, 2 filtered Greenskin cards, reset restored all 9 and disabled; no browser errors, failed requests or horizontal overflow. `npm test` and `git diff --check` passed. EXEC-00 #13 does not authorize new production deployment.
- Release policy: routine verified Killboard batches in the active queue are authorized for commit, push and deployment without another approval prompt. Keep release scopes separate and preserve all unrelated local work, the inactive KC-028 edit, Gear Preview, its rollback procedure and untracked textures.

## Verification and resume point

- KC-026/027 production checks: Guild Register returned 25 default rows; Kingsmen filter returned one row and reset restored defaults. Greenskin Storyline #1 showed 36 entries; populated search and immediate reset preserved unrelated query state. Desktop/tablet/phone checks passed without document overflow or failed application data requests.
- Dashboard update issue recorded for DEV-01: the running Command Center loader predates retired-status support and reports the workload as missing/0. Updated DCC source and its 12-test suite passed, but no dashboard process was restarted or stopped. Do not repeat dashboard investigation in DEV-02.
- Storylines change: `src/pages/Storylines.tsx` uses the existing shared Reset Filters control and immediately clears its local search; populated browser verification is complete (9 default records, 2 matching records, all 9 restored on reset at desktop/tablet/phone). It remains locally implemented, not production-deployed.
- KC-030's populated Scenario visual reference is implemented and verified on Garden of Morr, scenario `03c367ae-7d2a-430d-9ebf-b3c70c351fbf` (10 rows; Order 40, Destruction 115). Desktop/tablet/phone layouts, time-zone URL state, tab navigation and browser back/forward passed headless Playwright. No request failures or page errors. The interactive in-chat browser is unavailable; desktop/tablet/phone screenshots were presented inline: `%TEMP%\kc030-scenario-redesign-desktop.png`, `kc030-scenario-redesign-tablet.png`, `kc030-scenario-redesign-phone.png`. Keep broader panel rollout queued until new visual direction.
- KC-031 added reusable `WarhammerPanel` and applied it to the Scenario header, scoreboard, team composition and leader panels. `npm test`, populated desktop/tablet/phone rendering, URL state, navigation and history checks passed. Equivalent page render scales at 75%, 80%, 100%, 125%, 150%, 175% and 200% passed with the shared image frame intact; screenshots at `%TEMP%\kc031-render-125.png` and `kc031-render-175.png` were inspected. Headless browser UI shortcuts do not alter chrome zoom, so these are device-scale and matching CSS viewport renders. No request failures or page errors.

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
