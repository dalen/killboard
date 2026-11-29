# Gear Preview selective rollback record

## Current deployed baseline

Gear Preview is authorized on Dalen's `main` and is part of the current production baseline. The latest baseline is `5d7b9e84dc56f96575b21e26f033199832b7b43e`; Build and Deploy run `46233629776` succeeded. Do not remove or disable it unless Dalen requests that action. This record is preparation only; no rollback or disable operation is being performed.

The initial deployment was merged as `ea49b36993b04bad1df97655a1ebbefe3f28e2ad` on 2026-11-28. The commit immediately before that deployment was `429aebab3e96af75ec9bb3d3f9d8826d8822bc16` (`feat: add career equipment discovery`).

### Gear Preview commits on deployed `main` (chronological)

1. `33ca5eee5277619ad06832f64915a0450d32046b` — `feat: prepare unlisted Gear Preview Developer Preview` (initial implementation and assets).
2. `3cc08d83ccaec1409d67fb3a58c6cf2d909f5b31` — `fix: reduce default armour set query cost`.
3. `ec5456cb599c97e7b1fec1b5e4d938f6ebe56930` — `Fix female Figleaf dye source resolution`.
4. `81018d466c34856e099fb52bf606d7cb3eb958e0` — `Record Gear Preview candidate CI verification` (verification documentation).
5. `ea49b36993b04bad1df97655a1ebbefe3f28e2ad` — merge of the preview into `main`; first deployed changeset. Its parents are `429aebab3e96af75ec9bb3d3f9d8826d8822bc16` and `81018d466c34856e099fb52bf606d7cb3eb958e0`.
6. `8b73028e2d886e80f56d98e093e38d2c667f98c3` — Gear Preview candidate integration commit. It merged current `main` into the dedicated preview branch and included preview window/layout changes, the `warhammer-character-window-ornament.png` asset, and a shorter preview guide. Its first parent is `81018d466c34856e099fb52bf606d7cb3eb958e0`; its second parent is `a74d2899258ff9943114e084dce4e965b68165b9`. Do not revert this commit separately; the PR merge below contains its net Gear Preview changes.
7. `05e7c23` (`05e7c23b92dde298f4538950131f4bfaceb97b2e`) — `Fix tattoo appearance colours in preview`; renderer appearance and preview guide update.
8. `f40a558` (`f40a558c19a3fc21112018a556e519f0450e3f92`) — `Correct preview guide Players route`; documentation-only correction.
9. `5d7b9e84dc56f96575b21e26f033199832b7b43e` — merge of PR #1083 into `main`; Gear Preview updates after its initial deployment. Its first parent is `a74d2899258ff9943114e084dce4e965b68165b9` and its second parent is `f40a558c19a3fc21112018a556e519f0450e3f92`. Build and Deploy run `46233629776` succeeded.

The Emissaryx Gear Preview development branch has unpublished work through `6dc8df6fc3e5364b7950386ea3c9a6f9964e553b`. That branch-only work is not part of this deployed rollback list. Preserve its checkout, commits and uncommitted files when responding to a request to remove the deployed preview.

## Preview-specific surface

### Route and source

- Direct, unlisted route: `/character/:id/gear-preview`, registered in `src/App.tsx` and rendered by `src/pages/GearPreviewPage.tsx`.
- Renderer and styles: `src/components/character/GearPreview.tsx`, `GearPreview.scss`, `GearPreviewLighting.tsx`, and `gearPreviewDyes.ts`, `gearPreviewGameMaterial.ts`, `gearPreviewTraits.ts`, `gearPreviewWeaponLoadouts.ts`, `gearPreviewWeaponMetadata.ts`, `gearPreviewWeaponPose.ts`.
- Gear Preview implementation data and assets live under `public/gear-preview/`: `appearance-palettes.json`, `character-features.v1.json`, `dyes.json`, the `figleaf-*.json` files, `figure-part-*.v1.json`, `held-*.json`, `looks.json`, `old-world-armour-index.v1.json`, `weapon-scales.v1.json`, all `catalogues/v1/*.json`, and renderer-only UI assets under `ui/` (fonts, paperdoll backdrop, renderer slot states, renderer window/button/control images and added empty-slot images).
- Preview release notes: `docs/gear-preview-developer-preview.md`.
- Runtime dependencies introduced for the renderer in `package.json` and `package-lock.json`: `three`, `@react-three/fiber`, `@react-three/drei`.
- No Database-menu entry is required for the deployed preview; the route is intentionally unlisted.

### Shared Killboard components and assets to preserve

Rollback must not remove or rewrite components that the Killboard uses independently of the 3D preview. In particular, retain the shared Warhammer profile, Armory, form-control, tooltip and scrollbar components, including:

- `src/components/character/CharacterArmory.tsx` and `CharacterArmory.scss`.
- `src/components/character/CharacterItemPopup.tsx` and its existing tooltip support.
- `src/components/global/WarhammerProfileStyles.scss`.
- `src/components/global/WarhammerFormControls.tsx`.
- `src/components/global/WarhammerScrollPane.tsx` and `WarhammerScrollPane.scss`.
- All image/font files tracked under `public/gear-preview/ui/` at baseline commit `429aebab3e96af75ec9bb3d3f9d8826d8822bc16`. Existing Armory and shared profile code directly references `window-frame.png`, `slot-frame.png`, `tabs/*.png`, scrollbar states and `empty/*.png`. The folder name is not evidence that an asset is preview-only.
- Also preserve any later-added asset that `git grep` shows is used outside Gear Preview, including any empty-slot image added after the baseline. Restore such shared paths from the pre-rollback tree if a revert removes them.

Before every rollback, run a fresh reference search (`git grep -n 'gear-preview/ui/' -- src`) and verify each referenced path exists in the candidate after rollback. Keep shared form and frame artwork in place even if the preview itself is removed.

## Selective rollback procedure

Never hard-reset, force-push, or rewrite `main`. Work from a current fetch in a new branch and an isolated worktree. Do not touch the separate Gear Preview development checkout.

For the currently deployed merge:

1. Create a rollback branch from the latest `origin/main` and record its starting SHA.
2. Revert the later Gear Preview update merge with its first parent as mainline: `git revert -m 1 5d7b9e84dc56f96575b21e26f033199832b7b43e`. This removes the net changes from PR #1083 while preserving the earlier deployed preview and intervening Killboard releases.
3. Revert the initial Gear Preview merge with its first parent as mainline: `git revert -m 1 ea49b36993b04bad1df97655a1ebbefe3f28e2ad`. This removes the merged preview route, renderer, preview-only catalogue/data, and the three renderer dependencies while preserving later independent commits.
4. Review every conflict and changed path. Keep all current `RELEASE_SUMMARY.md` content and add a concise rollback record; do not let the merge revert erase subsequent Killboard release history.
5. Restore from the pre-revert tree any shared artwork or code that is still referenced outside the preview. In particular, preserve all `public/gear-preview/ui/**` files that existed at the recorded pre-deployment baseline and any later file with non-preview references. Do not bulk-delete the directory.
6. For future dedicated Gear Preview-only updates after #1083, revert those update merges/commits first in reverse chronological order, then revert the initial merge. Never revert the `8b73028` main-integration commit independently; never include unrelated Killboard commits in a revert list.
7. Run `git diff --check`, `npm test`, and the production build. Confirm the preview route no longer resolves and the preview-only lazy chunk/data are no longer emitted. Confirm the shared Armory/profile tabs, buttons, forms, frames, tooltips and chain scrollbar still load and function; smoke-test `/equipment`, `/items`, `/character/2986096/armory`, `/character/2986096/kills`, `/guild/16` and the other currently released routes at desktop/tablet/phone widths as relevant.
8. Review the exact staged paths and resulting diff. A rollback commit and deployment still require the applicable approval from Dalen.

### Immediate access disable alternative

If access must be removed before a full selective rollback is ready, make a dedicated emergency commit that removes only the `/character/:id/gear-preview` route registration from `src/App.tsx` (the route is unlisted, so no navigation removal is needed). Keep renderer source, data, dependencies, all shared components and all shared UI assets intact. Build and verify the affected character route resolves to the normal not-found behavior, then deploy that isolated access-disable change. Record the emergency commit and later remove it only as part of an approved selective cleanup. This document does not authorize disabling the currently approved preview.


## Initial preview asset manifest

The following public files were added by the initial preview commit. This inventory helps classify preview data versus reusable UI art during rollback. Do not delete the UI directory wholesale; retain the separately enumerated baseline/shared files above and any newly referenced files outside the preview.

