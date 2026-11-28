# Killboard API requests and data limits

Updated: 2026-11-28

This file consolidates API limitations already recorded in `CONTINUOUS_IMPROVEMENT.md` and the checked-in schema review. It does not reopen the upstream schema investigation. The checked-in generated schema was previously compared with production; the named upstream commits added no relevant API capability. Revisit a limitation only when new server/schema evidence appears.

## Equipment discovery and comparison

### Available now

- `items(usableByCareer:)` supports server-filtered career-compatible item browsing. Item records expose career and race restrictions, slot, rarity, rank/renown requirements, stats and `itemSet` membership.
- `ItemSet.items` exposes the set's item records, and `ItemSet.bonuses` exposes piece thresholds with `ItemStat` numerical bonuses and `Ability` effects. Existing Item detail and character Equipment code already use these relations. Character gear aggregation adds equipped-item and talisman stats, counts pieces by set, and applies numerical set bonuses only at reached thresholds; the tooltip shows threshold effects and whether they are active.
- The client game-data export `INTERFACE.MYP/interface/interfacecore/tome/oldworldarmory/armor_set_entries.csv` is a compact set catalogue (205 item-ID entries across 38 set rows) with career-specific item IDs. `armor_set_tier_entries.csv` maps the set IDs to tiers, and `career_column_entries.csv` maps its 24 columns to game career IDs. A bounded check of the export's first set row against production returned 24/24 corresponding career-restricted item records and their per-career `ItemSet` records.

### Equipment implementation decision

Armor-set discovery and comparison are **not currently API-blocked**. Phase 2 can use the small game-native set index to select only the chosen career's item IDs, then request those IDs with bounded `items(where: { id: { in: [...] } }, first: ...)` queries and group the returned records by `itemSet`. On selecting two sets, fetch only those sets' member items and bonus relations, not the entire item collection. Validate that the selected career's item restrictions agree with the catalogue, and show recorded requirements and conditional effects as returned. Keep incomplete sets, missing records and unequal piece counts explicit; do not claim a definitive upgrade when coverage differs.

The source catalogue is dated and may be incomplete or stale. Before shipping Phase 2, compare every selected set's expected IDs with returned records, check slot/requirements/restrictions and bonus thresholds, and provide an explicit missing-data state. The current Item filter has no set or acquisition-source argument. A server-side set/source filter could improve broad filtering, but is not required for a bounded catalogue and two-set comparison. Recorded vendor/quest/chapter/creature/game-object relations can be displayed where present; they do not prove current availability, drop chance, or that an acquisition source is exhaustive.

The Data commit `002ca94d95797fb09aa14e59a7a4bb2b4f2e60a0` changed ability/component exports and English ability text, not item or armor-set data. It does not refresh this catalogue. Do not modify the separate, heavily changed Data checkout as part of this work.

## Requested API capabilities

These requests are for future server/data improvements, not blockers to the Equipment Phase 1 release.

1. **Recent teammate history:** add an ordered, batched and bounded resolver for several character IDs, with strict `before` semantics, a hard result cap (previously proposed: 30 per character), de-duplication, newest-first ordering, verified participant/team/realm fields, and per-character coverage. Any streak calculation must state its exact event rules. Repeated co-appearance must not be called a premade.
2. **Campaign history and outcomes:** expose authoritative zone-lock, keep/fortress, city and campaign/pairing events with IDs, UTC timestamps, corrections and retained-coverage details. Do not infer campaign winners from kill totals or feed paths.
3. **RvR pairing:** expose canonical zone-to-pairing membership and authoritative campaign status/outcomes. Selected-zone kill comparisons remain available, but cannot stand in for pairing results.
4. **Item availability, eligibility and acquisition:** provide current availability and race-aware eligibility, plus source filters applied before pagination and total counts. Existing item restrictions and source relationships are recorded data; they do not establish present availability or exhaustive acquisition sources.
5. **Creature loot:** expose grouped loot with readable conditions, eligibility, and possible-versus-guaranteed semantics.
6. **Historical aggregate statistics:** provide efficient grouped scenario aggregates (map/tier/queue/career/role/guild) with exact denominators and sample counts. Do not derive exhaustive rankings from a browser-fetched first page or sample. Histogram/percentile instance distributions also need efficient server aggregates.
7. **Data freshness:** expose authoritative ingestion/update timestamps and coverage for feeds and long-range aggregates. A median, average, or latest event time is not a freshness guarantee.
8. **Population and retention:** provide trustworthy live roster/presence or historical login/session data with explicit coverage and retention. `activeCharactersSeries` counts characters appearing in recorded kills; it is not an online population, hours-played, or retention measure.
9. **Open-world-only kills:** a bounded `instanceId eq null` query previously timed out. Do not use that filter in product code absent new evidence or a server-approved bounded test.

## Provenance

- Current production vs generated schema comparison and named upstream change review: `CONTINUOUS_IMPROVEMENT.md`, 2026-11-28.
- Item detail set membership/bonus query: `src/pages/Item.tsx`.
- Existing item comparison: `src/pages/ItemCompare.tsx`.
- Character stat aggregation and active set bonuses: `src/components/character/CharacterArmory.tsx`.
- Equipped set threshold/conditional display: `src/components/character/CharacterItemPopup.tsx`.
- Game-native bounded set catalogue: the three MYP CSV paths described above; inspected from the separate Data checkout read-only.
