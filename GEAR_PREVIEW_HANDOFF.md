# Gear Preview Technical Handoff

Updated: 2026-11-27

This repository copy is the committed technical continuity source; `C:\EmissaryDev\GEAR_PREVIEW_HANDOFF.md` is its synchronized working mirror.

## Active milestone / exact next action

Milestone 1: career-specific equipment selection and career switching. Next, finish representative weapon-set replacement with model, icon and tooltip checks, then verify the chooser across another career archetype. The API-backed selectors show Low/Mid/Top tiers; identical career slot/model signatures combine labels and preserve aliases. A focused Knight Braggart test retains all three API members (Body, Belt, Boots), clears other armour slots, and visibly renders Body and Boots. Belt model 2630 resolves to `em_armor_kn_01_belt`, absent from the public figure index and returns 404; its item/icon is retained and the UI reports the missing model. Keep armour replacement open until the asset gap is resolved or its source-backed limitation is accepted as the best available rendering.

Intermediate milestone: Stable Developer Preview for Dalen and Max, after representative import/career/equipment/appearance/dye/render workflows are usable. Direct route only; the Gear Preview character-tab link is removed. The renderer lazy-loads on the route and a route-scoped `noindex,nofollow,noarchive` meta is implemented and desktop-verified. Perform focused readiness and read-only current-main compatibility review only after representative workflows stabilize. Report readiness; checkpoint commits and pushes to the authorised feature branch are allowed. Merge and deployment remain approval-gated.

## Scope and references

- Writable repository/worktree: `C:\Users\Trevor\.codex\worktrees\gear-preview-emissaryx\killboard-emissaryx` (Emissaryx Killboard fork only).
- Authoritative tracker: repository-root `GEAR_PREVIEW_WORKLOAD.md`; `C:\EmissaryDev\GEAR_PREVIEW_WORKLOAD.md` is the synchronized working mirror. Only the tracker supplies completion percentages.
- Local preview: `http://127.0.0.1:4176/character/645193/gear-preview#gearpreview=animate=0`.
- Read-only references: ScryTome public Gear Preview, Wartool, `C:\EmissaryDev\ror-loadout`, authorized game files under `E:\Warhammer Things\gitlab\Data`.

## Confirmed API capabilities and limits

- Public GraphQL: `https://production-api.waremu.com/graphql`.
- Working catalogue query shape: `items(where:{slot:{in:$slots}},usableByCareer:$career,first:$first,after:$after){nodes{id name slot modelId careerRestriction raceRestriction itemSet{id name level items{id}}} pageInfo{hasNextPage endCursor}}`.
- Maximum page size is **50**; 100 returns HC0051, maxAllowedItems 50. There is no itemSet query/filter in the current generated schema.
- Career armor catalogue observed at 3,850–3,950 items (78–79 pages); held weapon catalogue at 764–1,550 rows (16–31 pages). Client-side per-career sessionStorage cache is needed; requests should use only light metadata and hydrate selected members through existing Armory `ITEM_FRAGMENT` query.
- Public item nodes provide itemSet id/name/level/membership IDs. Rich item fields are available through `ITEM_FRAGMENT` and `CharacterItemPopup`.
- Confirmed Braggart membership: Ironbreaker set id 6000, level 10, three item IDs 13000000 Body, 13000024 Boots, 13000251 Belt. Knight Guardian Kit id 6009 also has three career-specific items. Trust source membership rather than assuming seven slots.
- Weapon rows (including Besieger) have no itemSet membership in inspected results. Current Besieger presets are only defaults, not a full weapon selector.

## ScryTome catalogue investigation (confirmed 2026-11-27)

