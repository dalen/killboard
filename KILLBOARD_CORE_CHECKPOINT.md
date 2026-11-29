# Killboard Core checkpoint — 2026-11-29

## Current release and primary

- Primary worktree: `C:\Users\Trevor\.codex\worktrees\phase3-item-chapters-reset`; branch `codex/killboard-core-primary`, based on deployed main `4ea0fbef4d66b802e3257edc51628d551254582b`.
- Deployed KC-026/027 feature commit: `705fe94104cb237a07c6eb3af36bf374ac87c4ce`; GitHub Actions Build and Deploy run `46302371944` succeeded. Workload/release-record commit `74197d7ad7c056e3b48d6060df81884fc8db8361`; workflow `46302795322` succeeded. Production verification is complete.
- Current workload: 75 recorded requirements; 74 actionable, 32 verified complete (43.2%), 25 outstanding, 17 API/external, and 1 retired. Retired work is separately counted and excluded from completion.
- EXEC-00 instruction #13 permanently retires Ranked Leaderboard and Ranked gameplay. KC-028 is `Retired — Out of Scope`; keep its local `src/pages/RankedLeaderboard.tsx` edit untouched as inactive recovery. Do not test, restore, release, or deploy it. Existing production routes/code remain unchanged. Ordinary Scenario leaderboards remain in scope.
- KC-029 non-Ranked route audit and Storylines catalogue Reset Filters are deployed in `e373e3b5487de50d0f0fad50ced5d3e4c7a2c03f`; GitHub Actions run `46308467502` succeeded. Production populated Playwright confirmed 9 default cards, 2 Greenskin matches, reset immediately restored all 9 and disabled, and desktop/tablet/phone layouts had no browser errors, failed requests or horizontal overflow.
- Release policy: routine verified Killboard batches in the active queue are authorized for commit, push and deployment without another approval prompt. Keep release scopes separate and preserve all unrelated local work, the inactive KC-028 edit, Gear Preview, its rollback procedure and untracked textures.

## Verification and resume point

- KC-026/027 production checks: Guild Register returned 25 default rows; Kingsmen filter returned one row and reset restored defaults. Greenskin Storyline #1 showed 36 entries; populated search and immediate reset preserved unrelated query state. Desktop/tablet/phone checks passed without document overflow or failed application data requests.
- Dashboard update issue recorded for DEV-01: the running Command Center loader predates retired-status support and reports the workload as missing/0. Updated DCC source and its 12-test suite passed, but no dashboard process was restarted or stopped. Do not repeat dashboard investigation in DEV-02.
- Storylines change: `src/pages/Storylines.tsx` uses the existing shared Reset Filters control and immediately clears its local search; deployed and production-verified in `e373e3b5487de50d0f0fad50ced5d3e4c7a2c03f`.
- KC-030's populated Scenario visual reference is deployed in `aadd107c13448f631d8e802fce414586024719d6` and verified on Garden of Morr, scenario `03c367ae-7d2a-430d-9ebf-b3c70c351fbf` (10 rows; Order 40, Destruction 115). Desktop/tablet/phone layouts, time-zone URL state, tab navigation and browser back/forward passed headless Playwright. Production had no request failures or page errors. Direct deep-link navigation returns a 404 document status from the static host fallback, but the fallback loads the SPA route and populated data successfully. Production screenshots: `%TEMP%\scenario-panels-prod-desktop.png`, `scenario-panels-prod-tablet.png`, `scenario-panels-prod-phone.png`.
- KC-031 reusable `WarhammerPanel` shipped with the Scenario reference in `aadd107c13448f631d8e802fce414586024719d6`; GitHub Actions run `46309129143` succeeded. Production visual check confirmed the frame on the header and content panels at desktop/tablet/phone with 9 panels, no overflow, page errors or failed requests. Local render scales equivalent to 75%, 80%, 100%, 125%, 150%, 175% and 200% were checked; these use matching CSS viewport/device scale factors because browser chrome zoom is unavailable in headless mode. 125% and 175% screenshots were inspected.
- KC-032 first family deployed in `de3516f2cf0f6bbb843d2ddd1499e9dec30714ea`; GitHub Actions run `46310127995` succeeded. Shared ScenarioList outcomes and results/pagination use WarhammerPanel across public, character and guild routes. Production verified 2 framed panels and populated results at desktop/tablet/phone without overflow, errors or failed requests. Local tier URL/reset checks passed. The static SPA fallback returns HTTP 404; a cache-busting query was used because an earlier cached fallback served the previous bundle.
- KC-032 Skirmish detail panels deployed in `4ea0fbef4d66b802e3257edc51628d551254582b`; GitHub Actions Build and Deploy run `46311339386` succeeded. Production populated match `/skirmish/42ad911a-ef39-4817-9075-3eea1fb3ad52` rendered 9 shared framed panels and 25 scoreboard rows at desktop/tablet/phone (1440/768/390px), without page errors, failed requests or document overflow. Kills/Scoreboard navigation passed. Production screenshots: `%TEMP%\skirmish-prod-desktop-final.png`, `skirmish-prod-tablet-final.png`, `skirmish-prod-phone-final.png`. The first cached deep-route load returned the old bundle; a fresh browser cache and navigation from `/skirmishes` confirmed the deployed render.
- Resume KC-032 with the next related page family using the existing WarhammerPanel; leave Ranked, Gear Preview, its rollback process and unrelated local work untouched.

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
