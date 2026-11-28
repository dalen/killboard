# ScryTome Technical Handoff

Updated: 2026-11-27. This is the durable reference for ScryTome investigations. It records publicly observable behavior and interfaces, not proprietary source code or catalogue contents. Public delivery alone is not a reuse licence. Gear Preview must remain independent at runtime.

## Summary and contents

ScryTome is a client-rendered dressing room with separate viewer, appearance, dyes, item/catalogue and window UI modules. It loads versioned JSON indexes and game assets directly, builds the paper doll from career/body/appearance and equipment state, and serializes shareable look state. Its visible sets and visuals are the acceptance benchmark; Wartool and original client data remain the technical authority. Confirmed implementation details below were observed from public network resources and the delivered viewer bundle on 2026-11-27. Unresolved items are marked as such.

1. [Application, resources and data](#1-application-resources-and-data)
2. [Career, race, sex and body](#2-career-race-sex-and-body)
3. [Armour and weapon catalogues](#3-armour-and-weapon-catalogues)
4. [Appearance and palettes](#4-appearance-and-palettes)
5. [Assembly, materials and dyes](#5-assembly-materials-and-dyes)
6. [Weapons, animation and poses](#6-weapons-animation-and-poses)
7. [Camera and framing](#7-camera-and-framing)
8. [Window, import, state and export](#8-window-import-state-and-export)
9. [Loading, cache and performance](#9-loading-cache-and-performance)
10. [Authorized equivalents, implementation status and open work](#10-authorized-equivalents-implementation-status-and-open-work)

## 1. Application, resources and data

**Confirmed ScryTome behavior and delivery.** The public route is `https://scrytome.org/ror-gear-preview/`. One observed 2026-11-27 browser load delivered these hashed modules: `assets/main-D7Qrm2Av.js`, `assets/skin-mqSuneFg.js`, `assets/assets-DmPxXZJc.js`, `assets/dye-palette-D0M4dudF.js`, `assets/three-BY1RGbUf.js`, `assets/weapons-B070SCD5.js`, `assets/viewer-Ck-ze-jg.js`, `assets/dyes-editor-QVZwc-O0.js`, and `assets/dye-worker-zUbdDSG8.js`. Hashes are deployment snapshots and can change.

Observed data requests included `index/bootstrap.json` (`schema: ror-gear-preview/index/2`, about 20 MB), `index/items/{slot}.{content-hash}.json`, `index/bodies/{body}.{content-hash}.json`, `index/fixtures/{id}.{content-hash}.json`, `base/{body}/manifest.json`, `backdrops/manifest.json`, and `ui/characterwindow/manifest.json`. One observed body shard was `index/bodies/emm.0943bf74ca8ae12d6b07b76d.json`; item shards included slot 8, 1 and 7. These are browser-observed examples, not stable API contracts. Data and assets are served as public static resources; no privileged account/API dependency was observed.

The bootstrap contained 55 curated set records (41 armour/gear and 14 weapon configurations), 24 career mapping entries, item headers and item IDs. Set rows include `kind`, `label`, `group`, `family`, `familyLabel`, `tier`, `band`, `order`, `careers`, and optional model signatures. Career mappings associate exact equipment slots with item/model IDs. The frontend has separate Looks, Dyes and Viewer functionality; Dyes also loads an editor and worker.

**Source/licensing boundary.** The delivered bundle exposed no source-map link, public source repository or licence authorizing reuse. The bootstrap references build inputs under `data/layout/ror_gearsets_families.json` and `data/layout/ror_gearsets_tiers.json`, but those source files were not served in the observed frontend. Do not copy ScryTome code or catalogue data. Reproduce behavior from authorized client/API sources; no ScryTome runtime requests or dependency.

**Equivalent / current / gap.** Wartool, DevAPI and original client resources are listed in each system below. Gear Preview uses its own React/Three renderer and Killboard APIs. Its static authorized datasets and lazy route are independent. Refresh hashes and payload facts only when the ScryTome source changes or a concrete mismatch requires it.

## 2. Career, race, sex and body

**Confirmed.** The bootstrap supplies 24 career mappings; character state and set rows are career-specific. Body shards are named by body key and contain the body-specific source data. Career, body and equipped item/model IDs are distinct lookup dimensions. The frontend can display race/body context and provides male/female selection where available. User-visible examples establish that career mappings affect valid equipment and appearance. This investigation did not extract a reusable full 24-career race/sex/body/skeleton table from ScryTome; do not fill that table from assumptions.

**Authoritative equivalent.** Use Wartool's `npcAssets.ts`, `NpcViewer.tsx`, `careerLoadouts`/`careerBodies`, the original client career sex definitions, and authorized Figleaf CharacterArt/FigurePart records. The Killboard DevAPI `Items` resource documents career and race bitmasks; the public GraphQL item schema exposes restrictions but not all original fields. Witch Elf is confirmed by our authorized source mapping as Dark Elf female; this does not establish other one-sex careers.

**Gear Preview status and gap.** Career/race/body-specific figure and appearance selection is implemented, including Witch Elf forced female. Other single-sex careers and complete race/body/skeleton coverage remain under tracker criteria #53 and #6–8. Do not claim ScryTome's complete mapping was extracted here.

## 3. Armour and weapon catalogues

**Confirmed.** The bootstrap has 41 gear sets and 14 curated weapon configurations mapped across 24 careers. For each career, exact item/model IDs are assigned to named slots. The user-visible selectors group armour into Low, Mid and Top tiers; show progression in ascending order; keep short family labels; and expose previous/next set navigation. Alternate labels are combined only when their career-specific visual model signature matches. Weapon signatures include slot placement. The selected identity can remain an alias while the UI presents a combined family label.

The bundle uses seven item-level bands with upper bounds 10, 20, 30, 40, 53, 59 and endgame; these map to Low (band 0), Mid (1–4) and Top (5–6). A set uses an explicit band when available, otherwise the most common member level. Ordering is tier, band, explicit order, then label/key. The frontend resolves `EITHER_HAND` according to available hand slots. Exact source family files were not public in the observed response; do not copy its exact records or infer family membership from names alone.

**Authoritative equivalent.** Wartool `castLoadouts.ts` builds valid career weapon kinds from CareerLine skill masks and filters by item career, optional `twoHanded`, slot and type. WarEmu DevAPI `Items` exposes `id`, `career`, `skills`, `type`, `slotId`, and `twoHanded`; the public Killboard GraphQL item schema does not expose `twoHanded`. Client armour index and API item-set membership are authorized sources for armour membership/progression. A 2026-11-27 DevAPI read-only sample returned 626 live-ready held-slot items for KotBS; this is one career sample, not a complete catalogue export.

**Gear Preview status and gap.** Career-specific API catalogue, Low/Mid/Top progression grouping, set-membership hydration, atomic armour replacement, ranged-only preservation, and Wartool-derived career loadout specifications are implemented. The current `weaponOptionsFromCatalog` still needs source ItemInfo ID mapping for handedness/career validation; do not pair a true two-hander with a shield. Short canonical labels must display names such as Vale-Walker, Bloodlord, Sovereign and Warlord while full API identities remain internal. See tracker #16–17 and current-task file.

## 4. Appearance and palettes

**Confirmed.** Looks provides career/body-dependent face, hair and other racial options, with category-specific selections and a randomize action. The observed Knight interface labels face, hair, beard and scar/eye-patch choices; colour swatches include hair, skin and eye colour. Dwarf and elf examples show different category sets. Look choices are serialized into the share state. The delivered bootstrap/body/index data provide the lookup structure, but this handoff does not claim every career's option IDs, labels, ordering or palette values were extracted.

**Authoritative equivalent.** Wartool `characterArt.ts` provides `traitChoices`, `traitLook`, and `lookDyes`; DevAPI Figleaf resources expose CharacterArts, ArtSwitches, FigureParts, TintSets and strings. Original character-art records are authoritative for IDs, swatches and race/body applicability.

**Gear Preview status and gap.** The local generated appearance/palette catalogues and manual customization work without missing character-profile appearance fields. Source-backed options are categorized and shared; hair/skin and sampled beard recolors were rendered and verified. Correct public-facing option names, every race/career category, scar/eye patch coverage and imported appearance remain incomplete (#19–24, #50, #53). Never treat placeholder labels or a missing public profile field as a reason to disable manual customization.

## 5. Assembly, materials and dyes

**Confirmed.** ScryTome's viewer loads body, wearable and attachment resources and composes selected looks before rendering. The delivered dye worker handles diffuse/specular atlas composition from source textures, tint inputs and masks; skin/dye modules and palette indexes are separate from the viewer. Its appearance state supports separate visual overrides. The exact complete material shader constants and per-material NIF-to-WebGL conversion were not established by the public bundle inspection. Do not describe undocumented roughness/specular numbers as confirmed.

**Authoritative equivalent.** Wartool `NpcViewer.tsx` uses ordered `Coverage`, `WornModel`/`NpcModel`, skin composition and ordered worn figure assembly. `figurePartDyes.ts` composes figure/worn-part atlas layers; Figleaf TintSets, textures and decal strings supply source maps. Original item NIF/texture properties and GLB material metadata inform game behavior. DevAPI DyeInfos supplies current dye records.

**Gear Preview status and gap.** Emissaryx owns its Figleaf atlas/dye compositor, primary/secondary equipment channel state, apply-to-all and per-slot controls. Sampled hair, skin, beard, armour dye and decal updates changed rendered pixels. Materials preserve source maps and implement source specular mask decoding; representative Knight body/armour rendered on ANGLE D3D11. Remaining material fidelity across skin, leather, cloth, hair, metal, alpha edges and all item dye masks is incomplete (#4, #19–24). Do not flatten material differences to a universal roughness/lighting change.

## 6. Weapons, animation and poses

**Confirmed.** The bootstrap carries curated per-career weapon combinations and exact item/model slot assignments. The viewer module handles attached models and uses Three.js controls. The observed KOTBS character share rendered sword and shield at the expected hand locations. The public frontend's equipment model/camera behavior is observable, but exact grip offsets and the complete item-to-bone table were not exhaustively extracted.

**Authoritative equivalent.** Wartool `castLoadouts.ts` defines career-compatible item kinds and loadout pairs; `npcAssets.ts` supplies weapon scaling, worn ranks/parts, painted parts and stance resolution; `heldNode` and `matrixWield` resolve nodes/matrix. `castHeldOrders.ts` and `CastScene.poseHeld` process time-based held/stowed transitions. Original `ObjectCsv`/`ItemNif` data supplies held/stowed skeleton nodes and model assignments.

**Gear Preview status and gap.** Selective Wartool career loadout and ranged held/stowed logic are integrated; Shadow Warrior switching between melee and archery altered the rendered bow pose without mutating equipment. Scale data is generated from authorized client tables. Item-ID handedness/career validation remains the immediate equipment defect. Full grip/orientation, weapon family, stance/animation coverage remains open (#16–18, #25–27, #56).

## 7. Camera and framing

**Confirmed public implementation (2026-11-27).** ScryTome's delivered `viewer-Ck-ze-jg.js` constructs a perspective camera. The app passes `{autoFrame:false, paperdollCamera:true, viewport:..., partsIndexUrl:"index/bootstrap.json", turntable:false, background:null}`. `paperdollCamera` selects FOV `radToDeg(0.58)` = about **33.23 degrees**; the generic viewer uses **30 degrees**. Initial camera construction uses near `0.01`, far `100`, position `(0,1.2,3)` before framing. Paper-doll view direction is `(0,0,1)`; generic free-view direction is normalized `(0.35,0.25,1)`.

Fit routine `be(margin=1.06)` resets character yaw, computes a world bounding box from base/skinned and visible worn meshes (with bone fallback), calculates projected horizontal/vertical extents using camera basis, aspect and FOV, then shifts the target vertically so boots stay at the bottom while the head/crest may extend above the top. It reserves an approximately 42 CSS-pixel bottom band and allows top extension bounded by 12% of viewport height. The fit camera distance `h` is computed from the projected bounds and then OrbitControls use **`minDistance = 0.05 × h` and `maxDistance = 8 × h`**, damping enabled with factor **0.1**. `paperdollCamera` enforces additional minimum sizing terms (`84 / ((1-F)×f)` and `32×aspect/f`). Near/far planes are recalculated from camera-to-model depth and fitted radius. This creates the very close inspection range visible in the second reference image; at extreme close zoom, body parts and boots can leave the viewport.

At the site viewport (1600×1000 browser), the observed ScryTome canvas measured about **518×848 CSS px**. A loaded Knight of the Blazing Sun with Sovereign equipment showed crest protrusion above the stage boundary and boots on the stone. One `-1500` wheel input produced a torso-scale close-up with the head and boots clipped. This confirms behavior but is not the requested Emissaryx max-zoom acceptance: Gear Preview must keep boots near the bottom at its close limit.

`autoFrame:false` prevents the viewer render loop from automatically reframing on every geometry-update flag. The app requests manual paper-doll fitting and avoids continuous re-fit after ordinary equipment updates; exact per-import/career caller behavior was not fully audited. OrbitControls handle wheel zoom and drag rotation; rotation changes character yaw without requiring model re-scaling.

**Gear Preview comparison.** `GearPreview.tsx` currently uses FOV 30, Drei `Bounds` margin 1.08, target at computed center + 1.5% of model height, and sets distance limits to `1.02×fitDistance` and `1.4×fitDistance`. This leaves almost no zoom-in range and is the camera regression to correct. Keep reset/Fit and career/import as explicit framing events; preserve player's camera distance and orientation during equipment, dye, appearance and rotation changes. Use the Scry projection/bounds method independently, with a Gear Preview close cap that keeps boots near the bottom; retain gold/stone background and current frame. Acceptance: fitted Knight/Sovereign crest and boots visible; close zoom substantially enlarges armor, permits slight crest clipping, keeps boots near bottom; zoom smooth; reset/Fit returns default; rotation and ordinary appearance/equipment updates do not change framing. Add a targeted regression script.

## 8. Window, import, state and export

**Confirmed.** The page presents a left Dressing Room control panel, central character window and a right Looks or Dyes panel. The paper doll integrates Looks/Dyes controls, seven left-side armour slots, jewellery/trophy slots at right, and pocket/weapon slots at bottom. The viewer's parent window framing is separate from its canvas viewport; the paper-doll-specific fit routine explicitly calculates a top overhang and bottom label/slot region. Original character-window ornamentation is delivered through `ui/characterwindow/manifest.json`.

ScryTome share state uses a compact `#s=` payload. Inspection established separation between equipped item IDs, appearance item IDs and creator trait/color state. Controls include career, exact character name/load, sex, armour and weapon set selection, cloak/helm, fit, rotate/animate, backdrop and sharing/export actions. Exact import API behavior and image-export implementation details were not source-audited in this camera investigation; observed UI is not proof of backend matching semantics.

**Authoritative equivalent.** Original `characterwindow.lua`, `characterwindowitemappearance.lua`, and related window scripts define slot/appearance behavior. Native Killboard provides the character profile API, item icons, rarity colors, `CharacterItemPopup` and item fragments.

**Gear Preview status and gap.** Direct-route page remains lazy-loaded and noindex; no public nav entry. Imported source equipment and editable look are separated, item appearance overrides are separate, and sharing serializes look state. Exact-name import, robust restoration, full export correctness and broader viewport/accessibility remain incomplete per tracker. Preserve the complete set/item identity while showing short canonical labels.

## 9. Loading, cache and performance

**Confirmed.** The browser loads feature bundles separately, fetches versioned/static hashed indexes and then body, item and fixture data as needed. Viewer source contains a model/texture resource cache and disposal path; dye atlas composition runs in a worker. Static JSON resources and content hashes support browser caching. Exact eviction policy and measured cache hit/memory rates were not independently benchmarked.

**Gear Preview comparison.** Gear Preview lazy-loads its renderer and local assets only on the direct route; career equipment catalogues cache per career. Cold API loading currently issues roughly 94–110 paginated requests and must be replaced with a compact authorized versioned data source before stable preview. Three.js asset cache and per-part boundaries are used. Do not add ScryTome as a runtime dependency or repeat a broad performance audit without a relevant code/source change.

## 10. Authorized equivalents, implementation status and open work

| System | Confirmed ScryTome behavior | Authorized reference | Gear Preview status / next correction |
|---|---|---|---|
| Career/model eligibility | 24 career map keys; career-specific body and slot/model associations | Wartool `npcAssets.ts`, original career/client character data, DevAPI ItemInfo masks | Verify all restricted bodies; finish source-backed weapon career mask checks. |
| Sets and weapons | 55 curated set/config records; progression bands; exact slot/item/model IDs; same-signature alias grouping | Killboard item/set API, authorized Old World Armour Index, Wartool `castLoadouts.ts` | Keep full set IDs; short canonical labels; enforce source `twoHanded`, career, type and slot; never 2H+shield. |
| Appearance | Career-dependent trait groups and swatches, serialized | Figleaf CharacterArt/ArtSwitch/FigurePart/TintSet, Wartool `characterArt.ts` | Finish names and race/career mapping; imported appearance remains API dependency. |
| Assembly/coverage | Viewer assembles base, worn and attached parts; character receives per-part geometry | Wartool `NpcViewer.tsx` / `Coverage`, client Figleaf and ObjectCsv | Complete helm hair suppression, ordered decals/layers and isolated model errors. |
| Material/dyes | Dedicated dye palette/editor/worker and atlas processing; full shader constants unverified | Wartool `figurePartDyes.ts`, DyeInfos, original NIF/GLB textures | Complete material categories, specular and alpha fidelity; preserve per-slot primary/secondary dyes. |
| Weapon placement/pose | Curated career combinations render attached arms; full grip mapping not extracted | Wartool `npcAssets.ts`, held node/matrix and motion events | Finish grip/scale/orientation and broader held/stowed/animation coverage. |
| Camera | Exact camera construction, projected bounds, vertical offset, 0.05–8× zoom and damping documented above | Three.js/Wartool camera/character scene patterns | Replace current 1.02–1.4× limits; restore Scry-like broad zoom while keeping boots visible at project max. |
| UI/state/export | Integrated paper doll, control panels, share state separates visual and equipped items | Original character-window Lua and Killboard components | Complete import/restore/share/export correctness without changing layout/backdrop defaults. |
| Loading/performance | Split JS modules, hash-addressed JSON, cached viewer resources and dye worker | Wartool asset pipeline and Killboard APIs | Reduce cold career request count with a generated local snapshot; preserve route-only lazy loading. |

**Unresolved/verification boundaries.** No public source or licence was established for ScryTome's source code or curated catalogue; no ScryTome files are copied here. Exact 24-career race/sex/skeleton mappings, all appearance IDs and palette ordering, all shader constants, every attachment/grip/animation rule, import matching contract, export pipeline, cache eviction policy and real performance numbers remain unconfirmed. Use the authoritative local references above; do not repeat public bundle research unless a source hash changes, a new explicit mismatch appears, or new evidence refutes these findings.

## Repeat-use rule

Before researching ScryTome again, read this handoff and the active task/tracker. Reuse confirmed hashed resource names, catalogue schema, tier rules and camera equations. Record new observations here with date, exact resource, method, evidence and confidence. Never copy publicly delivered proprietary source/data into the independent renderer without clear authorization.