- The actual browser-delivered app requests `index/bootstrap.json` (`schema: ror-gear-preview/index/2`, version 2; about 20 MB) and hashed `index/items/<slot>.<hash>.json` indexes. The bootstrap contains 55 curated set records (41 gear, 14 weapon), 24 career mappings, item headers and item IDs. Set records carry `kind`, `label`, `group`, `family`, `familyLabel`, `tier`, `band`, `order`, `careers` and optional signatures. Each career maps exact equipment slot keys to parallel item/model ID pairs. Its loader resolves `EITHER_HAND` into main/off-hand according to occupied slots.
- The delivered bundle defines seven item-level bands with upper bounds 10, 20, 30, 40, 53, 59 and endgame; UI tiers combine bands as Low 0, Mid 1–4, Top 5–6. Per-set band is explicit when available, otherwise inferred from the most common member item level. Sorting is tier, band, explicit order, label/key.
- Alternate labels are merged only when the career-specific sorted model signature matches; weapon signatures also include per-career slot combinations. The selection retains a valid alias ID; the visible combined label describes a shared look. Weapon group records themselves explicitly provide per-career item/model arrays, rather than deriving every possible pairing from all items.
- Set/catalogue facts are in the publicly served bootstrap; we observed no source-map link, public source repository or licence granting reuse for this bundle/data. The index names `data/layout/ror_gearsets_families.json` and `data/layout/ror_gearsets_tiers.json`, with SHA-256 values, but those build-source files were not exposed by the frontend. Public delivery is not a reuse grant; do not copy/vendor ScryTome code or catalogue data absent a clear permission. Reproduce its interaction and grouping from the Killboard API and authorized game sources. No ScryTome runtime dependency.
- ScryTome frontend request was observed in one serialized headless Chrome session. Direct command-line fetch returned 403 while the page's browser-loaded module request succeeded; do not treat that edge restriction as API unavailability. Browser closed in `finally`.

## Architecture and decisions

- React/Three.js renderer remains independent of Wartool and ScryTome. Profile equipment is source state; client preview overrides and per-slot visual appearance are separate.
- `applyGearSet(set, replaceSlots)` clears every applicable slot, then applies compatible members. Full item detail query is deferred until selected to retain native icons, stats and rich tooltips.
- Catalogue set application keeps API-valid armour records when their mesh is missing from the public figure library, but continues rejecting an item mapped to another body. Its missing geometry is reported; do not synthesize or substitute a model.
- Career switches use sequence guards; generic defaults are Sovereign armour and career-compatible Besieger weapon configuration, loaded concurrently. Never automatically change the golden background/stone platform; it is permanent default, alternates are user-selected/shareable.
- Slots are armor (Helm/Shoulder/Back/Body/Gloves/Belt/Boots) and held (MainHand/OffHand/RangedWeapon), expanding EitherHand through compatibility checks.
- Appearance/dye manual controls are local source-backed and must not wait on unavailable public profile appearance fields.

## Failed approaches to avoid

- Do not request 100 rows/page (API rejects it).
- Do not query the full Armory item fragment for every catalogue row.
- Do not interpret a sparse membership as missing data without checking itemSet.items; Braggart really is three pieces.
- Do not equate an API-valid equipment item with an available rendered model. Check the public figure mapping/GLB; retain the item record and explicitly surface missing preview geometry.
- Do not put effects after early returns (previous hook-order failure prevented the canvas).
- Do not run concurrent armour/weapon streams through one `fetchMore` observable; use independent `apollo.query` pagination if parallelizing.
- Do not expose Besieger-only configurations as the complete weapon catalogue.

## Source files and verified fixes

- `src/components/character/GearPreview.tsx`: renderer, catalogue, state, career switching and set application.
- `src/components/character/gearPreviewDyes.ts`: Figleaf dye composition.
- `src/components/character/gearPreviewGameMaterial.ts`: material adaptation.
- `src/components/character/GearPreview.scss`: character window/paper doll.
- `scripts/generate-gear-preview-appearance-palettes.cjs`: reproducible source-backed palette data generation.
- `scripts/gear-preview-browser.cjs`: one-browser serialized headless verification with hardware WebGL preference, 120-second limit and `finally` close.
- Facial dye composition’s unstable dependency and non-idempotent location registration were fixed; specular texture sRGB-to-linear handling was corrected. Hair, skin, beard, dyes, face decal and one appearance override have rendered checks.

## Browser runner

Run from fork root, one process at a time: `node scripts/gear-preview-verify-material.cjs`, `node scripts/gear-preview-verify-dyes.cjs`, `node scripts/gear-preview-verify-beard-dye.cjs`, `node scripts/gear-preview-verify-equipment-dyes.cjs`, `node scripts/gear-preview-verify-appearance-override.cjs`.

