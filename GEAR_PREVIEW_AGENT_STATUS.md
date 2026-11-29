# Gear Preview Agent Status

Updated 2026-11-29 17:51Z. Lead checkout: `C:\Users\Trevor\.codex\worktrees\gear-preview-tattoo-colour-2026-11-29\killboard-emissaryx`; verify HEAD against origin/codex/gear-preview before edits. Prior prototype preserved unaccepted. Maximum three owned headless hardware-WebGL sessions; each owner cleans resources.

| Agent | Workload | Files / boundary | State and evidence required |
|---|---|---|---|
| `/root/equipment_verifier` | #10 | Primary checkout; verifier-only `scripts/gear-preview-verify-armor-slot-next*.cjs` | **Already-active work complete; no more compatibility cases assigned.** Latest City-Watch Casque item5382 equips in KotBS Helm with `helm_hvy_02_b/emm` and is excluded from Shoulder. RTX3080Ti hardware WebGL; no relevant errors; browser/server/lock cleaned. `scripts/gear-preview-verify-armor-slot-next28.cjs`; capture `%TEMP%\gear-preview-armor-slot-next28\city-watch-helm-front.png`. Preserve next27 separately unless independently verified.
| `/root/equipment_verifier` | #10 | Primary checkout; verifier-only `scripts/gear-preview-verify-armor-slot-next*.cjs` | **Existing next27 case was already active when user stopped additional compatibility investigations; do not queue further cases.** Completed through next26: latest Ironbreaker unique item2045 is accepted in Pocket2, excluded in Pocket1. Preserve next27 if its current run completes. Hardware-WebGL cleanup required.
| `/root/weapon_grip` | #56 | Isolated worktree `C:\Users\Trevor\.codex\worktrees\gear-preview-knight-reselect-2026-11-29\killboard-emissaryx`; `GearPreview.tsx` plus `scripts/gear-preview-verify-besieger-selector-reselection.cjs` only | **Fix integrated locally in primary and lead rerun passed.** Separates Besieger preset load from generic catalogue readiness; same-career reselection preserves ready catalogues. Hardware-WebGL verified 29 armor + 224 generic weapon choices, pair/2H/restore, exact identities/states, front/rear. Four optional textures 404; no page/GraphQL/relevant failures. No production change.
| `/root/hair_regression` | Renderer foundation | `C:\Users\Trevor\.codex\worktrees\wartool-render-extraction-2026-11-29\harness` only; no Wartool/primary/prototype edits | **Single focused developer.** Actual route redirects to GitLab sign-in; harness imports original `NpcViewer` unchanged with a local provider adapter. First render the exact male KotBS Art174 Face1/Hair1/Beard1/Eye Patch1 City-Watch visible-helm case; derive source bytes/palette, inspect hardware-WebGL captures; then extract/compare. No equipment cases or other workload until foundation parity. |

Lead owns all shared documentation, workload status, integration and final regression. Other existing process/worktree activity is not assumed to be owned or stoppable; do not close unrelated browser/server sessions. Agent handoffs must include tested HEAD/worktree, command, hardware renderer, screenshots, errors, remaining gaps and cleanup confirmation. No deployment or Dalen production change is authorized.

### Resume update — 2026-11-29 15:41Z

`/root/hair_regression` remains priority 0 and retains exclusive ownership of `GearPreview.tsx` and the head-assembly regression. User-confirmed ScryTome state contract is now recorded in Current Task, Regression Register, ScryTome/Wartool handoffs and workload correction: visible gear order body→belt→boots→gloves→back→shoulders→helm; last non-null hair state wins; select same-style variant or remove for `none`. Current Wartool/client inventory finds full Emm Hair1 geometry available, generic Emm helm hair but no source-confirmed per-style Emm helm variant. Prioritize full selected-hair restoration for hidden/removed helms; ScryTome's one alternate GLB 403 does not block it. Verify Sovereign + Show Plain Helm against exact matching Scry state before calling it reproduced.

`/root/weapon_grip` completed its Witch Elf #56 sample at cab96df: automatic preset selected Daggers 22054/22055, `dw` stance and share state matched; front/rear RTX3080Ti captures inspected, no page/GraphQL/relevant requests failed, server/browser/lock cleaned. It is reassigned to the next uncovered career. `/root/engineer_rifle_stance` remains on a second #10 equipment slot/path. Lead owns the listed documentation only; no `GearPreview.tsx` or hair verifier edits.

