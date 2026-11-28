# Gear Preview Technical Handoff

Updated: 2026-11-28

This repository copy is the committed technical continuity source; `C:\EmissaryDev\GEAR_PREVIEW_HANDOFF.md` is its synchronized working mirror.

## Active milestone / exact next action

## Current steering — 2026-11-28

**Exact next action:** continue career-specific equipment-set and held-item accuracy, prioritising representative source-backed weapon families and render comparisons. Delayed Ironbreaker armour/weapon requests were released after switching to Shadow Warrior and Witch Elf; Shadow Warrior retained ranged options, Witch Elf retained her female-only career/body and rendered female model, and no stale equipment/status or page error appeared. `loadSovereignSet` now handles the superseded Apollo query abort. Restore Original Character has passed after career/equipment changes, hair/colour edits, hiding the Body item and applying a primary dye; share overrides cleared and screenshots show the original imported outfit restored. Exact-name Emissary import to character 645193 passed; wrong-case, near-match and no-result searches preserved the current route/career/equipment with explicit feedback. The authorized held-item metadata and Wartool-derived rules reject invalid career/slot/handedness/matrix combinations. Knight one-hand/off-hand and two-hand application, Shadow Warrior ranged drawn/stowed behavior, and the matching held-root/node/weapon-scale implementation have focused evidence; broader model/animation parity remains open. See `GEAR_PREVIEW_CURRENT_TASK.md`. Camera and zoom remain deferred to Phase 2. Preserve the golden background, stone platform and native interface. Keep renderer experiments diagnostic until matched visual evidence justifies promotion.

**Permanent rendering acceptance requirement:** with matching character, appearance, equipment, dye and pose, Gear Preview's 3D character must render visually identical to ScryTome. Apply this across geometry/skeleton, face/hair/beard, armour layers/coverage, materials/shaders/maps/filtering, lighting/shadows/colour, weapon attachment/scaling, animations/rest poses, output resolution and antialiasing. Compare the same inputs side by side at consistent views. Successful loading or changed pixels alone do not establish parity. Preserve the native Killboard interface. This requirement is integrated into the existing workload, not a new milestone.

