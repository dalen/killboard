# ScryTome Technical Handoff

Updated: 2026-11-28. This is the durable reference for ScryTome investigations. Wholdar explicitly authorised reverse-engineering, reuse and private repository storage of the Gear Preview implementation. The collected public resources are maintained separately in [Emissaryx/scrytome-reference](https://github.com/Emissaryx/scrytome-reference); consult its README, source findings and `RESOURCE_MANIFEST.json` before new research. Keep the Killboard renderer independent at runtime.

## Summary and contents

ScryTome is a client-rendered dressing room with separate viewer, appearance, dyes, item/catalogue and window UI modules. It loads versioned JSON indexes and game assets directly, builds the paper doll from career/body/appearance and equipment state, and serializes shareable look state. Its visible sets and visuals are the acceptance benchmark; Wartool and original client data remain the technical authority. Implementation details are backed by public network resources and delivered bundles/source maps, where available. Unresolved items and archive gaps are identified in the private reference repository.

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

**Authorisation and archive boundary.** Wholdar explicitly authorised reverse-engineering, reuse and private repository storage. The separate private [Emissaryx/scrytome-reference](https://github.com/Emissaryx/scrytome-reference) archive contains the public entry route, delivered JavaScript bundles/chunks, available source maps and embedded `sourcesContent`, formatted copies, bootstrap/index resources, UI assets, manifests, observed URLs and previously established findings. `RESOURCE_MANIFEST.json` is the authoritative resource-by-resource checksum/status record. Some recursive JSON manifests remain pending, and large game geometry/texture/animation payloads are documented instead of duplicated. The public bootstrap references build inputs under `data/layout/ror_gearsets_families.json` and `data/layout/ror_gearsets_tiers.json`; these paths are not themselves delivered by the frontend. Keep the archive private and do not add ScryTome as a runtime dependency.

**Equivalent / current / gap.** Wartool, DevAPI and original client resources are listed in each system below. Gear Preview uses its own React/Three renderer and Killboard APIs. Its static authorized datasets and lazy route are independent. Refresh hashes and payload facts only when the ScryTome source changes or a concrete mismatch requires it.

## 2. Career, race, sex and body

**Confirmed.** The bootstrap supplies 24 career mappings; character state and set rows are career-specific. Body shards are named by body key and contain the body-specific source data. Career, body and equipped item/model IDs are distinct lookup dimensions. The frontend can display race/body context and provides male/female selection where available. User-visible examples establish that career mappings affect valid equipment and appearance. This investigation did not extract a reusable full 24-career race/sex/body/skeleton table from ScryTome; do not fill that table from assumptions.

**Authoritative equivalent.** Use Wartool's `npcAssets.ts`, `NpcViewer.tsx`, `careerLoadouts`/`careerBodies`, the original client career sex definitions, and authorized Figleaf CharacterArt/FigurePart records. The Killboard DevAPI `Items` resource documents career and race bitmasks; the public GraphQL item schema exposes restrictions but not all original fields. Witch Elf is confirmed by our authorized source mapping as Dark Elf female; this does not establish other one-sex careers.

**Gear Preview status and gap.** Career/race/body-specific figure and appearance selection is implemented, including Witch Elf forced female. Other single-sex careers and complete race/body/skeleton coverage remain under tracker criteria #53 and #6–8. Do not claim ScryTome's complete mapping was extracted here.

## 3. Armour and weapon catalogues

**Confirmed.** The bootstrap has 41 gear sets and 14 curated weapon configurations mapped across 24 careers. For each career, exact item/model IDs are assigned to named slots. The user-visible selectors group armour into Low, Mid and Top tiers; show progression in ascending order; keep short family labels; and expose previous/next set navigation. Alternate labels are combined only when their career-specific visual model signature matches. Weapon signatures include slot placement. The selected identity can remain an alias while the UI presents a combined family label.

The bundle uses seven item-level bands with upper bounds 10, 20, 30, 40, 53, 59 and endgame; these map to Low (band 0), Mid (1–4) and Top (5–6). A set uses an explicit band when available, otherwise the most common member level. Ordering is tier, band, explicit order, then label/key. The frontend resolves `EITHER_HAND` according to available hand slots. Exact source family files were not public in the observed response; do not copy its exact records or infer family membership from names alone.

**Authoritative equivalent.** Wartool `castLoadouts.ts` builds valid career weapon kinds from CareerLine skill masks and filters by item career, optional `twoHanded`, slot and type. WarEmu DevAPI `Items` exposes `id`, `career`, `skills`, `type`, `slotId`, and `twoHanded`; the public Killboard GraphQL item schema does not expose `twoHanded`. Client armour index and API item-set membership are authorized sources for armour membership/progression. A 2026-11-27 DevAPI read-only sample returned 626 live-ready held-slot items for KotBS; this is one career sample, not a complete catalogue export.

**Gear Preview status and gap.** Career-specific API catalogue, Low/Mid/Top progression grouping, set-membership hydration, atomic armour replacement, ranged-only preservation, and Wartool-derived career loadout specifications are implemented. `weaponOptionsFromCatalog` consumes the generated 20,414-row authorized ItemInfo map and validates career mask, raw slot and `twoHanded`; the animation matrix must resolve to a defined non-unarmed stance. Focused browser checks switched through Knight (224 options), Ironbreaker (387), Witch Hunter (325) and Shadow Warrior (70): the first two each exposed valid one-hand/off-hand and standalone two-handed configurations, Witch Hunter dual-wield, and Shadow Warrior ranged; no two-hand/off-hand pairing appeared. Applying a Knight 1H/off-hand selection populated both slots; a 2H selection cleared Off Hand. A Shadow Warrior ranged set remained in its Ranged slot while Archery showed the bow in hand and melee stowed it behind the shoulder. Imported-state restoration and broader career/family/equipment parity remain open. Short canonical labels must display names such as Vale-Walker, Bloodlord, Sovereign and Warlord while full API identities remain internal. See tracker #16–17 and current-task file.

## 4. Appearance and palettes

**Confirmed.** Looks provides career/body-dependent face, hair and other racial options, with category-specific selections and a randomize action. The observed Knight interface labels face, hair, beard and scar/eye-patch choices; colour swatches include hair, skin and eye colour. Dwarf and elf examples show different category sets. Look choices are serialized into the share state. The delivered bootstrap/body/index data provide the lookup structure, but this handoff does not claim every career's option IDs, labels, ordering or palette values were extracted.

**Authoritative equivalent.** Wartool `characterArt.ts` provides `traitChoices`, `traitLook`, and `lookDyes`; DevAPI Figleaf resources expose CharacterArts, ArtSwitches, FigureParts, TintSets and strings. Original character-art records are authoritative for IDs, swatches and race/body applicability.

**Control-resolution detail from the authorized source archive.** ScryTome builds face/hair/beard controls from exact career/body features, accessories next and creator colour panels last. It omits options whose FigureParts cannot resolve; None is offered only when the exported option is explicitly named/marked None. Colour controls retain global trait-byte indexes, and each FigurePart's primary/secondary bindings decide which channel uses the selected palette. Hair and beard can share one Hair colour panel. Never renumber bytes after filtering a missing option or manufacture a None from an empty art record. The archive contains only a subset of body-specific data, so the 24-career control matrix must be reconciled with original creator records and Wartool, not reported as a complete archived ScryTome catalogue.

**Gear Preview status and gap (updated 2026-11-28).** `scripts/generate-gear-preview-character-features.cjs` and `character-features.v1.json` provide career/gender creator labels/order from authorized `pregame_features.csv` and `creationfeatures.txt`; `GearPreview.tsx` exposes the head secondary-palette eye-colour control. `scripts/generate-gear-preview-appearance-palettes.cjs` maps each art's FigurePart `colorChoiceA/B` to packed diffuse/specular palette entries. `figure-part-locations.v1.json` contains 361 targeted FigurePart ID/name/location records and is consumed by shared `gearPreviewTraits.ts`/`WornItems` location ownership. `WornPart` composes selected atlas-1 trait decals in order with per-trait palette dyes. Rendered checks cover KotBS male hair/beard/skin, Witch Elf female hair and Dwarf male beard/skin; no page errors or relevant failed requests. Cross-gender validation found our local Figleaf source resolver had always selected direct `*Male` decal sources when no ArtSwitch was defined. Wartool `wartool2/src/admin/preview/models/figurePartDyes.ts` `resolveSource` selects `female` when `body.gender === 2` and uses the ArtSwitch table only when an art switch is present. Local `resolveFigleafDecal` now matches that behavior; Witch Elf female `de_base_hair_we_a_01` selects female source pair 4709/4712 (with matching TintSet records), rather than male source 468011. Captures show palette 0→9 changing black hair to purple. Imported appearance remains a public API dependency; keep manual controls independent of absent profile fields. Full race/gender and visual parity remains open.

## 5. Assembly, materials and dyes

**Confirmed.** ScryTome's viewer loads body, wearable and attachment resources and composes selected looks before rendering. The delivered dye worker handles diffuse/specular atlas composition from source textures, tint inputs and masks; skin/dye modules and palette indexes are separate from the viewer. Its appearance state supports separate visual overrides. The exact complete material shader constants and per-material NIF-to-WebGL conversion were not established by the public bundle inspection. Do not describe undocumented roughness/specular numbers as confirmed.

**Authoritative equivalent.** Wartool `NpcViewer.tsx` uses ordered `Coverage`, `WornModel`/`NpcModel`, skin composition and ordered worn figure assembly. `figurePartDyes.ts` composes figure/worn-part atlas layers; Figleaf TintSets, textures and decal strings supply source maps. Original item NIF/texture properties and GLB material metadata inform game behavior. DevAPI DyeInfos supplies current dye records.

**Gear Preview status and gap.** Emissaryx owns its Figleaf atlas/dye compositor, primary/secondary equipment channel state, apply-to-all and per-slot controls. Sampled hair, skin, beard, armour dye and decal updates changed rendered pixels. Direct FigurePart decal sources must resolve the gendered male/female values before atlas composition, matching Wartool `figurePartDyes.ts`; otherwise a female hair part can load the male mask/diffuse/tint set and leave palette changes invisible. This path now has male and female rendered coverage. Materials preserve source maps and implement source specular mask decoding; representative Knight body/armour rendered on ANGLE D3D11. Remaining material fidelity across skin, leather, cloth, hair, metal, alpha edges and all item dye masks is incomplete (#4, #19–24). Do not flatten material differences to a universal roughness/lighting change.

## 6. Weapons, animation and poses

**Confirmed.** The bootstrap carries curated per-career weapon combinations and exact item/model slot assignments. The viewer module handles attached models and uses Three.js controls. The observed KOTBS character share rendered sword and shield at the expected hand locations. The public frontend's equipment model/camera behavior is observable, but exact grip offsets and the complete item-to-bone table were not exhaustively extracted.

**Authoritative equivalent.** Wartool `castLoadouts.ts` defines career-compatible item kinds and loadout pairs; `npcAssets.ts` supplies weapon scaling, worn ranks/parts, painted parts and stance resolution; `heldNode` and `matrixWield` resolve nodes/matrix. `castHeldOrders.ts` and `CastScene.poseHeld` process time-based held/stowed transitions. Original `ObjectCsv`/`ItemNif` data supplies held/stowed skeleton nodes and model assignments.

**Gear Preview status and gap.** Selective Wartool career loadout and ranged held/stowed logic are integrated; Shadow Warrior switching between melee and archery altered the rendered bow pose without mutating equipment. Scale data is generated from authorized client tables. Item-ID career/slot/handedness validation is now integrated; full grip/orientation, weapon family, stance/animation coverage remains open (#16–18, #25–27, #56).

## 7. Camera and framing

**Confirmed public implementation (2026-11-27).** ScryTome's delivered `viewer-Ck-ze-jg.js` constructs a perspective camera. The app passes `{autoFrame:false, paperdollCamera:true, viewport:..., partsIndexUrl:"index/bootstrap.json", turntable:false, background:null}`. `paperdollCamera` selects FOV `radToDeg(0.58)` = about **33.23 degrees**; the generic viewer uses **30 degrees**. Initial camera construction uses near `0.01`, far `100`, position `(0,1.2,3)` before framing. Paper-doll view direction is `(0,0,1)`; generic free-view direction is normalized `(0.35,0.25,1)`.

Fit routine `be(margin=1.06)` resets character yaw, computes a world bounding box from base/skinned and visible worn meshes (with bone fallback), calculates projected horizontal/vertical extents using camera basis, aspect and FOV, then shifts the target vertically so boots stay at the bottom while the head/crest may extend above the top. It reserves an approximately 42 CSS-pixel bottom band and allows top extension bounded by 12% of viewport height. The fit camera distance `h` is computed from the projected bounds and then OrbitControls use **`minDistance = 0.05 × h` and `maxDistance = 8 × h`**, damping enabled with factor **0.1**. `paperdollCamera` enforces additional minimum sizing terms (`84 / ((1-F)×f)` and `32×aspect/f`). Near/far planes are recalculated from camera-to-model depth and fitted radius. This creates the very close inspection range visible in the second reference image; at extreme close zoom, body parts and boots can leave the viewport.

At the site viewport (1600×1000 browser), the observed ScryTome canvas measured about **518×848 CSS px**. A loaded Knight of the Blazing Sun with Sovereign equipment showed crest protrusion above the stage boundary and boots on the stone. One `-1500` wheel input produced a torso-scale close-up with the head and boots clipped. This confirms behavior but is not the requested Emissaryx max-zoom acceptance: Gear Preview must keep boots near the bottom at its close limit.

`autoFrame:false` prevents the viewer render loop from automatically reframing on every geometry-update flag. The app requests manual paper-doll fitting and avoids continuous re-fit after ordinary equipment updates; exact per-import/career caller behavior was not fully audited. OrbitControls handle wheel zoom and drag rotation; rotation changes character yaw without requiring model re-scaling.

**Gear Preview comparison.** `GearPreview.tsx` uses FOV 30, Drei `Bounds` margin 1.08, target at computed center + 1.5% of model height, and current limits of `0.58×fitDistance` to `8×fitDistance` with damping 0.1. The zoom range has been restored in source, but the current browser run did not verify zoom extremes. Camera correction is deferred to Phase 2 by user instruction. Keep reset/Fit and career/import as explicit framing events; preserve player camera distance and orientation during equipment, dye, appearance and rotation changes. Use the Scry projection/bounds method independently, with a Gear Preview close cap that keeps boots near the bottom; retain gold/stone background and current frame. Acceptance: fitted Knight/Sovereign crest and boots visible; close zoom substantially enlarges armor, permits slight crest clipping, keeps boots near bottom; zoom smooth; reset/Fit returns default; rotation and ordinary appearance/equipment updates do not change framing. Add a targeted regression script.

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

**Unresolved/verification boundaries.** Archive completeness is not claimed: see the private repository's manifest and pending queue. Exact shader constants and every grip/animation rule still require targeted source comparison; image-level equivalence requires rendered side-by-side verification. Use the authorized archive and local Wartool/client references above; do not repeat public collection unless a hash changes or the manifest shows a specific missing dependency. ScryTome is the permanent visual acceptance standard: matching character, appearance, equipment, dye and pose must render visually identically in Gear Preview. Verify geometry/skeleton, face/hair/beard, armour coverage/layers, materials/shaders/maps, lighting/shadows/colour, weapon transforms, animation/rest pose and output quality side by side at consistent views. Preserve the native Killboard UI, golden background and stone platform.

## 11. GearPreview addon 0.2.1 and original creator-feature data (confirmed 2026-11-27)

**Reference source and reuse status.** Trevor supplied `gearpreview-0.2.1.zip` from [jmaartenson/GearPreview](https://github.com/jmaartenson/GearPreview), an MIT-licensed link producer associated with ScryTome. The archive contains `GearPreview.lua`, `docs/link.md`, the MIT `LICENSE`, UI files and changelog; it does **not** contain `pregame_features.csv` or `creationfeatures.txt`. This project uses its documented data interpretation, not addon runtime, import format or copied code. If a substantial source excerpt is ever reused, retain the MIT notice and licence. The user explicitly does not want an in-game addon, addon import workflow or another share format.

**Creator feature source contract.** Local original-client files are `E:\Warhammer Things\gitlab\Data\DATA.MYP\data\gamedata\pregame_features.csv` and `E:\Warhammer Things\gitlab\Data\DATA.MYP\data\strings\english\pregame\creationfeatures.txt` (UTF-16LE). The CSV's ordered records define creator feature order. Filter rows by exact `FEATURE_CAREER` and `FEATURE_GENDER`; the resulting order is the order of values in `INTERACT_BARBERSHOP_FEATURE_UPDATE`. Each `curValue` is a zero-based option index. Its localized label key is `featureStringIdBase + "_" + (curValue + 1)` in `creationfeatures.txt`. The feature CSV/string table establishes category and display names, but it does not by itself declare the legal per-career option count; the selected character-art `partChoices.optionCount` and available source-backed figure parts bound actual renderable choices. Preserve non-monotonic labels such as Hair 1–9, None, Hair 10–12 instead of synthesizing `value + 1` labels.

**All 24 client career-line mappings.** `GearPreview.lua` `GP.CAREERS` maps client `GameData.CareerLine` numeric values to ScryTome page keys; `docs/link.md` documents the table. This is a protocol mapping, not a body/skeleton map:

| Line | Client career | Page key |
|---:|---|---|
| 1 | Iron Breaker | `IRON_BREAKER` |
| 2 | Slayer | `SLAYER` |
| 3 | Rune Priest | `RUNE_PRIEST` |
| 4 | Engineer | `ENGINEER` |
| 5 | Black Orc | `BLACK_ORC` |
| 6 | Choppa | `CHOPPA` |
| 7 | Shaman | `SHAMAN` |
| 8 | Squig Herder | `SQUIG_HERDER` |
| 9 | Witch Hunter | `WITCH_HUNTER` |
| 10 | Knight | `KNIGHT_OF_THE_BLAZING_SUN` |
| 11 | Bright Wizard | `BRIGHT_WIZARD` |
| 12 | Warrior Priest | `WARRIOR_PRIEST` |
| 13 | Chosen | `CHOSEN` |
| 14 | Marauder | `MARAUDER` |
| 15 | Zealot | `ZEALOT` |
| 16 | Magus | `MAGUS` |
| 17 | Swordmaster | `SWORD_MASTER` |
| 18 | Shadow Warrior | `SHADOW_WARRIOR` |
| 19 | White Lion | `WHITE_LION` |
| 20 | Archmage | `ARCHMAGE` |
| 21 | Blackguard | `BLACK_GUARD` |
| 22 | Witch Elf | `WITCH_ELF` |
| 23 | Disciple of Khaine | `DISCIPLE_OF_KHAINE` |
| 24 | Sorcerer | `SORCERER` |

**Race, sex, body and skeleton authority.** The addon maps career line, sex, and page key only; it contains no race, body-model or skeleton assignments. The original `interface/interfacecore/source/characterselectwindow.lua` provides career/race pairing and male/female creation models (`nil` means that sex is unavailable). Existing Gear Preview `careerRace`, `careerGenderOptions`, `careerBodyByGender` and `basePlayerModelBySkeleton` plus the authorized player-body/figure indexes are the renderer's current model mappings. Keep those concepts separate from addon career IDs. Source-confirmed restrictions currently represented locally are Slayer male-only; Black Orc, Choppa, Shaman, Squig Herder, Chosen and Marauder male-only; Witch Elf female-only; all other listed careers permit both. Race groupings follow the character-select source: Dwarf, Empire, High Elf, Greenskin Orc/Goblin, Chaos, and Dark Elf careers. Chosen requires `cwm`/`cwm_skeleton`, not the generic Chaos Marauder `cmm` rig. No addon field should be treated as authoritative for skeleton selection.

**KotBS control verification target.** Original creator rows are `KNIGHT` / `MALE` rows 70–76 and `KNIGHT` / `FEMALE` rows 98–103 (CSV physical line numbers, including two header records). Male ordered categories: Face, Scar, Hair, Beard, Hair Colour, Skin Colour, Eye Colour. Female: Face, Scar, Hair, Hair Colour, Skin Colour, Eye Colour (no beard feature). English option strings include the source order, e.g. male scar: Eye Patch 1–6, Scar 1–5, None, Skull (CE); male hair includes Hair 1–9, None, Hair 10–12; male beard includes Beard 1–8 then None for the choices present in the art. Male palette names/order: Hair `Graveyard Earth, Bestial Brown, Blonde, Calthan Brown, Ochre Blonde, Khemri Brown, Bleached White, Brazen Brass, Bubonic Brown, Chaos Black, Terracotta, Fortress Grey, Skull White`; Skin `Dark Pale, Bleached Tan, Pale, Sickly, Tan, Natural, Tanned Flesh, Dark Tan`; Eye `Walnut, Green, Yellow Green, Blue, Sky Blue, Yellow, Brown, Dark Brown, Grey, Black`. `looks.json` male Knight art id 174 currently has groups Face 15, Scar 13, Hair 13, Beard 9 and color palettes with 13/8/10 swatches; the names are aligned by creator feature index, but the UI currently synthesizes several labels from `value + 1` and omits eye colour controls. Replace synthetic labels with source string-table names, bind them by filtered creator-feature order, and expose eye colour through the head's secondary palette channel. The art/figure part mapping remains responsible for translating an option index to a rendered part.

**Equipment/visibility fields and events.** `GP.SLOTS` in `GearPreview.lua` maps ten visual slots; `docs/link.md` lists the full `GameData.EquipSlots` table and warns that the character equipment table is keyed by slot number, not necessarily the item's own `equipSlot`. Item state includes public `uniqueID`, `dyeTintA`, `dyeTintB`, and optional `customizedIconName`/`customizedIconNum`; these latter identify appearance overrides because the public profile API omits that field. This project's direct API import remains the planned source; do not adopt the addon's link payload. The observed `VISIBLE_EQUIPMENT_UPDATED` event carries `showHelm`, `showCloak`, `showCloakHeraldry`; it is more reliable than lagging visibility getters. Helm-related hair variant resolution is in Wartool `figurePartDyes.ts` `variantMask`: a worn helm can request the hair figure's `helm` variant, with the highest requested nonzero variant nibble winning. This is source-backed art-part variant resolution, not a blanket hide-hair boolean.

**Creator label/control status.** Earlier claims about invented numeric labels and missing eye-colour UI are superseded: `character-features.v1.json` supplies career/gender creator names/order and the head secondary-palette eye-colour control exists. `figure-part-locations.v1.json` is consumed by shared `gearPreviewTraits.ts`/`WornItems` ownership and `WornPart` atlas composition, following Wartool `traitLook` and `Coverage`. Latest targeted render confirmed KotBS Hair None ↔ Hair 3, Eye Patch 3 ↔ None, hair/beard swatch changes, and High Elf Circlet/Jewellery model changes. The earlier Eye Patch 1 ↔ Eye Patch 3 test compared options sharing the same base parts; None ↔ Eye Patch 3 is the meaningful change check. A front tuft is still reported with a selected hairstyle and should be compared against the source hairstyle asset before changing location ownership. Do not repeat creator, catalogue or FigurePart-location research. Imported appearance accuracy remains a separate API dependency.

## Repeat-use rule

Before researching ScryTome or its associated GearPreview implementation again, read this handoff and the active task/tracker. Reuse confirmed hashed resource names, catalogue schema, tier rules, camera equations and the addon/client creator-feature contract above. Record new observations here with date, exact resource, method, evidence and confidence. Do not introduce a runtime dependency on ScryTome, Wartool or the addon.


### 2026-11-28 focused helm/beard and renderer-mode checkpoint

The earlier 2026-11-27 checkpoint below has been superseded. The Ruin helm's requested-variant nibble 8 now removes selected hair FigureParts and decals, claims hair locations from the complete generated hairstyle location set, and prevents the head from reclaiming those locations. This follows Wartool `NpcViewer.tsx` `Coverage`/`WornModel` filtering. The hardware-WebGL regression passes front/rear with Ruin on/off; hair remains visible under City Watch variant 4. This is a targeted player configuration check, not exhaustive career coverage.

The beard atlas uses the NPC `skin_1` under transparent decal pixels. Local beard colour follows creator hair colour by default, with an explicit beard swatch override; rendered face remains present when beard geometry changes. Full palette/material parity remains open.

Only `GearPreviewLighting.tsx` and its mode wiring were selectively adapted from review checkpoint `fec28bf`; local helmet, hair, beard and equipment renderer code was retained. `?gpRenderer=legacy|studio|studio-pbr` is reversible and is not serialized into character state. Legacy remains the default. Equipment-cleared KOTBS base-character front/rear captures were visually compared with the supplied ScryTome share after clearing equipment there too. Legacy is darker, studio improves highlight readability, and studio-pbr makes skin over-bright/glossy. Rear orbit sensitivity is close but not identical; no mode passes identical-render acceptance. A separate City-Watch selection inspection found local worn equipment composition differs despite the same set label. The experiment did not change camera code, the golden background, stone platform or native UI. See `GEAR_PREVIEW_CURRENT_TASK.md` for captures and next action.

### 2026-11-27 focused helm/beard rendering checkpoint (historical; superseded)

At that checkpoint hair still affected pixels with Ruin equipped. The then-current implementation had selected only a location-23 hair mesh while the Ruin model covered 19–24 and 27; this led to the subsequent complete Wartool coverage fix. Beard skin underlay was then under development. Do not use this historical status as current verification.

### 2026-11-28 authorised bundle and rendering acceptance update

The private [ScryTome reference archive](https://github.com/Emissaryx/scrytome-reference) was created with Wholdar's explicit authorisation. It contains the published entry document, dynamically referenced JavaScript (including Three.js and the dye worker), all 13 available source maps, extracted/formatted embedded sources, readable bundle copies, the bootstrap, recursively identified public configuration and a per-resource SHA-256/status manifest. Collection continues through a persisted queue; the manifest records pending JSON manifests and large game assets intentionally not copied. Consult the repository before any repeated investigation. The archive is not a Killboard dependency.

Source-map behavior relevant to helmet/hair: ScryTome derives a `hairState` starting at `full`, then checks resolved worn models in order `body`, `belt`, `boots`, `gloves`, `back`, `shoulders`, `helm`; a model's `stateOverride.hair` replaces that value, so the last applicable override wins. The viewer resolves the selected hair FigurePart against `baseVariants[bodyKey].hair`; state `none` deletes the hair entry, otherwise it chooses a matching FigurePart state variant when present. This is distinct from mesh location suppression. Compare this implementation with the requested Wartool `Coverage`/`WornModel` flow; do not substitute one rule for the other.

Permanent acceptance: matching character, appearance, equipment, dye and pose must render visually identical in Gear Preview and ScryTome. Side-by-side checks at consistent views are required across geometry/skeleton, face/hair/beard, armour coverage, materials/shaders/maps/filtering, lighting/shadows/colour, weapon attachment/scaling, animations/rest poses, resolution and antialiasing. Preserve the Killboard UI and golden background/stone platform. The workload row is not complete from successful loads or pixel hashes; use the tracker to verify and count each existing implementation milestone.


### 2026-11-28 targeted appearance and Marauder follow-up

Witch Elf female eye-colour endpoint selection changed the frozen-frame eye ROI; magnified before/after captures were inspected and show a purple iris shifting to dark blue/black. Captures: `%TEMP%\gear-preview-witch-elf-eye-before.png`, `%TEMP%\gear-preview-witch-elf-eye-after.png` and corresponding `-zoom.png` crops. This supplements the female hair 0→9 and Dwarf male beard/skin tests; it does not establish all race/gender appearance parity.

Marauder's 1,094-row authorized weapon catalogue includes 117 metadata-backed two-handed items. Wartool `wartool2/src/admin/preview/cast/castLoadouts.ts` grants Marauder Axe, Hammer and DualWield but not GreatWeapons, so the UI correctly exposes 266 valid configurations without those two-handed catalogue records. Hardware-WebGL checks selected an authoritative 1H dual-wield pair and solo 1H; both report `twoHanded:false`, Off Hand clears for the solo selection, and the inspected screenshots show the expected loadouts. There were no page or GraphQL errors. This source-backed distinction prevents treating valid career filtering as missing catalogue data. #17 remains In Development.


### 2026-11-28 White Lion weapon compatibility

The authorized White Lion snapshot has 849 weapons: 724 metadata-backed two-handed and 125 one-handed. Hardware-WebGL verification through `scripts/gear-preview-verify-white-lion-loadouts.cjs` found 41 UI configurations, 32 two-handed choices, no weapon offhand pair, and two named Besieger preset great axes. The selected Greataxe of the Dead (item 129838649/model 9937) matched `twoHanded:true`; solo Obsidian Khopesh of Nagash (item 2000038/model 7284) matched `false`. Both left Off Hand Empty. Front great-axe and front/rotated one-hand captures were inspected; the axe was visibly held in hand at the rotated view. No page or GraphQL errors. Captures: `%TEMP%\gear-preview-white-lion-twohand-axe.png`, `gear-preview-white-lion-onehand-solo.png`, `gear-preview-white-lion-onehand-rotated.png`. #17 remains In Development.


### 2026-11-28 Zealot dagger and charm compatibility

Hardware-WebGL run `scripts/gear-preview-verify-zealot-loadouts.cjs` found 153 Zealot options, including 110 dagger+charm pair configurations and solo daggers; there were no invalid two-handed pairs or browser/API errors. Notched Skinflayer of Triumph (item 2015490/model 3249) matched held metadata type 12, Main Hand slot ID 10 and `twoHanded:false`. 1h fetish for zealot 2 (item 690007/model 9974) matched type 25, Off Hand slot ID 11 and `false`. Solo Obsidian Kris of Nagash (item 2000050/model 7516) matched dagger type 12, Either Hand slot ID 13 and `false`; applying it cleared Off Hand. Front/rotated captures were inspected; the rotated view shows both the dagger and charm held. Captures: `%TEMP%\gear-preview-zealot-dagger-charm-front.png`, `gear-preview-zealot-dagger-charm-rotated.png`, `gear-preview-zealot-dagger-solo.png`. #17 remains In Development.


### 2026-11-28 Black Orc shield and great-weapon compatibility

On hardware WebGL, `scripts/gear-preview-verify-black-orc-loadouts.cjs` populated 380 Black Orc weapon options from the complete career snapshot. Ka Acaena, Tormentor of Souls (item 2000106/model 7286) is an axe with Either Hand slot ID 13 and `twoHanded:false`; paired with Dwarf Beer Shield (129838764/model 4868, Off Hand slot ID 11, false), the pair rendered on the Black Orc body. Great Sledge of the Dead (129838911/model 10884) uses Main Hand slot ID 10 and `twoHanded:true`; choosing it cleared Off Hand. All 364 two-handed catalogue records are source-backed, no invalid 2H/off-hand configs were exposed, and there were no page or GraphQL errors. Inspected screenshots: `%TEMP%\gear-preview-black-orc-axe-shield.png` and `gear-preview-black-orc-twohand.png`. #17 remains In Development.