### Parallel work resumed — 2026-11-29 15:43Z

`/root/weapon_grip` completed a Witch Elf #56 sample at cab96df: automatic Besieger pair Daggers 22054/22055, source EITHER_HAND metadata, `dw` stance and shared item state matched; inspected RTX 3080 Ti front/rear captures; no page/GraphQL/relevant HTTP failures; browser/server/lock cleaned. Reassigned to the next uncovered career.

`/root/engineer_rifle_stance` completed the fifth #10 compatibility sample: Swordmaster Jewellery 3 Triumphant Hoeth Medallion item5127/model787 equips and serializes exact identity; Ironbreaker receives no result. Hardware WebGL; no page/request failures; browser/server/lock cleaned. Reassigned to the sixth distinct slot/path.

`/root/hair_regression` confirmed Scry hair-state masks from `hairStateSources[*].figpart` resolve on the actual selected FigurePart/body: 4→helm (394), 8→none (82), 2→hat (72); zero/unknown full; some mappings vary by body. Generic state resolver implementation is now in progress; its sole files remain `GearPreview.tsx` and `scripts/gear-preview-verify-head-assembly.cjs`. Lead owns documentation/integration.

`/root/weapon_grip` also completed the Archmage #56 sample at cab96df: exactly two source-backed solo 2H staves, default Longstaff22044 (Windstaff22045 remains optional), Main Hand only, `st` stance and shared identity match. Inspected front/rear hardware-WebGL captures; no page/API/relevant request failures; port4202/browser/lock cleaned. Reassigned to the next uncovered career.

`/root/engineer_rifle_stance` completed a sixth #10 sample at HEAD `03c76abd14f6ab4f8ded943dee7665a425d8bfe8`: race-restricted Broken Axe207008/model1151 appears/equips in Witch Elf Pocket1 and is excluded for Swordmaster. RTX 3080 Ti / ANGLE D3D11; no page/network/relevant HTTP failures or optional decal 404; browser/server/lock cleaned. It is reassigned to another distinct slot/path; #10 remains open.

Hair verifier is tightening a misleading whole-frame hash assertion: first comparison of City-Watch Show Plain Helm versus explicit None had different canvas SHA, but the inspected head ROI and full Hair1 geometry were visually identical. Treat only head-region geometry/pixel evidence as relevant; no defect is inferred from off-head/async frame drift. The agent cleaned browser/context/lock; its isolated Vite 4184 remains active only while the agent continues tests and must be stopped on completion.

`/root/engineer_rifle_stance` completed a seventh #10 sample at HEAD `03c76ab`: Archmage Trophy1 item303157/model6481 appears/equips with source career restriction and exact share identity; Ironbreaker is excluded. RTX3080Ti hardware WebGL; no page/request/relevant HTTP errors; one optional dwarf beard 404; browser/Vite/lock cleaned. Reassigned to an eighth distinct case.

`/root/weapon_grip` completed a seventh distinct #56 sample for Warrior Priest at `03c76ab`: Battlehammer22026+Buckler22028 automatic 1H pair; Hammer22029 solo 2H; exact labels/stance/share state, front/rear inspected RTX3080Ti captures, no page/GraphQL/request failures, browser/server/lock cleaned. Two optional Empire resource 404s remain unrelated. Reassigned to next career.

`/root/engineer_rifle_stance` completed an eighth #10 slot/path verifier at `03c76ab`: Archmage ranked trophy303157 is accepted in exact Trophy1, rejected in Trophy2, hardware-WebGL checks passed, no page/request/decal errors; its own browser/server cleaned. A lock belonging to another agent's live PID was left untouched. Reassigned to the next uncovered slot/path.

`/root/weapon_grip` completed an eighth distinct #56 career, Bright Wizard, at `03c76ab`: Kindlestave22024 solo 2H default, Emberstave22025 separate solo option, `st` stance/shared state and source held nodes verified; front/rear hardware-WebGL capture inspected, no page/API/request failures, one optional specular 404; browser/server/lock cleaned. Reassigned to the next missing career.

`/root/engineer_rifle_stance` completed a ninth #10 sample at `03c76ab`: Ironbreaker Pocket2 item2045 accepted; Swordmaster excludes that ID but retains a distinct same-named Swordmaster item2061. Exact identity/restriction, hardware WebGL and no relevant request errors; its own browser/server/lock cleaned while another lock remained untouched. Reassigned to another slot/path.

