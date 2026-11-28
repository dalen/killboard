# Gear Preview Current Task

Updated: 2026-11-27

## Active milestone

Milestone 1 — career-specific equipment selection and switching. Current focused task: restore the ScryTome-like camera range without changing the character-window layout.

## Exact next action

In `GearPreview.tsx`, fix the camera limits: current `minDistance=1.02×fitDistance` blocks close zoom and `maxDistance=1.4×fitDistance` allows only a small range. Preserve fitted default and player camera state across equipment, dye and appearance updates; fit explicitly for initial character, career/import, Fit Character and Reset. Use a broad zoom range informed by documented ScryTome `0.05–8×` fitted distance, but cap this implementation's close limit so the Knight's boots remain near the bottom while torso/armour enlarge and the crest may slightly clip. Add one combined camera regression script; verify the current Knight of the Blazing Sun in Sovereign at both extremes, reset and appearance/equipment changes. Keep the golden background and stone default. After camera verification, resume the item-ID metadata filter and set short-label corrections below.

## Confirmed source facts

- ChatGPT review of published checkpoint `0cb13a949a5b0beeb13798c786f7e3283217a5de` identified the exact defect: `weaponOptionsFromCatalog`'s `itemMatchesKind` ignores `spec.main.twoHanded`; matrix compatibility currently compares a fallback stance, so missing (`undefined`) matrix entries are accepted.
- Authorized Wartool source: `C:\Users\Trevor\Documents\Codex\wartool2-tome-subtype-filter\wartool2\src\admin\preview\cast\castLoadouts.ts`. `kindFilter` filters `career_hasflags`, optional `twoHanded`, and raw slot/type alternatives. Never infer handedness from names, model names, or animation stance.
- Authorized Wartool DevAPI `Items` schema explicitly exposes `id`, `twoHanded`, `career`, `skills`, `type`, and `slotId`; this supplements the public Killboard GraphQL schema, which lacks `twoHanded`. Read-only KotBS query confirmed Greatsword data is marked `twoHanded: true`, while Longsword and Heater shields are `false`. Item career/skill masks are authoritative.
- Authorized DevAPI snapshot was captured into `scripts/data/wartool-held-items.v1.jsonl` (20,414 live-ready held-slot entries, tuple fields `[id,careerMask,skillFlags,typeId,slotId,twoHanded]`). `scripts/generate-gear-preview-weapon-metadata.cjs` compiles the minimal source map, but output has not yet been generated or wired into the renderer. This snapshot and generator are incomplete implementation work, not verification.
- Current local `gearPreviewWeaponLoadouts.ts` already contains Wartool-derived career skill masks, item types, slots and one/two-hand loadout specs. Keep its rules and require each actual item to match these rules plus Wartool item metadata.
- `GearPreview.tsx`: `weaponOptionsFromCatalog` near line 1572; `itemMatchesKind` near 1576; matrix test near 1597; armour `catalogOptions` near 1521. `getWeaponStance` currently falls back to `'un'`; compatibility must instead require a defined, non-`un` stance.
- Source-backed labels are in `public/gear-preview/old-world-armour-index.v1.json`; selector labels must be canonical short names (e.g. Vale-Walker, Bloodlord, Sovereign, Warlord). Preserve complete identities in state and source data.

## Completed work / latest evidence

- Generic Slayer missing appearance model is isolated per part; one unpublished hair asset still falls back and remains a known defect. Do not restart that audit unless a new reproducible failure requires it.
- Current weapon builder still matches the user's reported 2H/shield defect. No correction has yet been verified.
- The DevAPI `Items` schema was read-only verified on 2026-11-27. A career-filtered KotBS query returned 626 records. The implementation export contains only held-slot records (20,414 rows), not unrelated item slots.
- Read `SCRYTOME_TECHNICAL_HANDOFF.md` before any future ScryTome investigation. Current source-backed camera evidence is documented there: viewer chunk, 0.58-radian paper-doll FOV, projected visible-mesh fit, 42px lower band, 12% upper protrusion, damping 0.1 and 0.05–8× fitted distance. The first page wait was incomplete; a subsequent 25-second load rendered the character. Its -1500 wheel screenshot confirms strong zoom but clips both head and boots, so our acceptance cap must be tighter.
- Last known static validation before this task: `npx tsc --noEmit` and `git diff --check` passed. Existing focused script: `node scripts/gear-preview-verify-weapon-pose.cjs`. Do not repeat full suite.
- Workload tracker remains authoritative: 18/64 verified (28.1%).

## Continuity, restrictions and review

- Worktree: `C:\Users\Trevor\.codex\worktrees\gear-preview-emissaryx\killboard-emissaryx`; local preview: `http://127.0.0.1:4176/character/645193/gear-preview#gearpreview=animate=0`.
- Latest checkpoint: `0cb13a949a5b0beeb13798c786f7e3283217a5de`. Current worktree is detached; preserve other worktrees and never move their branch pointers.
- Stable Developer Preview remains an intermediate milestone. Keep golden background and stone platform as defaults. No merge/deploy; do not include unfinished implementation in documentation-only commits.
- ChatGPT review contributions already integrated selectively: catalogue generator `41ba30bcc025660d4a977445637ded66dd73a95e`, its handoff `24ec30918869413f859b5401a43ca7f8325d4d5b`, and weapon pose `056c184313efb65ac24ef366c5ba155db9a3476f`, `3f1661463aad7c22324af70467952978fba9bbc7`, `853a7f7f80df9fc66892f347410401433eb1181d`. No other known pending review code. User authorized selective documentation contribution integration: `AGENTS.md` commit `1d08c4fac86c845e4605d493ebd78f4ba82699a2`, current-task commit `301ca128aee05e980ea3281f0c32e244ffd59e48`; reconcile against this file before publication.
- Browser verification uses only `node scripts/gear-preview-browser.cjs` and its cached Playwright/Chrome. One headless browser at a time, hardware WebGL, animate off for static checks, immediate cleanup in `finally`.