- Playwright: `C:\Users\Trevor\AppData\Local\npm-cache\_npx\e41f203b7505f1fb\node_modules\playwright`.
- Chrome for Testing: `C:\Users\Trevor\AppData\Local\ms-playwright\chromium-1255\chrome-win64\chrome.exe`.
- Established command form: `node scripts/gear-preview-verify-material.cjs`; shared helper launches NVIDIA ANGLE D3D11 hardware WebGL and cleans up in `finally`.
- Latest set screenshot: `%TEMP%\gear-preview-knight-braggart-set.png`. API confirms Braggart's Guardian Kit is 3 Knight items (Body, Belt, Boots). A stable desktop check confirms all three records occupy their slots and other armour slots clear; Body and Boots model GLBs return 200 and visibly render. Belt model 2630 maps to `em_armor_kn_01_belt`, absent from the figure-part index with a 404 public GLB; retain its icon/details and warn rather than guessing a replacement. No page errors. Weapon selector remains incomplete. Selectors group API-backed choices into ScryTome-style Low/Mid/Top tiers; ScryTome’s public index has no located reuse licence/source repository, so use API/source-backed local data only.
- Stable Developer Preview was added as an intermediate release gate in the workload tracker. `/character/:id/gear-preview` remains directly routed and lazy-loaded. Removed its link from the public character tabs; route-scoped noindex metadata is implemented. Focused production readiness/current-main comparison is deferred until representative workflows stabilize; explicit approval remains required before any release action.
- Stable Preview route verification: one desktop browser session confirmed the regular Character page requested 0 Gear Preview assets and exposed no Gear Preview navigation link; the direct Gear Preview route loaded its renderer/assets and canvas and set `robots=noindex,nofollow,noarchive`. Screenshot: `%TEMP%\gear-preview-developer-preview-route.png`. `npx tsc --noEmit` and `git diff --check` pass after route and set changes; browser runner closed in `finally`.

## Remaining / boundaries

- Finish Milestone 1 with a useful career-compatible weapon set list (the current 147 Knight model-distinct configurations remain broader than ScryTome's 14 curated weapon groups), selected-set display, current cloak/helm names, loading/empty/error/retry, both catalogs cached, full replacements and targeted model/icon/tooltip checks. The local grouped-selector render showed Knight 44 visual armour signatures (Low 4, Mid 29, Top 11) and 147 visual weapon configurations (Low 57, Mid 79, Top 11), with no page exceptions; screenshot `%TEMP%\gear-preview-tier-groups.png`.
- Then complete milestones in user order: import/restoration/state; appearance/dyes; weapon/poses/animations; material fidelity; remaining UI/sharing/export.
- Isolated cosmetic defects, exhaustive career/mobile/regression checks are Phase 2.
- Checkpoint commits/pushes every 30–60 minutes are authorised only to `origin` (`Emissaryx/killboard`) `codex/gear-preview`; run `npx tsc --noEmit` and `git diff --check` first, never force-push/rewrite history, and exclude secrets, temporary files and unrelated changes. Upstream synchronization into Emissaryx main and then into this feature branch is authorised, preserving fork changes and stopping for significant conflict/session risk. No merge of Gear Preview into either main, Dalen repository push/PR, remote changes, deployment or production API changes. Browser CPU limits remain in force; avoid recursive Playwright discovery/reinstall.
- At the initial checkpoint, another local worktree `C:\Users\Trevor\.codex\worktrees\gear-preview\killboard-pr-search` has local `codex/gear-preview` checked out with an older dirty Gear Preview snapshot. No active Codex thread or running process was found for that path. Leave its files and branch pointer untouched; the current Emissaryx worktree is detached at fork `main` and can push the checkpoint to the not-yet-existing remote branch with an explicit refspec.
- User design preference: compact Warhammer character equipment window; clickable paper doll and native Armory tooltip; controlled close zoom; primary/secondary dye behavior per game. **Keep golden backdrop and stone platform the permanent default**, with manual optional environments only.



Checkpoint note (2026-11-27): current worktree is detached at Emissaryx main because another local worktree owns the local codex/gear-preview branch. Preserve that other worktree; create/push feature checkpoints with an explicit origin refspec and do not move its branch pointer.