Hair owner implementation update (2026-11-29 15:57Z): the generic visible-equipment resolver is now in `GearPreview.tsx`. It applies mask requests to the resolved body-specific FigurePart, chooses exact indexed `hat`/`helm` variants, removes hair for `none` or absent requested variants when state metadata exists, and retains full hair for legacy metadata-free entries. Initial Show Plain Helm vs Helm None comparison was judged by head ROI, not whole-canvas SHA: Hair1 appeared identical; ROI delta ~1.1%, MAE0.94. Owner is adding durable source-mask/transition assertions and front/side/rear captures before a final run. No integration pass yet; owner retains file exclusive access. Browser context/lock cleaned, agent-owned Vite4184 remains active only while testing.

`/root/engineer_rifle_stance` completed a tenth #10 sample at `03c76ab`: Engineer Jewellery1/2 alias finds Adept's Band401422, Witch Hunter excludes it; exact ID/share state, RTX3080Ti hardware WebGL, no relevant page/request failures, own browser/server/lock cleaned, another lock preserved. Reassigned to another distinct path.

`/root/engineer_rifle_stance` completed an eleventh #10 Jewellery2 alias case at `03c76ab`: Engineer accepts Adept's Band401422 into Jewellery2 via alias; Witch Hunter excludes it. Hardware WebGL, exact state and zero relevant failures; browser/server/lock cleaned. Reassigned.

`/root/weapon_grip` completed Knight of the Blazing Sun #56 source-backed pair/2H sample with inspected front/rear WebGL views and cleaned resources. It found the Knight weapon-set control stayed disabled despite populated presets and catalogue-ready status; automatic selected default still rendered correctly. Agent is assigned a focused behavior check across readiness/careers before returning to the next missing #56 career.

`/root/engineer_rifle_stance` completed a twelfth #10 sample at `03c76ab`: native Jewellery4 Archmage item437011/model3902 selected/equipped; Swordmaster excluded. Hardware WebGL, no page/network/relevant asset errors, own browser/Vite/lock cleaned while another lock was preserved. Reassigned to next distinct slot/path.

`/root/engineer_rifle_stance` completed a thirteenth #10 sample at `03c76ab`: Witch Elf equips Dark Elf/Greenskin/Chaos compatible Standard187705; High Elf Swordmaster excludes it, exact state retained. Hardware WebGL, no page/request errors, full cleanup. Reassigned to next distinct compatibility case.

`/root/weapon_grip` confirmed a second #56 defect using verifier `scripts/gear-preview-verify-besieger-selector-regression.cjs`: Warrior Priest weapon catalog reaches ready and enables/selects/restores presets; Knight of the Blazing Sun shows a correct loaded pair/default plus valid solo 2H and share state, but remains disabled at `Loading weapon sets…` through 45s. The screen also reported `Loading armour sets…`. Selection could not be tested because the control was disabled. No page/API/failed requests; screenshot `%TEMP%\gear-preview-besieger-selector-knight.png` inspected; browser/port4206/lock cleaned. Agent now inspects only non-overlapping catalogue loader/helper modules; no edits to GearPreview or shared docs.

`/root/engineer_rifle_stance` completed a fourteenth #10 Event-slot sample at `3f9cf14`: Ironbreaker accepts Royal Medal of Brawn225003; Archmage excluded; exact state/hardware WebGL, no page/request failures, own browser/server/lock cleaned. Reassigned for another path.

Lead inspected priority hair front/rear screenshots at 2026-11-29 16:20Z: full Hair1 geometry is present from rear in City-Watch hidden/removed helm and Sovereign Show Plain Helm. The visible City-Watch helm remains an explicit ScryTome hairline mismatch. Specialist reports full multiview run and `npm test` success, but exact final verifier diff/bookkeeping and code review are still pending. Browser resources cleared; Vite ownership confirmation requested.

`/root/engineer_rifle_stance` completed a fifteenth #10 Off Hand alias check at `3f9cf14`: Swordmaster shield item2436 appears/equips under `[OFF_HAND,EITHER_HAND]`; Archmage excluded; exact share state and hardware WebGL pass, no request failures, own resources cleaned and unrelated lock preserved. Reassigned.

### Priority shift — 2026-11-29 16:26Z

