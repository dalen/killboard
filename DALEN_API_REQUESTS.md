# Killboard API requests and data limits

Updated: 2026-11-30

## Shared GitHub API request tracking — reconciliation 2026-11-30

The `dalen/killboard` GitHub issue tracker is the shared source of truth for API requests, server dependencies, bugs and feature requests. This file remains the internal technical specification/history; published issue links below are the shared status references. DEV-02 requirement completion remains in `KILLBOARD_CORE_MASTER_WORKLOAD.json`, and work assignment/coordination remains in the Command Center. Do not use one record in place of another.

Before publishing, reconciliation found four closed issues and no open requests. Contributor PR [#1100 — Search every kind of content, not only characters](https://github.com/dalen/killboard/pull/1100) has since merged into main at `2c75a69`. Its unified search is global and does not provide zone-filtered Game Object discovery. The PR notes that Zone/GameObject search types depend on WarEmu MR !635; this Killboard merge does not verify that server change in production. Existing labels included `enhancement`, `bug` and `dependencies` (`dependencies` is used for dependency-update work). The API labels below were created; no existing issue was modified or closed.

| Existing issue | State and relevance |
| --- | --- |
| [#547 — Filter by bracket when viewing completed scenarios](https://github.com/dalen/killboard/issues/547) | Closed; Dalen replied “this is added now.” It is a completed UI bracket filter, not the outstanding complete server-wide ranking/aggregate contract (KC-033/KC-063). Do not reopen or duplicate. |
| [#611 — Stats are wrong if doing RvR & SC](https://github.com/dalen/killboard/issues/611) | Closed; Dalen said it should be fixed. It is a general stats defect report, not a defined historical aggregate API contract. Do not reopen or treat it as satisfying one. |
| [#546 — Items search tooltip stuck at the top](https://github.com/dalen/killboard/issues/546) | Closed UI defect; unrelated to remaining API requests. |
| [#230 — Pickup/duo scenario map results](https://github.com/dalen/killboard/issues/230) | Closed historical queue/map issue; unrelated to remaining API requests. |
| [#1100 — Search every kind of content, not only characters](https://github.com/dalen/killboard/pull/1100) | Merged into main at `2c75a69`. Unified search is global, not zone-filtered discovery; its Zone/GameObject support depends on WarEmu MR !635. It does not duplicate [#1111](https://github.com/dalen/killboard/issues/1111). No production API deployment was verified by this application merge. |

### Upstream API field migration — [PR #1118](https://github.com/dalen/killboard/pull/1118)

PR #1118 merged on 2026-11-30 and updates Killboard operations away from deprecated production-schema fields. Dalen's PR reports validating every generated operation with `NoDeprecatedCustomRule`, sampling 2,000 guilds for heraldry equivalence, and comparing damage on 45 attackers across three recent kills. It replaces `GuildHeraldry.emblem`, `pattern`, `color1`, and `color2` with `emblemDetails.id`, `patternDetails.id`, `primaryColor`, and `secondaryColor`; it replaces `Kill.damage` with `damageSources` and separates fall damage from player attacks. These are compatibility replacements for existing client behavior, not new API requests or completion of any outstanding workload requirement. DEV-02 has not repeated the production endpoint checks; the reported field behavior is attributed to Dalen's PR verification.

### Deployed upstream capability — Guild Register ordering — [PR #1117](https://github.com/dalen/killboard/pull/1117)

PR #1117 merged at `7424137d220581ee4cb993e1101b4e4f67ea9864` after WarEmu [MR !636](https://gitlab.waremu.com/ReturnOfReckoning/Server/WarEmu/-/merge_requests/636), which adds `GuildInfoSortInput.memberCount` and makes `order` apply across the full guild result set. The generated production types in #1117 show `memberCount?: InputMaybe<SortEnumType>`. Dalen's PR states that !636 was deployed before merge. DEV-02 confirmed the integrated production behavior on `/guild-register`: members-most-first and members-fewest-first return correctly ordered populated results; URL values are `sort=members-desc` and `sort=members-asc`. The check rendered at 1440×960, 768×1024 and 390×844, with no document-width overflow and phone table scrolling confined to its results container. This functionality is available in production and already integrated by Dalen; it is not a request in the outstanding API inventory and does not change workload counts. See `RELEASE_SUMMARY.md` for production deployment and screenshot provenance. No broad schema re-audit was performed.

**Labels now in use:** new `api-request`, `server-dependency`, `awaiting-deployment`, `gear-preview` and `campaign`; existing `enhancement` is applied where useful. Retain `bug` for defects and do not repurpose `dependencies`. `awaiting-deployment` applies only after a related server change merges and before production verification. KC-051 remains held for public queue-data discussion. KC-048's exact scoreboard-entry filter list and KC-060's guild-summary metric still lack a concrete existing/planned UI use and have not been requested.

### Capability state against the DEV-02 request set

| Classification | Evidence-backed state |
| --- | --- |
| Deployed and verified | `activeCharactersSeries(from,to,career,realm)` provides hourly unique participants for the current chart; Scenario DateTime filters (`startTime`/`endTime`) work; quest reward items, choice lists/count and career/race restrictions are queryable; item character usability and filter; alternate appearance/dyes fields, character appearance/gender, heraldry details, keep/objective relations and keep realm/current realm are in the production schema. See the 2026-11-30 check below for populated-data limits. |
| Partially available; broader contract remains outstanding | Item usability by character is deployed, but unknown eligibility is not distinguished from unrestricted (KC-037, [#1115](https://github.com/dalen/killboard/issues/1115)). Chapter rewards accept a career argument but expose no choice field. Alternate appearance/dyes and keep-objective fields returned null on the sampled records; schema presence does not establish data coverage. Item source filters, live availability, Creature/Game Object loot semantics and quantities, Zone-to-GameObject discovery, historical aggregates, campaign history, feed freshness, queue exposure and encounter distributions remain outstanding (see linked issues). |
| Merged upstream but awaiting verified deployment | `!627` is only partially available in production: the Chapter career argument is deployed, but its reported reward-choice addition is still absent from the production schema. No authorized development GraphQL endpoint exists to classify this missing field as development-only. |

Use `## Requested API capabilities` below as the canonical requirement inventory. Published GitHub issues below are the shared request tracker. Do not create a duplicate ticket for already deployed behavior or treat API schema verification alone as completion of a product requirement.

## Shared GitHub issues — published API requests

The approved requests below have been checked against production GraphQL and published as separate issues in `dalen/killboard`. Issue links are the shared status record; this document retains technical context. Labels used: `api-request`, `server-dependency`, existing `enhancement`, and `campaign` only for campaign-related requests. No issue asks for unbounded client downloads or unnecessary filter combinations. KC-051 remains held for discussion about safe public queue data and is not published.

### KC-043 event-count series — [#1099 Add hourly total kill-event counts](https://github.com/dalen/killboard/issues/1099)

**Use case:** The existing `activeCharactersSeries` chart is for unique kill participants, not raw kill events. This is a separate metric and must not change or be described as the participant chart.

**Required data and filters:** Hourly kill-event counts for bounded UTC `from`/`to` ranges matching the current Kills Activity UI (up to 30 days selectable; resolver supports 31 days), with optional `realm`, `career`, and `soloOnly` filters. No zone, Scenario, open-world, or timezone filters are required.

**Acceptance:** Count recorded events, not distinct participating characters; use UTC hourly buckets and make incomplete coverage distinguishable from a zero-count hour.

### KC-033 — [#1101 Add bounded Scenario summary aggregates](https://github.com/dalen/killboard/issues/1101)

**Title:** `[API] Add bounded Scenario summary aggregates`

**Use case:** Show accurate server-wide Scenario summary trends without treating the currently loaded page as the complete population.

**Required data and filters:** For a bounded `from`/`to` window, return exact completed-match counts and denominators for one requested grouping dimension at a time: map, tier, queue, career, role or guild. Preserve unknown/missing values and known-outcome coverage. Accept only filters already used by the Scenario views (date window, map/tier/queue, and selected career/role/guild where that view exposes them); do not compute every dimension combination at once.

**Acceptance:** Results cover all matching retained records, report sample/coverage and time bounds, have deterministic ordering, and distinguish unknown outcomes from losses. Bounded queries do not require fetching individual scoreboards in the browser.

### KC-063 — [#1102 Add bounded character Scenario rankings](https://github.com/dalen/killboard/issues/1102)

**Title:** `[API] Add bounded character Scenario rankings`

**Use case:** Rank all eligible characters for the selected period and Scenario filters; the browser must not rank only the currently fetched Scenario page.

**Required data and filters:** Weekly or monthly period; tier; queue; realm; career; and recorded scoreboard group-size/group membership filters. Return character ID/name, played, wins, losses, known-outcome count/coverage, recorded quitter count, solo/group counts and rank metric. Provide bounded pagination and deterministic tie-breaking. A missing historical group/outcome value remains unknown.

**Acceptance:** Filtering and ranking occur over the complete matching server population, with explicit population/coverage, stable ordering and bounded page size. Keep current `scoreboardEntries.some` filtering available; do not reconstruct an exhaustive leaderboard client-side.

### KC-034 — [#1103 Add bounded batched Scenario teammate history](https://github.com/dalen/killboard/issues/1103)

**Title:** `[API] Add bounded batched Scenario teammate history`

**Use case:** Show recent recorded teammates for selected characters without downloading each character's full Scenario history.

**Required data and filters:** Accept several character IDs in one request, an optional strict `before` timestamp, and a server-enforced per-character result limit (maximum 30 appearances). Return newest-first deduplicated appearances with Scenario ID, UTC time, requested participant IDs, team/realm and per-character completeness/coverage.

**Acceptance:** The resolver applies the bound before returning data, handles multiple IDs in one call, uses strict-before cursor semantics, and reports when the requested history is incomplete. Co-appearance is reported as recorded co-appearance; it does not assert the players queued as a premade.

### KC-035 — [#1104 Expose authoritative RvR campaign events](https://github.com/dalen/killboard/issues/1104)

**Title:** `[API] Expose authoritative RvR campaign events`

**Use case:** Show campaign progress/outcomes from recorded server events instead of inferring them from kill activity or feed order.

**Required data and filters:** Bounded UTC time range and relevant zone/campaign IDs. Return canonical event ID/type, affected objective/keep/fortress/city/zone, event time, outcome/state transition, correction or supersession reference where records can be revised, and retained-data coverage.

**Acceptance:** Consumers can distinguish objective/keep/zone transitions from kill events, identify corrected records, and see the queried time/coverage. Existing Killboard feed event timestamps alone are not treated as a complete campaign history.

### KC-036 — [#1105 Expose historical RvR zone pairings](https://github.com/dalen/killboard/issues/1105)

**Title:** `[API] Expose historical RvR zone pairings`

**Use case:** Resolve which campaign pairing a zone belonged to at the time selected for a historical view.

**Required data and filters:** Lookup by zone ID and effective UTC time or bounded date range; return canonical pairing ID, member zone IDs and effective start/end timestamps, with current status only when the server has an authoritative value.

**Acceptance:** Historical zone membership is time-correct, stable and explicit when unavailable. Pairings are not inferred from player kills or current map lists. This is distinct from campaign outcome events; reported Server MR [!630](https://gitlab.waremu.com/ReturnOfReckoning/Server/-/merge_requests/630) only adds a keep/objective relation and does not by itself satisfy this contract.

### KC-039/KC-074 — [#1106 Filter item search by recorded acquisition source](https://github.com/dalen/killboard/issues/1106)

**Title:** `[API] Filter item search by recorded acquisition source`

**Use case:** Let Item search find equipment through its recorded acquisition category without filtering only the current page or implying that a recorded source is currently available.

**Required data and filters:** A bounded Item query accepts one or more supported recorded source categories (vendor, quest, chapter, creature or Game Object only where a relationship is actually stored). Apply the source filter before `totalCount` and pagination. Return the matching source category and linked record IDs/names where present; vendor currency/price and vendor-spawn details are returned only when explicitly recorded. Preserve unknown source data separately from a known empty source set.

**Acceptance:** Counts and pages reflect the same server-side source filter; results do not infer current availability, drop chance, exhaustive sources, or zero price from missing relations. Unknown and confirmed-empty source states remain distinguishable.

### KC-040 — [#1107 Expose current Item availability with freshness](https://github.com/dalen/killboard/issues/1107)

**Title:** `[API] Expose current Item availability with freshness`

**Use case:** Allow players to filter for items that can currently be obtained instead of treating a historical catalogue/source relation as proof of availability.

**Required data and filters:** For Item records, return an explicit current availability state (obtainable, unavailable, or unknown), an `asOf`/last-verified timestamp, scope and source coverage. Item searches may filter by the state before count and pagination.

**Acceptance:** Availability has a documented update/freshness contract; missing or stale evidence maps to unknown, not unavailable or available. The existing Item source relations remain historical provenance and are not silently promoted to current status.

### KC-041 — [#1108 Expose Creature death-loot groups and drops](https://github.com/dalen/killboard/issues/1108)

**Title:** `[API] Expose Creature death-loot groups and drops`

**Use case:** Show players which items may come from a Creature's recorded death loot and the conditions that affect those drops.

**Required data and filters:** Bounded Creature lookup by ID; return recorded loot-group and candidate-item IDs, event/source kind, eligibility/conditions, and chance or possible/guaranteed semantics only where recorded. Include recorded quantity or quantity range where available. Keep configured possible-loot-table entries separate from actual observed drops and include sample/count and coverage only for recorded observations. The existing Item-to-Creature relation is not a Creature loot-group contract.

**Acceptance:** Do not infer observed drops from a possible loot table or fabricate missing quantities. Preserve unknown chance/conditions and distinguish missing data from a known empty table. Keep quest rewards, gathering and other conditional sources separate; reuse Item records.

### KC-042 — [#1109 Expose Game Object loot relations](https://github.com/dalen/killboard/issues/1109)

**Title:** `[API] Expose Game Object loot relations`

**Use case:** Show recorded loot contents for a selected Game Object without assuming that every object has a confirmed loot table.

**Required data and filters:** Bounded lookup by Game Object ID; return linked loot group/item IDs and available source/event semantics, eligibility and conditions. Reuse existing Item records and return only stored relations.

**Acceptance:** Distinguish a known empty table from absent/uncollected loot data; preserve unknown conditions/eligibility; do not label a relation as a guaranteed drop without server evidence. Keep results bounded.

### KC-044 — [#1110 Report feed and aggregate freshness](https://github.com/dalen/killboard/issues/1110)

**Title:** `[API] Report feed and aggregate freshness`

**Use case:** Tell users how current a feed or long-range aggregate is without treating the latest event timestamp or an average as a data-ingestion guarantee.

**Required data and filters:** For each relevant feed/aggregate result, return authoritative last-ingested/updated UTC time, affected data scope and retained/processed-through coverage. Do not add unrelated per-record timestamps.

**Acceptance:** Metadata identifies the exact feed/aggregate and coverage window; event time remains separate from ingestion time. Consumers can distinguish delayed data from an empty result.

### KC-049 — [#1111 Add bounded Zone-to-GameObject discovery](https://github.com/dalen/killboard/issues/1111)

**Title:** `[API] Add bounded Zone-to-GameObject discovery`

**Use case:** Let players discover Game Objects located in a selected zone without requiring an object name or loading the entire object catalogue.

**Required data and filters:** Zone ID, bounded cursor pagination, optional name search and a stable object type/category filter if the server stores one. Return Game Object ID/name and recorded spawn positions/map references where present.

**Acceptance:** Results are server-filtered by zone before pagination, use stable IDs and documented ordering, and preserve missing spawn data instead of manufacturing coordinates. Existing `GameObject.spawns` remains usable when an object is already known.

### KC-050 — [#1112 Classify live-event types authoritatively](https://github.com/dalen/killboard/issues/1112)

**Title:** `[API] Classify live-event types authoritatively`

**Use case:** Distinguish weekend warfronts from other live events using server classifications rather than event names or calendar guesses.

**Required data and filters:** For each event, canonical ID, stable event-kind/classifier, start/end UTC time and correction/identity information where applicable. Query by event ID or bounded event window.

**Acceptance:** The weekend-warfront distinction is an authoritative typed value, unknown kinds remain unknown, and corrected IDs can be reconciled. Event names alone never determine the classification.

### Held KC-051 — Live Scenario queue information

**Title:** `[API] Expose bounded live Scenario queue membership and wait data`

**Status:** Do not publish until Dalen, Max and Trevor agree on safe public exposure. Aggregate queue counts and wait-time summaries may be preferable to returning individual queued characters.

**Use case (not yet approved for public request):** Help players understand live Scenario queue activity without exposing individual players unnecessarily.

**Required data and filters:** To be defined after the public-exposure discussion. Do not assume character IDs, groups or membership should be public. If approved, use bounded aggregate counts and wait-time summaries by the minimum useful queue/realm dimensions, with snapshot freshness.

**Acceptance:** No issue is published until privacy/exposure and the minimum useful aggregate contract are agreed.

### KC-054 — [#1113 Add bounded Instance encounter summaries](https://github.com/dalen/killboard/issues/1113)

**Title:** `[API] Add bounded Instance encounter summaries`

**Use case:** Compare encounter difficulty and completion time using complete distributions rather than histograms reconstructed from paginated run rows.

**Required data and filters:** Bounded time range and selected encounter/instance IDs; return duration and player-death distribution bins or specifically requested percentiles, plus the sample count and coverage for each result. Preserve unknown durations/deaths.

**Acceptance:** Aggregates cover all matching retained runs, document exclusions and coverage, and return bounded output. A percentile is accompanied by its sample count; no client-side page sample is presented as a complete distribution.

### KC-082 — [#1114 Add time-bounded top Guild Feud opponents](https://github.com/dalen/killboard/issues/1114)

**Title:** `[API] Add time-bounded top Guild Feud opponents`

**Labels:** `api-request`, `server-dependency`, existing `enhancement`. Do not apply `campaign`; Guild Feud is distinct from the RvR campaign feature.

**Use case:** In Guild Feud, show for each selected guild its three guilds with the most recorded kills by it and the three guilds responsible for the most recorded kills against it during the selected period.

**Required data and filters:** Source guild ID and the exact inclusive-start/exclusive-end UTC bounds already used by the page. Compute the complete matching event population server-side, group by opposing guild and direction, then return the top three per direction with opponent guild ID/name/realm, exact event count, documented historical guild attribution and coverage. Use a stable tie-break.

**Acceptance:** Ranking is based on all matching retained events, not loaded kill rows or a sample. Both directions use identical period bounds; empty/incomplete coverage is explicit. The current head-to-head totals and row list remain unchanged. The already deployed `kills(guildFeudFilter:)` pair filter does not provide this grouped ranking.

### KC-037 — [#1115 Distinguish unknown item eligibility from unrestricted](https://github.com/dalen/killboard/issues/1115)

**Status:** Partially implemented and now available for character-specific filtering via `Query.items(usableByCharacter:)` and `Item.usableBy(characterId:)` (Server MR [!628](https://gitlab.waremu.com/ReturnOfReckoning/Server/-/merge_requests/628)). The production sample returned `usable: true` and `reasons: []`; this does not prove that missing restriction data can be distinguished from known unrestricted data.

**Remaining data contract:** Preserve the existing usability and career/race fields. Add only the smallest explicit completeness state needed to distinguish a known unrestricted item from missing/incomplete eligibility data. Do not duplicate the deployed character filter or usability resolver.

### Requests deliberately held from issue drafting

- **KC-037 item eligibility:** character-specific filtering/usability is deployed and linked in [#1115](https://github.com/dalen/killboard/issues/1115); only the unknown-versus-unrestricted completeness distinction remains.
- **KC-043 current Kill Activity chart:** the deployed chart remains an hourly unique-participant series. Separate hourly event counts are requested in [#1099](https://github.com/dalen/killboard/issues/1099), with only the date bounds, realm, career and solo filters needed for the agreed chart. No unrelated dimensions are requested.
- **KC-061 comparisons:** the recorded wish for same-range career/realm/zone/scenario slices does not identify the page, metric (participant count versus kill-event count), or visible controls. Specify those first; no additional chart filter combinations are requested here.
- **KC-045 population/retention:** the requirement permits either live presence or historical login/session data. Select the player question and measure before asking for one or both server contracts.
- **KC-048 scoreboard filters:** the workload does not identify the exact scoreboard-row filters already used/planned by the client. Define that filter list before asking Dalen to add a resolver.
- **KC-060 guild activity summary:** no specific guild-page metric is defined. KC-082 is the concrete top-three opponent request; do not bundle speculative broad guild analytics into it.

## Dalen WebAPI additions — production verification (2026-11-30)

Checked at approximately 17:27 UTC against the configured public endpoint `https://production-api.waremu.com/graphql` using fresh schema introspection and bounded read-only queries. The configured `mcp__waremu_devapi` exposes the WarEmu world-database REST API, not a development GraphQL schema; no authorized development GraphQL endpoint was available. Development-only status therefore cannot be determined. The latest Killboard main PR #1094 regenerated checked-in GraphQL types that include the deployed map and WebAPI fields; PR #1098 adds map tooltip/zoom behavior and does not change the server contract. Production schema presence does not establish populated data for every record.

| Server MR | Exact production contract and sample | Classification |
| --- | --- | --- |
| [!626 Alternate appearance of equipped items](https://gitlab.waremu.com/ReturnOfReckoning/Server/-/merge_requests/626) | `CharacterItem.alternateAppearance: Item`, `primaryDye: Dye`, `secondaryDye: Dye` are nullable. The sampled character's five equipped records returned null for these three values. | Available in production; fields verified, sample values absent. |
| [!627 Chapter reward choices and career filter](https://gitlab.waremu.com/ReturnOfReckoning/Server/-/merge_requests/627) | `Chapter.rewards(career: Career): [ChapterInfluenceReward!]!` is available. Reward fields are non-null `tier: UnsignedByte`, `realm: Realm`, `item: Item`, and `count: UnsignedShort`; there is no choice field on `ChapterInfluenceReward`. | Partially available in production: career argument present; reward-choice addition remains merged upstream but awaits verified deployment. |
| [!628 Character item eligibility](https://gitlab.waremu.com/ReturnOfReckoning/Server/-/merge_requests/628) | Optional `Query.items(usableByCharacter: ID)` and `Item.usableBy(characterId: ID!): ItemUsability` are available. Querying for character 2491392 returned Item 4 `Spooky Concotion`; `usableBy` returned `usable: true`, `reasons: []`. | Available in production; the unknown-versus-unrestricted completeness state is not exposed, tracked separately by KC-037 / [#1115](https://github.com/dalen/killboard/issues/1115). |
| [!629 Character appearance and detailed heraldry](https://gitlab.waremu.com/ReturnOfReckoning/Server/-/merge_requests/629) | `Character.appearanceTraits: [Int!]!`, `showHelm/showCloak/showCloakHeraldry: Boolean!`; nullable `GuildHeraldry.emblemDetails: HeraldryEmblem`, `patternDetails: HeraldryPattern`, `primaryColor/secondaryColor: HeraldryColor`. Character Pyo (2491392) returned traits `[7,3,2,3,2,0,0,0]` and all visibility flags `true`. Guild XV (4357) returned populated heraldry details and colors. | Available in production; representative values populated. |
| [!630 Keep-pin objective relation](https://gitlab.waremu.com/ReturnOfReckoning/Server/-/merge_requests/630) | `KeepMapPoint.keep: Keep` and `objective: Objective` are nullable. The Zone 1 sample returned keep links but null objectives for sampled keep pins. | Available in production; relation field verified, sample objective data absent. |
| [!631 Character gender](https://gitlab.waremu.com/ReturnOfReckoning/Server/-/merge_requests/631) | `Character.gender: Gender!`; Pyo (2491392) returned `MALE`. | Available in production; representative value populated. |
| [!633 Keep realm and holder](https://gitlab.waremu.com/ReturnOfReckoning/Server/-/merge_requests/633) | `Keep.realm: Realm!` and `currentRealm: Realm!`; Fangbreaka Swamp returned `DESTRUCTION` and `ORDER`, respectively. | Available in production; representative values populated and distinct. |

Six additions are schema-available in production; !627 is partly deployed, with the missing choice field still classified as merged upstream and awaiting verified deployment. No dependent workload requirement is marked complete by this API verification alone. DEV-03 received the appearance-related field and sample limitations; DEV-01 received the full schema summary.

## November 30 WebAPI search additions — production verified

Checked once against `https://production-api.waremu.com/graphql` on 2026-11-30. Production evidence, rather than reported merge or pipeline state, establishes availability. The configured Waremu Development REST API does not expose a development GraphQL schema; development-only status remains unknown.

| Upstream change | Production classification and evidence | Workload impact |
| --- | --- | --- |
| `98d6d6cf` — Zones, Game Objects, Keeps, Battlefield Objectives and Public Quests in global search | Available. `Query.search(query: String!, first: Int, after: String, last: Int, before: String): SearchConnection` returns these concrete `SearchContent` types. Zone and GameObject results are populated in production; map-related entity types are also present in the schema. | Does not provide the bounded Zone-to-GameObject discovery query in KC-049; no API requirement is completed. |
| `4a19a53d` — `webapi-search-types` | Available in production. `SearchContent` includes the new searchable types below and the existing Character, Guild, Item, Quest and Creature types. | Enables use of the existing global-search page; does not replace existing entity detail or catalog routes. |
| `05bf4ec9`, `eacc2f1a`, `0bd8edec`, `be11aa52`, `df847f65` — expanded search and release changes | Reported upstream implementation/release commits. The production schema and live search results below independently verify deployed capability; no availability is inferred from commit state alone. | No additional workload requirement is satisfied. |
| [WarEmu MR !637](https://gitlab.waremu.com/ReturnOfReckoning/Server/WarEmu/-/merge_requests/637) — landmarks, war camps, instances, War Journal and live events | Partly usable in production: SearchContent includes `LandmarkMapPoint`, `WarcampMapPoint`, `Instance`, `WarJournalEntry`, `WarJournalStoryline` and `LiveEvent`. Representative results include `Instance#60 Gunbad`, `LandmarkMapPoint#51 Mount Gunbad`, `WarcampMapPoint#149 Mudja's Warcamp`, `WarJournalEntry#1 Mount Gunbad` and `WarJournalStoryline#2 Chaos Storyline`. | The search page can use existing `/instance/:id`, `/storylines/:id`, `/storylines/:storylineId/:id` and containing `/zone/:id` routes. Live events link to `/events`; no new detail route is introduced. |
| `33c8fe9b` — LiveEvent ID on map pins | Schema field `LiveEvent.id: ID!` is present, and map-pin `liveEvent` relationships expose event name and dates. Selecting `liveEvent { id }` from a map point returns production error HC0053: the resolver cannot cast its LiveEvent parent to `ISearchContent`. The same error occurs when global search selects a common `id` for a `LiveEvent` result. | API defect tracked in [dalen/killboard#1126](https://github.com/dalen/killboard/issues/1126). Search must omit the broken ID selection for LiveEvent while retaining its result name and calendar link. |
| `117a4818` — exclude invalid live-event map pins | Not independently verified. Praag returned 44 map points and three map points with a populated `Night of Murder` relation, but this does not establish which invalid pins should be absent. | Preserve current map behavior until valid-vs-invalid filtering can be established from a reliable production contract/sample. |
| [WarEmu MR !636](https://gitlab.waremu.com/ReturnOfReckoning/Server/WarEmu/-/merge_requests/636) — guild member relationships and member-count sorting | Available and verified earlier: Guild Register most-first/fewest-first production sorting passed after Killboard PR #1117. | Preserve existing functionality; do not duplicate the member list or sorting. |

### Verified search examples and frontend scope

The live `SearchConnection` returned `Zone#105 Praag`; `Instance#60 Gunbad`; `LandmarkMapPoint#51 Mount Gunbad`; `WarcampMapPoint#149 Mudja's Warcamp`; `WarJournalEntry#1 Mount Gunbad`; `WarJournalStoryline#2 Chaos Storyline`; and `LiveEvent` named `Night of Murder`. `LiveEvent.id` was omitted in the successful example because the field currently errors as described above. A Praag map query returned 44 points, including three landmarks linked to the `Night of Murder` event; event name and date fields resolved.

The existing unified search from [PR #1100](https://github.com/dalen/killboard/pull/1100) provides the shared search route. Dalen's merged [PR #1125](https://github.com/dalen/killboard/pull/1125) now also supplies the new entity routes, location/storyline context and translated type labels for Instances, Landmarks, War Camps, War Journal entries/storylines and Live Events. DEV-02 adds only the missing entity icons and the query compatibility correction for the production `LiveEvent.id` resolver defect. LiveEvent results use Dalen's existing event-calendar route; map points use their existing containing-zone page. No entity pages or duplicate search routing are added.

The client query fetches IDs only for linkable concrete types. It does not request `LiveEvent.id`, which allows a `Night of Murder` search result to render without the API resolver error while retaining its name, category, icon and `/events` link. The production-only data finding does not complete KC-049 or any other API-dependent requirement; the workload count remains unchanged.

## Production overlap checks (2026-11-30)

- **Scenario DateTime filtering:** resolved and runtime verified. `ScenarioRecordFilterInput.startTime` and `endTime` use `DateTimeOperationFilterInput` with `eq`, `gt`, `gte`, `lt`, `lte` and related operators. A `startTime.gte` query for `2026-11-01T00:00:00Z` returned Scenario `bcf55e6a-3d2b-4a01-a88c-5717b4fdfaba` (`2026-11-30T17:16:00.577002Z` to `17:22:11.889191Z`). Do not request another Scenario date filter.
- **Quest rewards versus Chapter rewards:** Quest reward items and choice data are available separately. `Quest.rewardsChoice` and `rewardsGiven` are non-null lists of `QuestReward`; each has non-null `count: UnsignedShort` and `item: Item`; `choiceCount: UnsignedByte` is present. Quest career/race restrictions are available as non-null lists; the sample Quest returned choice count 1 and multiple choice items. `QuestFilterInput.realm` is a quest-giver NPC realm filter (Order/Destruction/Neutral), not a `Quest.realmRestriction` output. Chapter rewards separately expose the career argument and realm/item/count per reward, but no choice field. No issue was opened to duplicate existing Quest reward or choice functionality.

## Current workload dependency map for Dalen (2026-11-30)

This is a status mapping to the existing documented requests, not a new schema audit. Production limitations below remain based on the dated evidence in this file; recheck only when deployed-schema or API-release evidence changes. Reconciled against the canonical workload on 2026-11-30: all 22 API / External Dependency requirements map to these server capabilities; the documented production features below satisfy only their stated partial uses, not the missing acceptance contracts.

| Workload IDs | Dalen capability requested | Current product boundary |
| --- | --- | --- |
| KC-033, KC-063 | Complete bounded Scenario ranking aggregates with defined population, tie-breaking, filters and coverage. | Do not derive server-wide rankings from paginated rows or samples. |
| KC-034 | Bounded, ordered, batched recent teammate history with scenario, time, team and completeness metadata. | Do not fetch full history client-side. |
| KC-035, KC-036 | Canonical campaign/zone-pairing history and outcomes with effective timestamps. | Kill activity is not a campaign outcome or pairing record. |
| KC-037 | Stable, queryable item career and race eligibility with unknown distinct from unrestricted. | Character-specific filter and `usableBy` are deployed; unknown versus unrestricted is not represented explicitly and remains tracked by [#1115](https://github.com/dalen/killboard/issues/1115). |
| KC-039, KC-074 | Acquisition-source filters applied before item counts and pagination. | Preserve source category and missing-data states; no page-local filtering presented as complete. |
| KC-040 | Current item availability state with a defined freshness contract. | Historical catalogue presence does not prove current obtainability. |
| KC-041 | Bounded Creature loot groups, candidate items, event kind, chance and conditions. | Keep death loot distinct from quest, gathering and conditional sources. |
| KC-042 | Game Object loot relations with source semantics and eligibility. | A missing relation is not an empty, confirmed loot table. |
| KC-043, KC-060, KC-061 | Efficient complete historical aggregates over bounded dates and supported dimensions, with sample/time coverage. | Existing Active Characters remains hourly unique participants; separate hourly raw event counts are requested in [#1099](https://github.com/dalen/killboard/issues/1099). Broader Scenario/guild aggregates remain separate requests; never sum paginated pages as complete totals. |
| KC-044 | Authoritative feed and aggregate ingestion/update timestamps with scope. | Event timestamps do not establish data freshness. |
| KC-045 | Defined live population and historical retention measures with unique-player semantics and coverage. | Recorded kill activity is not online population, playtime or retention. |
| KC-048 | Filterable, paginated Skirmish scoreboard entries. | Skirmish-level filters do not filter entries. |
| KC-049 | Bounded Zone-to-GameObject discovery with stable type/name filters. | Known Game Objects can expose recorded spawn coordinates through their spawn relation, but there is no bounded Zone-to-GameObject discovery connection. |
| KC-050 | Authoritative event-kind/weekend-warfront classification and canonical event identifiers. | Do not infer event types from names or dates. |
| KC-051 | Live queue membership, groups, solo state and wait timestamps. | Historical completed-match premade data is not queue telemetry. |
| KC-054 | Bounded encounter duration/death distributions or percentiles with sample counts. | Do not reconstruct histograms from paginated rows. |

KC-060 and KC-061 are downstream uses of KC-043; KC-074 is downstream of KC-039. They do not add distinct server contracts. KC-072 was removed from the API dependency count because it is an ongoing release acceptance standard: confirm new fields in production before use. Current totals: 22 API / External Dependency, 9 Outstanding items (8 ongoing standards and 1 opportunity-gated feature), 50 Verified and Complete (61.7% of 81 actionable requirements), and 1 Retired.

This file consolidates the API contract and remaining requests. On 2026-11-29, new upstream commit reports prompted a focused live production introspection. The named Server commit source could not be fetched from the configured project access, and no authorized development GraphQL endpoint is configured in the Killboard or Emissary checkouts. Production introspection is current evidence of what is deployed and accessible; it does not prove which commit introduced a field. The baseline checked-in types lacked three newly visible scenario scoreboard fields (`premadeGroup`, `premadeSize`, `premadeWarband`); the generated types and scenario scoreboard integration have since been deployed in `6fac4c1a5458fe9fcd56b0817d6e484b642a0e07`.

## Newly accessible production capabilities (2026-11-29)

| Capability | Production contract observed | Checked-in types | Practical use / limit |
| --- | --- | --- | --- |
| Scenario group membership | `ScenarioScoreboardEntry.premadeGroup: UnsignedByte`, `.premadeSize: UnsignedByte`, `.premadeWarband: UnsignedByte`; API descriptions state group IDs are unique across both teams within one scenario, size counts the group's players recorded in that scenario, size 1 means solo, and null size identifies records from before premade data was collected. | Included in generated types and requested by the deployed scoreboard. `isGuildPremade` remains only a coarse guild signal. | Deployed scoreboard identifies recorded group IDs and participant counts, marks solo players, and labels old records with missing group data. Historical availability is limited to scenarios where fields are populated; this is not live queue telemetry or queue wait-time data. |
| Historical group-size filtering | `ScenarioRecordFilterInput.scoreboardEntries.some.premadeSize` accepts numeric filters. A bounded live query using `gte: 2` returned scenarios with group sizes 5 and 6 alongside solo entries. | Filter field is included in generated types. | Scenario filter UI now has an in-progress `groupSize` control (solo=1, small=2–5, large=6+) with URL persistence and reset. It reports recorded completed-match membership, not live queue state; older records may lack data. |
| Guild head-to-head kills | `kills(guildFeudFilter: { guild1Id, guild2Id })` is present in production. | Present. | Bounded head-to-head kill views can use the server-side pair filter. Preserve date/pagination behavior and validate exact counts before broadening UI. |
| Heatmap filters | `killsHeatmap` accepts zone/time, killer/victim character and guild IDs, `soloOnly`, and instance ID. | Present. | Advanced heatmap filters are supported; do not imply campaign results. |
| Item stat filtering | `items(hasStats: [Stat!])` and the existing item statistic fields are present. | Present. | Stat-presence filters are supported. This does not add vendor/source filtering. |
| Active character series | `activeCharactersSeries(from, to, career, realm, minLevel, maxLevel)` is present in the production schema. | All arguments are schema-visible. | `career` and `realm` work in production. Numeric `minLevel`/`maxLevel` arguments currently fail runtime conversion to nullable `Byte` (confirmed 2026-11-29); keep level filters out of the player UI until the server fixes input conversion. Trends are recorded kill activity, not online population, retention, or hours played. |
| Scenario/skirmish filters | Scenario history has bounded record filters; skirmish filters include time, scenario/zone/area/instance and population/kill counts. | Present. | Existing contracts support further UI filters; not evidence of new queue membership beyond the scoreboard fields above. |

Production `Creature` still has no loot-table relation; `GameObject` has no loot relation; `ItemFilterInput` has no purchase-source/vendor relation filter; `GameObjectProtoFilterInput` only filters by name; and the observed event types expose name/start/end (with `LiveEvent.id`) but do not expose a weekend-warfront classifier. The live `ScenarioScoreboardEntry` does not prove queue-entry time or membership for pre-instrumentation records. No live development GraphQL schema was available for comparison, so these points are production-only findings.

### Reported Server commits: focused production cross-check

The hashes and titles below came from the request. Because the Server source project was inaccessible, this table records only the matching production contract and checked-in-schema result; it does not attribute a production field to a specific commit.

| Commit | Reported change | Production schema/data check | Checked-in baseline / next step |
| --- | --- | --- | --- |
| `587d589a` | Guild versus guild kills | `kills(guildFeudFilter: { guild1Id, guild2Id })` is available. | Already typed and used by Guild Feud. No new UI batch unless a specific metric gap is found. |
| `f5c4a519` | Zone game objects | `Zone` has no `gameObjects` field. `gameObjects` can filter by name; each `GameObject.spawns` exposes zone positions. | Existing type has those relationships; complete per-zone discovery still needs a bounded server-side zone filter/connection. |
| `f76650b5` | Live event ID correction | `LiveEvent.id` is present in the live event type. | Typed in the checked-in baseline. This proves IDs are exposed now, not that a specific event record was corrected by this commit. |
| `4506d9a1` | Creature and game-object loot tables | `Creature` exposes vendor items but no loot-table relation; `GameObject` exposes spawns/quest links but no loot relation. | Not available for loot groups, conditions, or drop semantics. Existing `Item.dropsFromCreatures`/`dropsFromGameObjects` links are item-side relationships, not a loot-table API. |
| `665dc294` | Heatmap kill filtering | `killsHeatmap` supports date bounds, zone, character/guild attacker/victim, instance and solo filters. | Already typed. Existing heatmap uses only a subset; advanced filters are actionable UI work. |
| `a8dc9b6e` | Skirmish scoreboard filtering | `Skirmish.scoreboardEntries` has pagination and ordering, but no `where` argument; no scoreboard-entry filter type is present. The `skirmishes` connection filters skirmish-level fields only. | Not accessible in production; do not assume the commit is deployed. |
| `6ff9cf52` | Item stat filtering | `items(hasStats: [Stat!])` is available. | Already typed and used in Equipment browse. |
| `a079b00c` | Item purchase filtering | `ItemFilterInput` has no vendor/purchase-source filter. Item and vendor relations exist on detail/vendor queries. | No bounded purchase-source filtering before pagination/counts; still requires a server filter. |
| `922fb440` | Active character series filtering | Production schema exposes from/to, career, realm, minLevel and maxLevel. | Bounded time, career and realm work. Production returned `Unable to convert the value of the argument minLevel to System.Nullable<Byte>` for a numeric level value; min/max level filtering is runtime-blocked until corrected upstream. |
| `8e14ee24` | Live event/weekend warfront distinction | Production events include `LiveEvent`, `CitySiegeEvent` and `ZandriExpeditionEvent`; `LiveEvent` has an ID. No weekend-warfront event type or classifier appeared. | Event record IDs/types are available, but weekend-warfront classification remains unconfirmed and must not be inferred from names or schedule.
| Additional schema drift | `QuestFilterInput.realm` is present and describes the realm of NPCs that give a quest (neutral if none or mixed). | Included in the current checked-in generated input types. | Quests has shared controls, Apply and Reset; populated desktop/tablet/phone, pagination and reset verification passed. Live totals were 3,061 Order, 3,053 Destruction and 1,757 Neutral quest records. |

Server commit hashes and titles in the 2026-11-29 request remain user-supplied provenance: the configured Server project/commit URL returned 404/no permission, so source diffs and exact commit-to-schema attribution were not verified. The production schema does prove the group-membership fields are deployed and accessible. The separate Client Data commit `002ca94d95797fb09aa14e59a7a4bb2b4f2e60a0` was previously reviewed and only changed ability exports/text; it does not update equipment/set metadata.

## Equipment discovery and comparison

### Available now

- `items(usableByCareer:)` supports server-filtered career-compatible item browsing. Item records expose career and race restrictions, slot, rarity, rank/renown requirements, stats and `itemSet` membership.
- `ItemSet.items` exposes the set's item records, and `ItemSet.bonuses` exposes piece thresholds with `ItemStat` numerical bonuses and `Ability` effects. Existing Item detail and character Equipment code already use these relations. Character gear aggregation adds equipped-item and talisman stats, counts pieces by set, and applies numerical set bonuses only at reached thresholds; the tooltip shows threshold effects and whether they are active.
- The client game-data export `INTERFACE.MYP/interface/interfacecore/tome/oldworldarmory/armor_set_entries.csv` is a compact set catalogue (205 item-ID entries across 38 set rows) with career-specific item IDs. `armor_set_tier_entries.csv` maps the set IDs to tiers, and `career_column_entries.csv` maps its 24 columns to game career IDs. A bounded check of the export's first set row against production returned 24/24 corresponding career-restricted item records and their per-career `ItemSet` records.

### Equipment implementation decision

Armor-set discovery and comparison are **not currently API-blocked**. Phase 2 can use the small game-native set index to select only the chosen career's item IDs, then request those IDs with bounded `items(where: { id: { in: [...] } }, first: ...)` queries and group the returned records by `itemSet`. On selecting two sets, fetch only those sets' member items and bonus relations, not the entire item collection. Validate that the selected career's item restrictions agree with the catalogue, and show recorded requirements and conditional effects as returned. Keep incomplete sets, missing records and unequal piece counts explicit; do not claim a definitive upgrade when coverage differs.

The source catalogue is dated and may be incomplete or stale. Before shipping Phase 2, compare every selected set's expected IDs with returned records, check slot/requirements/restrictions and bonus thresholds, and provide an explicit missing-data state. The current Item filter has no set or acquisition-source argument. A server-side set/source filter could improve broad filtering, but is not required for a bounded catalogue and two-set comparison. Recorded vendor/quest/chapter/creature/game-object relations can be displayed where present; they do not prove current availability, drop chance, or that an acquisition source is exhaustive.

The Data commit `002ca94d95797fb09aa14e59a7a4bb2b4f2e60a0` changed ability/component exports and English ability text, not item or armor-set data. It does not refresh this catalogue. Do not modify the separate, heavily changed Data checkout as part of this work.

## Newly requested capability — separate from the upstream additions

10. Guild Feud opponent aggregates (KC-082, [#1114](https://github.com/dalen/killboard/issues/1114)): for a selected source guild and bounded time window, return complete grouped kills by opposing guild in both directions (source killed opponent; opponent killed source), with opponent ID/name/realm, exact counts and coverage. Apply the Guild Feud page’s inclusive start/exclusive end semantics. The UI can then show the top three in each direction. Do not rank a paginated or sampled set of kill rows.

11. Hourly raw kill-event counts (KC-043, [#1099](https://github.com/dalen/killboard/issues/1099)): separate from unique participant activity; use the current chart's UTC hourly date range and only optional realm, career and solo filters. Do not add zone, Scenario, open-world or timezone dimensions.
## Kills Activity chart contract — existing feature, not a new requirement

The existing Kills page chart is an hourly unique-participant activity chart, not a raw kill-event count chart. This is a concrete consumer of KC-043, not a new workload requirement. The schema description for activeCharactersSeries says it counts characters participating in one or more kills per hour; its period is expanded to whole hours, max 31 days, and recent hours appear after processing shortly after the hour ends.

| Concern | Required for the current chart |
| --- | --- |
| Time range and retention | Required `from`/`to` DateTime bounds. Rolling choices are last 30 minutes, 1, 2, 4 or 24 hours, and last 7 or 30 days; each starts at current time minus that duration and ends at the current instant. Calendar choices are this week (Monday 00:00 through now), last week (previous Monday 00:00 inclusive to this Monday 00:00 exclusive), this month (browser-local calendar month start through now), and last month (previous browser-local month start inclusive to this month start exclusive). Calendar boundaries are computed in the browser's calendar timezone and serialized as UTC ISO timestamps. “All time” is implemented as the latest 30 days, not full retention. The longest selectable window is 30 days; the resolver supports up to 31 days. Preserve whole-hour bin expansion and report gaps/coverage if retention is incomplete. |
| Aggregation | Hourly buckets keyed by `hour: DateTime` (UTC start of hour). Per bucket: `order: Int`, `destruction: Int`, `total: Int` — each counts unique characters participating in one or more recorded kill events during that hour. A character is counted once per bucket even when present in multiple events. These are participant counts, not kill-event counts. |
| Daily view | For ranges longer than 24h, client groups hourly points into dates using the selected display timezone and plots the hour with the highest total for each date. It is a daily peak-hour participant value, not a daily sum or daily kill count. There is no requirement for a separate daily aggregate; retaining hourly buckets preserves current behavior under both timezones. |
| Realm | Required. Chart sends optional realm: Realm and provides All, Order, Destruction and Neutral selections. The response retains order/destruction/total series. |
| Career | Required. Chart sends optional career: Career and provides All careers plus individual careers. |
| Solo-only | Not a filter on the activity chart. soloOnly belongs to the Kills result-list query only; do not require a solo-filtered activity precompute for the current chart. |
| Participant count versus event count | Keep these distinct: `activeCharactersSeries.total` is the number of unique characters participating in at least one recorded kill during that hourly bucket (with `order` and `destruction` realm counts). It is not the number of kill events, and summing hourly participant counts can count the same character again in another hour. Raw total kill events are a separate `kills.totalCount` result-list metric where enabled; the activity chart does not request or display that event total. |
| Zone, scenario, open world | Not required by the activity chart: its query does not send zoneId, scenarioId or instanceId. The Kills page’s zoneId filter and soloOnly checkbox affect the kill result list, not this chart. Scenario and open-world filters are not exposed here. The separate open-world instanceId=null API request is known to time out; do not infer it as a chart requirement. |
| Timezone | The chart's Altdorf/server versus computer-local preference is display-only and is not sent to GraphQL. It formats UTC hour labels and determines date grouping for daily peaks. Keep buckets in UTC and let the client format/group them. Separately, the current calendar week/month presets calculate their boundary instants in the browser's local calendar before sending UTC ISO timestamps. |
| Other API arguments | activeCharactersSeries schema also has minLevel/maxLevel: Byte, but they are not active chart controls and production runtime conversion has failed; do not include them as supported filters until fixed and explicitly surfaced. |

Current request shape: activeCharactersSeries(from: DateTime!, to: DateTime!, career: Career, realm: Realm) { hour order destruction total }.

This chart does not represent live online population, playtime, or player retention. KC-045 remains a separate request for authoritative presence/session measures with explicit coverage and retention. KC-061’s future same-range career/realm/zone/scenario comparisons and KC-060 guild summaries are broader use cases under KC-043; they do not add zone/scenario/open-world filters to the existing Kills chart.
## Requested API capabilities

These requests are for future server/data improvements, not blockers to the Equipment Phase 1 release.

1. **Recent teammate history:** add an ordered, batched and bounded resolver for several character IDs, with strict `before` semantics, a hard result cap (previously proposed: 30 per character), de-duplication, newest-first ordering, verified participant/team/realm fields, and per-character coverage. Any streak calculation must state its exact event rules. Repeated co-appearance must not be called a premade.
2. **Campaign history and outcomes:** expose authoritative zone-lock, keep/fortress, city and campaign/pairing events with IDs, UTC timestamps, corrections and retained-coverage details. Do not infer campaign winners from kill totals or feed paths.
3. **RvR pairing:** expose canonical zone-to-pairing membership and authoritative campaign status/outcomes. Selected-zone kill comparisons remain available, but cannot stand in for pairing results.
4. **Item availability, eligibility and acquisition:** provide current availability and race-aware eligibility, plus source filters applied before pagination and total counts. Existing item restrictions and source relationships are recorded data; they do not establish present availability or exhaustive acquisition sources.
5. **Creature loot:** expose grouped loot with readable conditions, eligibility, and possible-versus-guaranteed semantics.
6. **Historical aggregate statistics:** provide efficient grouped scenario aggregates (map/tier/queue/career/role/guild) with exact denominators and sample counts. For Scenario Leaderboards, add a bounded, paginated character-ranking resolver supporting weekly/monthly periods, tier, queue, realm, career and recorded group filters; return played, wins, losses, known-outcome coverage, recorded quitter counts, solo/group counts and missing-history coverage. Do not derive exhaustive rankings from a browser-fetched first page or sample. The current `ScenarioRecordFilterInput` supports exact per-character counts through `scoreboardEntries.some` but has no quitter predicate or grouped character ranking. Histogram/percentile instance distributions also need efficient server aggregates.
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