**Authorised source archive:** [Emissaryx/scrytome-reference](https://github.com/Emissaryx/scrytome-reference). Wholdar explicitly authorised reverse-engineering, reuse and private storage. Its README, findings and `RESOURCE_MANIFEST.json` document the public bundles, source maps, formatted sources, recursive dataset status and omissions. Check that archive before further ScryTome research; do not add it as a runtime dependency.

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

**Permanent reverse-engineering reference:** [`SCRYTOME_TECHNICAL_HANDOFF.md`](./SCRYTOME_TECHNICAL_HANDOFF.md) consolidates public bundle/resource evidence, catalogue schema and progression, appearance/dyes, camera settings, data boundaries, authorized equivalents, Gear Preview status and open work. Consult it before any new ScryTome investigation; it is the canonical source for ScryTome findings.

The same handoff now records findings from the supplied MIT GearPreview 0.2.1 addon and local original-client feature files: all 24 career-line keys, creator feature filtering/name resolution, KotBS source order and palettes, equipment visibility/appearance-override fields, and Wartool helm-to-hair variant selection. It is the canonical reuse reference for related ScryTome/addon work; do not repeat the investigation.

**Appearance continuity update (2026-11-28):** Ruin helm variant 8 now suppresses hair via Wartool `Coverage`/`WornModel` location ownership and passed front/rear on/off checks; City Watch variant 4 retains hair. Beard skin underlay and creator-colour inheritance are implemented, with full visual parity still open. Camera refinements remain Phase 2.

- The actual browser-delivered app requests `index/bootstrap.json` (`schema: ror-gear-preview/index/2`, version 2; about 20 MB) and hashed `index/items/<slot>.<hash>.json` indexes. The bootstrap contains 55 curated set records (41 gear, 14 weapon), 24 career mappings, item headers and item IDs. Set records carry `kind`, `label`, `group`, `family`, `familyLabel`, `tier`, `band`, `order`, `careers` and optional signatures. Each career maps exact equipment slot keys to parallel item/model ID pairs. Its loader resolves `EITHER_HAND` into main/off-hand according to occupied slots.
- The delivered bundle defines seven item-level bands with upper bounds 10, 20, 30, 40, 53, 59 and endgame; UI tiers combine bands as Low 0, Mid 1–4, Top 5–6. Per-set band is explicit when available, otherwise inferred from the most common member item level. Sorting is tier, band, explicit order, label/key.
- Alternate labels are merged only when the career-specific sorted model signature matches; weapon signatures also include per-career slot combinations. The selection retains a valid alias ID; the visible combined label describes a shared look. Weapon group records themselves explicitly provide per-career item/model arrays, rather than deriving every possible pairing from all items.
- Set/catalogue facts are in the publicly served bootstrap. Wholdar explicitly authorised reverse-engineering, reuse and private storage; public bundles, source maps, extracted sources, discovered configuration and collection limitations are documented in [Emissaryx/scrytome-reference](https://github.com/Emissaryx/scrytome-reference). Do not add a ScryTome runtime dependency.
- ScryTome frontend request was observed in one serialized headless Chrome session. Direct command-line fetch returned 403 while the page's browser-loaded module request succeeded; do not treat that edge restriction as API unavailability. Browser closed in `finally`.

## ScryTome camera implementation (confirmed 2026-11-27)

- Exact delivered resource observed: `assets/viewer-Ck-ze-jg.js`; app entry `assets/main-D7Qrm2Av.js`. KOTBS share rendered with `autoFrame:false`, `paperdollCamera:true`, `turntable:false`. Paper-doll FOV is `radToDeg(0.58)` (about 33.23°; generic view uses 30°); initial perspective near/far are 0.01/100, position `(0,1.2,3)` before fit. Camera direction is +Z in paper-doll mode.
- `be(margin=1.06)` resets character yaw, bounds visible base/skinned and worn meshes (falling back to bones), projects mesh vertices into camera right/up/forward basis, uses FOV/aspect and reserves a 42px lower band, shifts target vertically, and allows up to 12% viewport height above the window edge. It sets OrbitControls damping factor .1, minimum distance `0.05*h` and maximum `8*h`. Near/far clipping is adjusted around the fitted character. Recent visual comparison showed crest above the stage and boots on stone at fit; a -1500 wheel produced a close torso crop with head/boots clipped.
- Main app sets `autoFrame:false`, preventing geometry-update flags from continuously fitting the model. Fit is explicit; ordinary gear appearance should preserve camera position. Exact import/career callers were not fully audited. `SCRYTOME_TECHNICAL_HANDOFF.md` contains formulas, evidence, caveats and the Gear Preview correction criteria.
- Current Gear Preview was found to limit camera distance to `1.02–1.4×` its fitted distance, effectively preventing useful close zoom. Restore a broad zoom range, but cap the project max close zoom to keep boots near the lower edge per user's acceptance criteria. Preserve the existing golden/stone default and current layout.

## Architecture and decisions

- React/Three.js renderer remains independent of Wartool and ScryTome. Profile equipment is source state; client preview overrides and per-slot visual appearance are separate.
- `applyGearSet(set, replaceSlots)` clears every applicable slot, then applies compatible members. Full item detail query is deferred until selected to retain native icons, stats and rich tooltips.
- Catalogue set application keeps API-valid armour records when their mesh is missing from the public figure library, but continues rejecting an item mapped to another body. Its missing geometry is reported; do not synthesize or substitute a model.
- Career switches use sequence guards; generic defaults are Sovereign armour and career-compatible Besieger weapon configuration, loaded concurrently. Career catalogue results currently cost 94–110 cold paginated API requests; the player-facing loader should move to a compact authorized versioned catalogue before stable preview. Never automatically change the golden background/stone platform; it is permanent default, alternates are user-selected/shareable.
- Slots are armour (Helm/Shoulder/Back/Body/Gloves/Belt/Boots) and held (MainHand/OffHand/RangedWeapon), expanding EitherHand through compatibility checks. Ranged-only catalogue rows are exposed separately; selecting one replaces only RangedWeapon and preserves melee equipment. Multi-slot weapon configurations retain full held-slot replacement semantics.
- `scripts/generate-gear-preview-catalogue.cjs` and `docs/gear-preview-catalogue-generator.md` were selectively integrated from ChatGPT review commits `41ba30bcc025660d4a977445637ded66dd73a95e` and `24ec30918869413f859b5401a43ca7f8325d4d5b`. The generator compiles complete, versioned authorized-export snapshots in the existing `GearSetCatalogItem` shape, validates provenance/membership/slots/career and preserves sparse records/null models. Its 12 synthetic self-checks pass. It is a snapshot compiler, not a curated-family generator; no real catalogue has been generated or integrated. The optional one-career API exporter requires an explicit flag and is not run absent approval.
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
- `src/components/character/gearPreviewWeaponPose.ts` and `gearPreviewWeaponLoadouts.ts`: selective Wartool adaptations for ranged/melee stow policy and career skill/type-valid weapon configurations; no runtime Wartool dependency.
- `scripts/generate-gear-preview-weapon-scales.cjs` compiles authorized `monsters.csv`/`monnifs.csv` into `public/gear-preview/weapon-scales.v1.json`; `GearPreview.tsx` selects the canonical player race/body rig and applies its source weapon scale to the held model Root.
- `PreviewAssetErrorBoundary` isolates individual unavailable figure and weapon GLBs. Generic Slayer previously collapsed after trying `dw_base_hair_sl_c_01/dwm.glb`, listed in the figure index but 404 from the asset host. The boundary keeps the character window alive; that missing hair asset remains unresolved.
- `scripts/gear-preview-verify-weapon-pose.cjs`: deterministic 18-case pose/stow decision check. `scripts/gear-preview-verify-set-integrity.cjs` also exercises rendered Shadow Warrior melee/archery switching.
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
- Latest weapon pose screenshots: `%TEMP%\gear-preview-shadow-archery.png` and `%TEMP%\gear-preview-shadow-melee.png`. The serialized test switched Shadow Warrior from source-valid sword melee (`hw`) to archery (`ar`): bow visibly drawn in archery, bow stowed on the back in melee, held canvas changed, and Main Hand/Off Hand/Ranged slot identity remained unchanged. No page errors. `node scripts/gear-preview-verify-weapon-pose.cjs` passed 18 synthetic cases. This is a focused career/pose verification, not complete weapon or attachment fidelity.
- Slayer crash verification: a one-off shared-browser run opened `...#gearpreview=career=SLAYER&animate=0`; after the per-part boundary fix the Dressing Room heading and canvas appeared and the dwarf Slayer remained visible. Screenshot `%TEMP%\gear-preview-generic-slayer.png`. The client index lists `dw_base_hair_sl_c_01` for `dwm`, but that specific GLB returns 404; the boundary contains its render failure. Do not call the missing hairstyle asset resolved.
- Wartool `models/npcAssets.ts` joins CreatureModel -> MonsterNif and applies `abs(weaponScale)/100 || 1` to held-item Root. Fork implementation generates a runtime lookup from local `monsters.csv` + `monnifs.csv`; self-test 2 cases passed. Snapshot has 1,350 joined models and 201 non-default values. Read-only DevAPI samples for Dwarf (1.1), Orc (1.4), Chosen (1.1), and Empire/High Elf/Dark Elf (1.0) agree with the client snapshot. DevAPI is not used at runtime.
- Stable Developer Preview was added as an intermediate release gate in the workload tracker. `/character/:id/gear-preview` remains directly routed and lazy-loaded. Removed its link from the public character tabs; route-scoped noindex metadata is implemented. Focused production readiness/current-main comparison is deferred until representative workflows stabilize; explicit approval remains required before any release action.
- Stable Preview route verification: one desktop browser session confirmed the regular Character page requested 0 Gear Preview assets and exposed no Gear Preview navigation link; the direct Gear Preview route loaded its renderer/assets and canvas and set `robots=noindex,nofollow,noarchive`. Screenshot: `%TEMP%\gear-preview-developer-preview-route.png`. `npx tsc --noEmit` and `git diff --check` pass after route and set changes; browser runner closed in `finally`.

## Remaining / boundaries

- Finish Milestone 1 with further career-compatible weapon choices, selected-set display, current cloak/helm names, loading/empty/error/retry, cached catalogues, full replacement and targeted model/icon/tooltip checks. Wartool career skill/type rules now exclude invalid pairings (e.g. Shadow Warrior dual-wield) and admit its sword-only melee and bow configurations. Shadow Warrior rendered pose switch succeeded. Cold career loading still issues 94–110 API requests and needs a compact authorized catalogue.
- Then complete milestones in user order: import/restoration/state; appearance/dyes; weapon/poses/animations; material fidelity; remaining UI/sharing/export.
- Isolated cosmetic defects, exhaustive career/mobile/regression checks are Phase 2.
- Checkpoint commits/pushes are authorised only to origin Emissaryx/killboard codex/gear-preview. Run npx tsc --noEmit and git diff --check first; never force-push or rewrite history; exclude secrets, temporary files and unrelated changes. Upstream synchronization is separate and deferred. Leave the active modern-header worktree untouched; when it is clean, compare actual changes read-only before proposing integration. Do not modify Emissaryx main or integrate upstream without separate authorization. Never merge Gear Preview into either main, push to Dalen/create an upstream PR, change remotes, deploy or modify production APIs. Follow the one-browser CPU limits and do not rediscover Playwright.
- Initial checkpoint context: the other worktree owns the local `codex/gear-preview` branch; it remains untouched. This worktree remains detached; push subsequent commits with an explicit origin refspec and never move the other worktree branch pointer.
- User design preference: compact Warhammer character equipment window; clickable paper doll and native Armory tooltip; controlled close zoom; primary/secondary dye behavior per game. **Keep golden backdrop and stone platform the permanent default**, with manual optional environments only.



Checkpoint note (2026-11-27): documentation checkpoint `6852417` is pushed to `origin/codex/gear-preview`; another worktree owns the local `codex/gear-preview` branch. Preserve that worktree; push with an explicit origin refspec and do not move its branch pointer. Current uncommitted catalogue, Wartool loadout, weapon pose, and verification changes belong to this Gear Preview worktree only.


## Independent ChatGPT catalogue review (read-only, 2026-11-27)

- Reviewed docs/gear-preview-catalogue-review.md from Emissaryx branch review/gear-preview at commit a7e9fc7b5185a242f88e55e3a93be50360720ed1; do not modify that branch or merge it wholesale. This review was static only and did not build or render the feature. Check the review branch for new contributions at meaningful milestones, reuse its research, and continue unrelated work without waiting.
- Confirmed concern: current career catalogue loading requests 50-row pages for all armour and held items, about 94–110 network requests for a cold career. sessionStorage is tab-scoped/quota-limited and failures are silently ignored. The implementation now uses Promise.allSettled so a successful armour or weapon stream remains usable when the other fails. Targeted browser evidence: injected armour-query failure left 151 weapon options enabled and produced no page errors. Do not run a 24-career browser crawl.
- The generated API schema has no itemSets root or item-set filter; never invent such a query. A compact, versioned catalogue should come from authorized game data or a bounded maintainer-side export, include exact career/slot/item/model membership and provenance, validate complete membership/pagination, and lazy-load/cache per career. Rich item details stay hydrated on selection. Do not copy ScryTome data without a reuse licence.
- Outstanding review findings: cloak/helm lookups currently request only 50 entries; plain cloak/helm controls do not yet apply a distinct plain appearance; inferred selected set uses the most common original-profile set and can mislabel a mixed look; armour options recompute in render. Profile before changing these. Proposed public API: paginated itemSets filtered by usable career, with member item/slot/model/restrictions; weapon groups need explicit source-backed membership.
- Latest targeted fix: GearPreview.tsx now includes compatible ranged-slot items as ranged-only weapon choices. Browser evidence: Shadow Warrior 33 choices; choosing the first set the Ranged paper-doll icon/label to the selected item and reported no page errors. Broader weapons, models and replacement remain open.
- Latest equipment integrity verification: `node scripts/gear-preview-verify-set-integrity.cjs` switched to Shadow Warrior and selected `Ranged · Da Big Banga`; Main Hand and Off Hand aria labels remained identical while the Ranged slot updated. The same serialized browser run stubbed one selected-set detail query with an empty response; every existing armour slot label remained identical and the UI reported that the current outfit was kept. No browser page errors; screenshot `%TEMP%\gear-preview-set-integrity.png`; browser closed by shared runner `finally`. `applyCatalogSet` now requests only the selected expected item IDs and enforces complete detail hydration and career/slot compatibility before mutation. Missing meshes still remain valid item details. Overall completion stays **18/64 = 28.1%**.
- ChatGPT review contribution selectively integrated: generator `scripts/generate-gear-preview-catalogue.cjs` from `41ba30bcc025660d4a977445637ded66dd73a95e` and handoff `docs/gear-preview-catalogue-generator.md` from `24ec30918869413f859b5401a43ca7f8325d4d5b`. Review branch was not merged or modified. `node scripts/generate-gear-preview-catalogue.cjs --self-test` passed all 12 synthetic assertions. No real snapshot was present, no API crawl was run, and no tracker criterion was completed based on the generator alone.

## Development coordination

- ChatGPT independently reviews code, architecture, API, performance and isolated contributions on Emissaryx branch review/gear-preview. At meaningful milestones, inspect new contributions and selectively integrate applicable work; never modify or wholesale-merge that branch. Its catalogue review at a7e9fc7b5185a242f88e55e3a93be50360720ed1 is recorded above. Identify bounded research or isolated issues suitable for ChatGPT in progress updates; do not wait for it on unrelated work.

- Catalogue failure isolation is implemented in GearPreview.tsx and failure-injection browser-verified; this does not resolve the cold-load request volume or curated weapon-family gap.

## Wartool weapon contribution (2026-11-27)

- Selectively integrated, without merging the review branch, commits `056c184313efb65ac24ef366c5ba155db9a3476f`, `3f1661463aad7c22324af70467952978fba9bbc7`, and `853a7f7f80df9fc66892f347410401433eb1181d`: reusable pose/stow policy, GearPreview ranged-held/stowed wiring, and synthetic cases. Local adaptation lives in `gearPreviewWeaponPose.ts`; career weapon eligibility additionally adapts Wartool `cast/castLoadouts.ts` into `gearPreviewWeaponLoadouts.ts` using Killboard item enums.
- Source reference: `C:\Users\Trevor\Documents\Codex\wartool2-tome-subtype-filter\wartool2\src\admin\preview\cast\castLoadouts.ts`. Career skill flags determine allowed item types and hand combinations; name-family matching is only a preference among eligible items. Shadow Warrior rendered check: `hw` sword melee -> `ar` archery; bow changes from back-stowed to drawn while equipment slot records remain unchanged. Unit cases: 18 pass. `npx tsc --noEmit` passed. Overall remains 18/64 (28.1%); broader weapon pairs, grip, scale, attachment and motion remain incomplete.


## 2026-11-27 stopping checkpoint (historical; superseded)

- Targeted verification command: `node scripts/gear-preview-verify-appearance-helm-beard.cjs`; shared headless Chrome runner closes in `finally`. The latest run had no page errors/relevant request failures. Beard 1/None changes render and screenshot inspection shows face skin under the beard; Hair 3 is restored after hiding the Ruin helm; Clear Equipment leaves armour and weapon set indicators empty; selector displays short `Ruin`.
- **Unresolved:** Hair 3 still changes the render with the Ruin Casque visible, and the helm screenshot shows a hair tuft through its crown. Mesh logs established `base_hair_e_01` trait coverage `[23]`; selected `em_helm_kn_06` covers `[19,20,21,22,23,24,27]`. Geometry should therefore be hidden by Wartool-equivalent layer coverage; trace why it remains visually present before claiming completion. Wartool references: `NpcViewer.tsx` `Coverage.cover/update` and `WornModel` location filtering; `figurePartDyes.ts` `variantMask` only controls decal choice. Do not confuse decal variant selection with geometry suppression.
- Beard underlay code now reads matching `skin_N` maps from both `base_body_01` (fallback) and the actual hidden NPC scene (override), mirroring Wartool `skinTextures(scene)`. Composed atlas output is overlaid on the NPC skin map even when manual dye atlases exist. Visually plausible in the current capture, but exact side-by-side Wartool palette parity remains unverified.
- `canonicalArmourSetLabel` trims Guardian's Kit/Set of prefixes for selector labels while preserving source identities. `equipmentSelectionCleared` prevents imported-item set auto-detection from undoing Clear Equipment; it resets on career/import/restore/manual set apply.
- Camera is deferred to Phase 2 per latest user direction. Do not alter layout or zoom while fixing appearance. Current broad limits in source: minimum `0.58 * fit distance`, maximum `8 * fit distance`, damping `0.1`; close-zoom behavior was not verified in this stopping run.
- Implementation checkpoint: `2e676f46` (`Checkpoint Gear Preview appearance composition`); continuity-document sync follows. Feature branch `codex/gear-preview`; local preview `http://127.0.0.1:4176/character/645193/gear-preview#gearpreview=animate=0`. Current verified tracker remains 18/64 (28.1%). Next task: resolve the visible hair mesh leak while helm-equipped, then repeat front/rear render and helm removal check; afterwards compare Beard 1 face/palette against Wartool.

## 2026-11-28 active continuation

- Helm and hair correction follows Wartool `Coverage`/`WornModel`; Ruin variant 8 front/rear hide/show and City Watch variant 4 hair-visible checks passed. Beard atlas uses the NPC skin underlay and inherits creator hair colour unless the player sets a separate beard swatch.
- Selective renderer contribution from review `fec28bf` is integrated as reversible `legacy`, `studio` and `studio-pbr` modes. The rendered comparison found a City-Watch equipment composition mismatch with ScryTome; lighting remains diagnostic and `legacy` remains default. See current task for matched-selection caveats and screenshots.
- Weapon handedness implementation now consumes the generated authorized 20,414-row held-item map. It filters career mask, slot and `twoHanded`, and excludes undefined/unarmed stance-matrix pairs. Focused browser check: metadata HTTP 200; live career switches exposed Knight 224, Ironbreaker 387, Witch Hunter 325 and Shadow Warrior 70 weapon options. Knight/Ironbreaker expose 1H/off-hand and standalone 2H, Witch Hunter dual-wield, Shadow Warrior ranged; no 2H/off-hand pair or page errors. Applying a Knight Longsword + Shield populated both slots; 2H cleared Off Hand. Shadow Warrior ranged set applied; Archery showed the bow in hand and melee stowed it while the Ranged slot stayed populated. Rendered captures were inspected. Local held-root, node fallback and weapon scale match Wartool's `HeldModel`, `heldNode` and `useWeaponScale`; broader weapon model/animation parity remains open. Restore Original Character after career and equipment changes returned the original Knight and every original slot label and cleared career/item/appearance share overrides. Next: verify exact-name import and independent preview state, then continue career coverage.
- Latest focused checks: `npx tsc --noEmit`, `git diff --check`, 11 metadata/matrix cases, 18 existing weapon pose cases, and `node scripts/gear-preview-verify-weapon-catalog.cjs` passed. Workload count remains 18/65 because none of the broader rows are complete from this focused evidence.