```text
public/gear-preview/appearance-palettes.json
public/gear-preview/catalogues/v1/ARCHMAGE.json
public/gear-preview/catalogues/v1/BLACK_GUARD.json
public/gear-preview/catalogues/v1/BLACK_ORC.json
public/gear-preview/catalogues/v1/BRIGHT_WIZARD.json
public/gear-preview/catalogues/v1/CHOPPA.json
public/gear-preview/catalogues/v1/CHOSEN.json
public/gear-preview/catalogues/v1/DISCIPLE_OF_KHAINE.json
public/gear-preview/catalogues/v1/ENGINEER.json
public/gear-preview/catalogues/v1/IRON_BREAKER.json
public/gear-preview/catalogues/v1/KNIGHT_OF_THE_BLAZING_SUN.json
public/gear-preview/catalogues/v1/MAGUS.json
public/gear-preview/catalogues/v1/MARAUDER.json
public/gear-preview/catalogues/v1/RUNE_PRIEST.json
public/gear-preview/catalogues/v1/SHADOW_WARRIOR.json
public/gear-preview/catalogues/v1/SHAMAN.json
public/gear-preview/catalogues/v1/SLAYER.json
public/gear-preview/catalogues/v1/SORCERER.json
public/gear-preview/catalogues/v1/SQUIG_HERDER.json
public/gear-preview/catalogues/v1/SWORD_MASTER.json
public/gear-preview/catalogues/v1/WARRIOR_PRIEST.json
public/gear-preview/catalogues/v1/WHITE_LION.json
public/gear-preview/catalogues/v1/WITCH_ELF.json
public/gear-preview/catalogues/v1/WITCH_HUNTER.json
public/gear-preview/catalogues/v1/ZEALOT.json
public/gear-preview/character-features.v1.json
public/gear-preview/dyes.json
public/gear-preview/figleaf-appearance.json
public/gear-preview/figleaf-dye-data.json
public/gear-preview/figleaf-item-appearance.json
public/gear-preview/figleaf-item-source-strings.json
public/gear-preview/figleaf-item-switches.json
public/gear-preview/figleaf-item-tint-sets.json
public/gear-preview/figleaf-switch-strings.json
public/gear-preview/figure-part-locations.v1.json
public/gear-preview/figure-part-variants.v1.json
public/gear-preview/held-item-metadata.v1.json
public/gear-preview/held-models.json
public/gear-preview/looks.json
public/gear-preview/old-world-armour-index.v1.json
public/gear-preview/ui/README.md
public/gear-preview/ui/ageofreckoning.ttf
public/gear-preview/ui/casloantvl.ttf
public/gear-preview/ui/default-window-frame.png
public/gear-preview/ui/empty/ge_pants.png
public/gear-preview/ui/empty/ge_shirt.png
public/gear-preview/ui/empty/ge_tabard.png
public/gear-preview/ui/paperdoll-backdrop.png
public/gear-preview/ui/slot-frame-hover.png
public/gear-preview/ui/slot-frame-selected.png
public/gear-preview/ui/warhammer-button-center-disabled.png
public/gear-preview/ui/warhammer-button-center-hover.png
public/gear-preview/ui/warhammer-button-center-normal.png
public/gear-preview/ui/warhammer-button-center-pressed.png
public/gear-preview/ui/warhammer-button-left-disabled.png
public/gear-preview/ui/warhammer-button-left-hover.png
public/gear-preview/ui/warhammer-button-left-normal.png
public/gear-preview/ui/warhammer-button-left-pressed.png
public/gear-preview/ui/warhammer-button-right-disabled.png
public/gear-preview/ui/warhammer-button-right-hover.png
public/gear-preview/ui/warhammer-button-right-normal.png
public/gear-preview/ui/warhammer-button-right-pressed.png
public/gear-preview/ui/warhammer-checkbox-checked.png
public/gear-preview/ui/warhammer-checkbox.png
public/gear-preview/ui/warhammer-dropdown-arrow-hover.png
public/gear-preview/ui/warhammer-dropdown-arrow.png
public/gear-preview/ui/warhammer-dropdown-center.png
public/gear-preview/ui/warhammer-dropdown-left.png
public/gear-preview/ui/warhammer-dropdown-right.png
public/gear-preview/ui/warhammer-radio.png
public/gear-preview/ui/warhammer-scroll-thumb.png
public/gear-preview/ui/warhammer-section-left.png
public/gear-preview/ui/warhammer-section-right.png
public/gear-preview/ui/warhammer-section-rule.png
public/gear-preview/ui/warhammer-window-fill.png
public/gear-preview/ui/warhammer-window-frame.png
public/gear-preview/weapon-scales.v1.json
```

## Validation record

- Source-history and reference inventory: completed 2026-11-28.
- Isolated rollback simulation: passed 2026-11-28 in `gear-preview-rollback-validation`, a detached worktree at `ea49b36993b04bad1df97655a1ebbefe3f28e2ad`. `git revert -m 1 --no-commit ea49b36993b04bad1df97655a1ebbefe3f28e2ad` cleanly removed the preview route, preview source/data, and renderer-only dependencies while retaining every shared UI image referenced by Armory/profile/scroll components. `git diff --check` and the full `npm test` (TypeScript, production build, type-aware Oxlint) passed; existing Sass deprecation, large-chunk, and repository lint warnings remain. This was a disposable worktree only; `main` and the Gear Preview checkout were not modified by the simulation. No preview was actually disabled or removed.
- Actual removal or access disable: not requested and not performed.
