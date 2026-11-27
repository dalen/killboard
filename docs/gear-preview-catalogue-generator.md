# Catalogue generator handoff

Independent contribution: scripts/generate-gear-preview-catalogue.cjs, commit 41ba30bcc025660d4a977445637ded66dd73a95e. No active feature files edited.

## Use

Node 18+ (native fetch and AbortSignal.timeout). Start with:
```sh
node scripts/generate-gear-preview-catalogue.cjs --self-test
node scripts/generate-gear-preview-catalogue.cjs --input snapshot.json public/gear-preview/catalogues/v1/IRON_BREAKER.json
```
Snapshot envelope: {career, source:"authorised-export", sourceRevision, generatedAt (ISO), complete:true, armor:[], weapons:[]}. Arrays contain the existing lightweight GearSetCatalogItem rows, with all source pagination complete. Input may come from authorised local data or a confirmed complete career export. Do not mark a partial capture complete. The compiler preserves sparse sets, null models, full membership references, distinct item/set identities and original row order. It validates slots, career restrictions, duplicate conflicts, set consistency and source metadata. It does not infer race/model availability or curated weapon families: use the existing runtime compatibility guards. Fixture data is not a game catalogue.

If a maintainer has approved a one-career public API export and local source is unavailable:
```sh
node scripts/generate-gear-preview-catalogue.cjs --fetch-one-career IRON_BREAKER RELEASE_REVISION public/gear-preview/catalogues/v1/IRON_BREAKER.json --approved-api-export
```
This deliberately requires an explicit approval flag, requests one career at a time, at most 100 pages per stream, at least one second between requests, 30-second request timeout, no retries, no automated multi-career crawl. Do not run it on production without appropriate maintainer approval. It refuses partial streams, repeated cursors, GraphQL errors and conflicting rows. Output is written only after both streams complete; existing files are not overwritten. Use a new output path for updates. SHA-256, byte count and row counts are printed. Prefer existing complete exports to duplicate network scans.

## Integration contract

The output retains armor and weapons arrays matching the current catalogue consumer, with schemaVersion:1, career, source, sourceRevision, generatedAt, complete and counts. Keep authoritative gameplay item IDs distinct even when visual signatures match. Existing runtime compatibility, grouping and selected item hydration remain in place. A small integration can load a versioned per-career JSON snapshot before any live discovery. Validate version/career/completeness, keep request sequence guards, and retain independent error states. Do not introduce a production fallback that silently makes 100+ API calls. Agree on generated catalogue freshness and refresh procedure before release. No need to rewrite the renderer.

The current generator is intentionally an intermediate snapshot compiler, not a normalized final-size catalogue or curated weapon set generator. It retains standalone cloak/helm rows. Measure actual output sizes before further compression and use HTTP caching; do not fetch all 24 careers on initial page load. No real catalogue has been generated here; no live API traffic was issued. Twelve synthetic assertions of the same pure compiler passed in the review environment. Node CLI and local browser integration still require verification.

## Two follow-up correctness checks

At the inspected ranged-selector checkpoint, the weapon dropdown calls applyCatalogSet(selected, heldSlots, 'weapon') for every configuration. A ranged-only configuration contains just RangedWeapon, so applyGearSet may clear main/off-hand as well. Verify a Shadow Warrior with existing melee weapons retains them when selecting only a ranged weapon. Distinguish single-slot choices from intentional full weapon set replacement; do not alter intended two-handed/off-hand clearing. This is a source-derived risk, not a reproduced browser defect.

applyCatalogSet hydrates full items, filters results and proceeds whenever hydrated.items.length > 0. Missing expected detail rows or failed compatibility checks can silently produce a partial set and clear the current outfit. Before committing equipment state, compare the hydrated expected slot/item IDs against the chosen compatible members, and keep the outfit unchanged on incomplete hydration. Fetch selected item IDs only, unless additional set members are actually needed; respect the 50-item limit. A source-confirmed missing mesh is not a missing item detail and should retain its icon, as already implemented.

Keep Codex's independent catalogue failure fix; this contribution does not replace it. Selectively integrate the script/docs rather than merge the entire review branch. No tracker credit until real catalogue and rendered integration are verified.
