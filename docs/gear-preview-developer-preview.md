# Gear Preview Developer Preview

## Purpose and access

The Dressing Room is available only at the direct route
/character/:id/gear-preview. This pull request adds no navigation, character-tab,
menu or search link. The page is labelled **Developer Preview · ongoing** and sets
noindex,nofollow,noarchive while it is active.

The renderer page is lazy-loaded. Ordinary Killboard routes do not request its
JavaScript/CSS chunk, career catalogues, appearance data or WarEmu character-model
assets, and do not issue Gear Preview GraphQL operations. Three existing shared
Warhammer UI images under public/gear-preview/ui/ can still load on ordinary pages;
Dalen's current Armory and shared profile controls already use those same files.

## Candidate basis

This branch is based on Dalen main commit
429aebab3e96af75ec9bb3d3f9d8826d8822bc16. Updated candidate: `ec5456cb599c97e7b1fec1b5e4d938f6ebe56930`, draft PR
[1082](https://github.com/dalen/killboard/pull/1082). GitHub Actions Build run
[46209423527](https://github.com/dalen/killboard/actions/runs/46209423527) passed. It carries the route-scoped Gear Preview
implementation, renderer dependencies, authorized game-data mappings and catalogue
snapshots, plus the original client UI crops/fonts used by the two side panels. It
reuses the current Killboard shell, shared navbar, CharacterItemPopup, paper-doll
slot art and existing UI textures. It contains no private ScryTome archive, credentials,
development hooks or unrelated fork features.

## Female Figleaf texture/dye source correction

This candidate selectively includes the verified resolver correction from Emissaryx
development checkpoint `36d350a`. For direct Figleaf decal fields with no ArtSwitch,
female bodies (`gender === 2`) now select the corresponding female mask, diffuse,
specular, tint and texture source fields. ArtSwitch records continue to resolve
through the race/gender switch table. This matches Wartool's
`figurePartDyes.ts` `resolveSource` behavior and adds no runtime dependency on
Wartool, ScryTome or the private reference archive.

Later development checkpoints through `6dc8df6` were reviewed for additional
release-critical fixes. They contain verification-only career loadout scripts and
technical/workload notes; no further confirmed candidate-critical code changes were
identified. Their unfinished work remains outside this release candidate.

## Verification

Verified locally against a production Vite build:

- npm ci --ignore-scripts --no-audit --no-fund
- npm test (TypeScript, production Vite build and type-aware Oxlint)
- npm run build
- Headless hardware-WebGL browser: opened the direct route and refreshed it; the
  populated character render, shared Killboard navigation, in-progress label and
  route-level robots metadata were present with no page errors or failed requests.
- Focused hardware-WebGL career/loadout regression: Warrior Priest loads its default
  Sovereign set, the default-set button reapplies it, and authoritative held-item
  metadata validates a 1H hammer+shield and a standalone 2H hammer that clears Off
  Hand. Swordmaster career switching populates the Sovereign armour selection and
  career equipment choices. No page or GraphQL errors. The set search now retrieves
  membership IDs and hydrates only the chosen set, avoiding the API's maximum-field-
  cost rejection caused by nested rich item fragments.
- Ordinary character page made no preview chunk, preview data, model-asset or
  Gear Preview GraphQL requests. It loaded only three Warhammer skin images already
  referenced by Dalen's shared Killboard UI.
- Document width matched the viewport and side panels had no horizontal overflow at
  1600×1000, 900×900 and 390×844.
- After the female resolver correction, Witch Elf female hair colour endpoints
  changed the rendered hair ROI (black to purple), and eye colour endpoints changed
  the iris ROI (purple to dark blue/black). Dwarf male beard/skin and KotBS male
  hair/beard/skin palette checks also changed their rendered regions. All runs had
  no page errors or relevant failed asset requests.
- Current desktop captures show the Dressing Room with Looks and Dyes panels at
  `%TEMP%\gear-preview-release-updated-left-dressing-room.png`,
  `%TEMP%\gear-preview-release-updated-right-looks.png` and
  `%TEMP%\gear-preview-release-updated-right-dyes.png`; combined view:
  `%TEMP%\gear-preview-release-updated-desktop-looks.png`.

Build output includes the repository's existing Sass deprecation notices and a
large-chunk warning. Gear Preview is emitted as its own lazy route chunk; it is not
downloaded by ordinary routes.

## Known limitations

- This is a limited experimentation preview, not a completed release of all 65
  workload requirements and not a claim of full ScryTome visual parity.
- A few client equipment models are unavailable from the public asset library;
  Belt model 2630 is documented in the master handoff. Some appearances can show a
  compatible substitute when their source model is unavailable.
- Slayer has a known hair GLB 404 (dw_base_hair_sl_c_01/dwm.glb); its catalogue
  selector still matches the authorized snapshot. This was not exercised in this
  focused release browser run.
- Full career-by-career rendering, import/restore, dye, weapon animation and
  responsive matrices remain part of the continuing master workload.
- The preview still relies on the existing public Killboard API and public WarEmu
  client asset library. No ScryTome runtime dependency was introduced.

## Rollback

Before merge, close or abandon this pull request; Dalen's main is unchanged.
After a future merge, revert the pull request through GitHub's revert action or revert
its merge/squash commit. The direct route and renderer/data additions will be removed.
Keep public/gear-preview/ui/ assets that were already present on Dalen's base branch:
the live Armory, profile tabs and scroll panes use those shared Warhammer textures.

No merge or deployment is part of this candidate.