`/root/hair_regression` is now the isolated renderer-prototype owner, worktree `C:\Users\Trevor\.codex\worktrees\gear-preview-head-render-prototype-2026-11-29\killboard-emissaryx`, detached `3f9cf14`. It will start from Wartool's complete `NpcViewer`/`WornModel`/`Coverage` pipeline and ScryTome composition, build only head/face/hair/beard/skin/helm/materials, select an exact source-backed asset configuration, and prove visually against both references front/side/rear before any integration. Existing tattoo-colour worktree WIP is preserved and frozen; it is not the prototype base.

`/root/weapon_grip` completed the Knight selector diagnosis: initial generic set is ready/enabled (225 options); reselecting Knight clears catalogue state, unchanged `previewCareer` skips generic loader, while Besieger success leaves generic state loading. Warrior Priest change/selection works. No app edits. It is released for reassignment. `/root/engineer_rifle_stance` continues #10 verifier work in its existing scope.

`/root/engineer_rifle_stance` completed a sixteenth #10 case at `3f9cf14`: Swordmaster Main Hand item2412 appears through `[MAIN_HAND,EITHER_HAND]`, Archmage excluded, exact state and hardware WebGL pass, no request/asset errors, resources cleaned. Reassigned.

`/root/engineer_rifle_stance` completed a seventeenth #10 case at `d9d5bdd`: Witch Hunter equips Empire-only Ranged Weapon129838799 (held mapping available), Swordmaster excluded; exact identity/hardware WebGL, no page/request failures, two optional asset 404s, resources cleaned. Reassigned.

Prototype candidate is source-resolved: Rune Priest model5196 / Dwarf `dwm`, Art139 Face1 `base_head_a_01` byte0, Hair13 `base_hair_a_01` byte12, Beard1 `base_beard_a_01` byte0; helm part `dw_helm_cast_01_a` maps to GLB geom `dwm_helm_rp_03_a` regions19,23 and Scry model hair request mask8→none. The first hardware-WebGL render fails with helm hidden: Hair13 obscures the face. The isolated prototype agent found it used only `base_body_01` as host, unlike Wartool's complete NPC composition with skin atlases/native head parts. Agent is adapting full NPC composition and data-driven `traitLook`/FigurePart location ownership; this is pending visual verification. See `%TEMP%\gear-preview-head-prototype\` for rejected initial captures.

`/root/weapon_grip` completed a tenth #56 career sample at `d9d5bdd`: Disciple of Khaine exact source four items/six 1H pairs; auto Xiphos+Blood Ward, manual Painblade+Blood Ward and restore verified, exact state/stance, front/rear WebGL captures, no request errors and cleanup. Reassigned to next missing career.

`/root/engineer_rifle_stance` completed an eighteenth #10 case at `d9d5bdd`: Black Guard item1875 EITHER_HAND accepted in Main/Off; Witch Elf excluded by career despite same race; exact state, hardware WebGL, zero request failures, all owned resources cleaned. Reassigned.

`/root/weapon_grip` completed an eleventh #56 career, Squig Herder: Stabba22018 Main Hand + Twanga22017 Ranged, correct source no-pair fallback, `sp`, exact share state and opposite-angle hardware-WebGL capture; no page/API/request failures, three unrelated Goblin decal 404s, resources cleaned. Reassigned.

`/root/weapon_grip` completed a twelfth #56 career, Choppa, at `d9d5bdd`: only valid solo Bigchoppa22014 2H preset (Rippa22012 is not paired with itself), `ga`, exact share state and front/rear captures inspected; no page/API/request errors, browser/server/lock cleaned. Reassigned.

## Current focused verifier progress — 2026-11-29

`/root/engineer_rifle_stance` #10: item12983209 Maidenshield Belt maps to a female-only `hef` FigurePart; female Swordmaster equips it and male excludes it although the public query returns it. Hardware-WebGL validation passed in `scripts/gear-preview-verify-armor-slot-next21.cjs`; browser/server cleaned. Prior distinct item5035 (`hem`-only Back FigurePart) remains in `scripts/gear-preview-verify-armor-slot-next20.cjs`. Agent continues another compatibility case.

`/root/weapon_grip` #56: Sorcerer offers source-mapped Warstaff22056 and Dharstaff22057 as solo two-handed presets, defaults to Warstaff, keeps offhand/ranged empty, and preserves item/stance share state. Front/rear hardware-WebGL captures inspected; no page/API/request/relevant asset failures. `scripts/gear-preview-verify-besieger-next-career13.cjs`; browser/server cleaned. Next case: Shaman. Slayer and Rune Priest samples are in scripts `...career12.cjs` and `...career11.cjs` respectively.
