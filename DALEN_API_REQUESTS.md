# Killboard API requests and data limits

Updated: 2026-11-30

## Shared GitHub API request tracking — reconciliation 2026-11-30

The `dalen/killboard` GitHub issue tracker is the shared source of truth for API requests, server dependencies, bugs and feature requests. This file remains the internal technical specification/history; link each published request here. DEV-02 requirement completion remains in `KILLBOARD_CORE_MASTER_WORKLOAD.json`, and work assignment/coordination remains in the Command Center. Do not use one record in place of another.

Repository reconciliation found four issues and no open issues. All four are closed and currently unlabeled; repository labels include `enhancement`, `bug` and `dependencies` (the latter is used for dependency-update work). No existing issue duplicates an outstanding DEV-02 API request:

| Existing issue | State and relevance |
| --- | --- |
| [#547 — Filter by bracket when viewing completed scenarios](https://github.com/dalen/killboard/issues/547) | Closed; Dalen replied “this is added now.” It is a completed UI bracket filter, not the outstanding complete server-wide ranking/aggregate contract (KC-033/KC-063). Do not reopen or duplicate. |
| [#611 — Stats are wrong if doing RvR & SC](https://github.com/dalen/killboard/issues/611) | Closed; Dalen said it should be fixed. It is a general stats defect report, not a defined historical aggregate API contract. Do not reopen or treat it as satisfying one. |
| [#546 — Items search tooltip stuck at the top](https://github.com/dalen/killboard/issues/546) | Closed UI defect; unrelated to remaining API requests. |
| [#230 — Pickup/duo scenario map results](https://github.com/dalen/killboard/issues/230) | Closed historical queue/map issue; unrelated to remaining API requests. |

**Label proposal (not yet created):** apply existing `enhancement` where useful; create `api-request` for API contract requests and `server-dependency` while upstream work is outstanding; replace the latter with `awaiting-deployment` after a relevant server change is merged and before production verification. Add `gear-preview` and `campaign` only as optional subject labels. Keep existing `bug` for defects and do not repurpose `dependencies`. Individual issue drafts are awaiting Trevor's approval; no issue or label has been published/created. KC-037 is not drafted yet because merged Server MR !628 may overlap it; verify the deployed contract first. KC-048's exact scoreboard-entry filter list and KC-060's guild-summary metric need a concrete existing/planned UI use before requesting server fields.

### Capability state against the DEV-02 request set

| Classification | Evidence-backed state |
| --- | --- |
| Deployed and verified | `activeCharactersSeries(from,to,career,realm)` returns hourly unique kill participants and powers the current Kills Activity chart; date/career/realm is the chart's complete current filter contract. Scenario scoreboard `premadeSize` filtering, guild-pair kill filtering, heatmap filters and `items(hasStats:)` are deployed and used for their stated features. Known Game Object records expose their recorded `spawns` coordinates. |
| Partially available; broader contract remains outstanding | Item restrictions plus `usableByCareer` do not establish item-specific character eligibility or unknown-versus-unrestricted semantics (KC-037). Scenario group-size filtering does not provide complete server-wide character rankings/denominators (KC-033/KC-063). Current activity series does not provide the additional bounded comparison slices in KC-061. Item/vendor and item-source relations do not establish a complete source filter before counts/pagination or current availability (KC-039/KC-040/KC-074). Known-object spawn coordinates do not provide bounded Zone-to-GameObject discovery (KC-049). Existing scenario/skirmish/event records do not supply scoreboard-row filters, authoritative weekend-warfront classification, live queue telemetry, campaign history, live population/retention, feed freshness, or encounter distributions (KC-035/036/044/045/048/050/051/054). |
| Merged upstream; awaiting verified deployment | Seven reported WarEmu Server additions remain separate from unfulfilled requests: [!626 alternate equipped-item appearance](https://gitlab.waremu.com/ReturnOfReckoning/Server/-/merge_requests/626), [!627 Chapter reward choice/career data](https://gitlab.waremu.com/ReturnOfReckoning/Server/-/merge_requests/627), [!628 character item eligibility](https://gitlab.waremu.com/ReturnOfReckoning/Server/-/merge_requests/628), [!629 character appearance and detailed heraldry](https://gitlab.waremu.com/ReturnOfReckoning/Server/-/merge_requests/629), [!630 keep/objective relation](https://gitlab.waremu.com/ReturnOfReckoning/Server/-/merge_requests/630), [!631 character gender](https://gitlab.waremu.com/ReturnOfReckoning/Server/-/merge_requests/631), and [!633 keep realm/holder](https://gitlab.waremu.com/ReturnOfReckoning/Server/-/merge_requests/633). They have not been verified in production; do not count related requirements complete. |

Use `## Requested API capabilities` below as the canonical requirement inventory. Issue drafts for the remaining concrete requirements will be published only after approval, and this table will then link the corresponding GitHub issues. Do not create a duplicate ticket for already deployed chart behavior or for the seven merged changes awaiting production verification.

## Individual GitHub issue drafts — awaiting Trevor's approval

These are proposed issue titles and bodies, not published issues. Proposed labels for each: new `api-request` and `server-dependency` plus existing `enhancement`; apply optional `campaign` only to campaign/event requests. Do not add `awaiting-deployment` until a relevant server change is merged. No proposed issue requests an unbounded client download or a full Cartesian product of aggregate dimensions.

### Draft KC-033 — Add bounded grouped Scenario statistics

**Title:** `[API] Add bounded Scenario summary aggregates`

**Use case:** Show accurate server-wide Scenario summary trends without treating the currently loaded page as the complete population.

**Required data and filters:** For a bounded `from`/`to` window, return exact completed-match counts and denominators for one requested grouping dimension at a time: map, tier, queue, career, role or guild. Preserve unknown/missing values and known-outcome coverage. Accept only filters already used by the Scenario views (date window, map/tier/queue, and selected career/role/guild where that view exposes them); do not compute every dimension combination at once.

**Acceptance:** Results cover all matching retained records, report sample/coverage and time bounds, have deterministic ordering, and distinguish unknown outcomes from losses. Bounded queries do not require fetching individual scoreboards in the browser.

### Draft KC-063 — Add complete filtered character Scenario rankings

**Title:** `[API] Add bounded character Scenario leaderboard resolver`

**Use case:** Rank all eligible characters for the selected period and Scenario filters; the browser must not rank only the currently fetched Scenario page.

**Required data and filters:** Weekly or monthly period; tier; queue; realm; career; and recorded scoreboard group-size/group membership filters. Return character ID/name, played, wins, losses, known-outcome count/coverage, recorded quitter count, solo/group counts and rank metric. Provide bounded pagination and deterministic tie-breaking. A missing historical group/outcome value remains unknown.

**Acceptance:** Filtering and ranking occur over the complete matching server population, with explicit population/coverage, stable ordering and bounded page size. Keep current `scoreboardEntries.some` filtering available; do not reconstruct an exhaustive leaderboard client-side.

### Draft KC-034 — Add bounded recent teammate appearance history

**Title:** `[API] Add bounded batched Scenario teammate history`

**Use case:** Show recent recorded teammates for selected characters without downloading each character's full Scenario history.

**Required data and filters:** Accept several character IDs in one request, an optional strict `before` timestamp, and a server-enforced per-character result limit (maximum 30 appearances). Return newest-first deduplicated appearances with Scenario ID, UTC time, requested participant IDs, team/realm and per-character completeness/coverage.

**Acceptance:** The resolver applies the bound before returning data, handles multiple IDs in one call, uses strict-before cursor semantics, and reports when the requested history is incomplete. Co-appearance is reported as recorded co-appearance; it does not assert the players queued as a premade.

### Draft KC-035 — Expose authoritative campaign outcome history

**Title:** `[API] Expose authoritative RvR campaign events and outcomes`

**Use case:** Show campaign progress/outcomes from recorded server events instead of inferring them from kill activity or feed order.

**Required data and filters:** Bounded UTC time range and relevant zone/campaign IDs. Return canonical event ID/type, affected objective/keep/fortress/city/zone, event time, outcome/state transition, correction or supersession reference where records can be revised, and retained-data coverage.

**Acceptance:** Consumers can distinguish objective/keep/zone transitions from kill events, identify corrected records, and see the queried time/coverage. Existing Killboard feed event timestamps alone are not treated as a complete campaign history.

### Draft KC-036 — Add canonical historical RvR pairing membership

**Title:** `[API] Expose effective-dated RvR zone pairing membership`

**Use case:** Resolve which campaign pairing a zone belonged to at the time selected for a historical view.

**Required data and filters:** Lookup by zone ID and effective UTC time or bounded date range; return canonical pairing ID, member zone IDs and effective start/end timestamps, with current status only when the server has an authoritative value.

**Acceptance:** Historical zone membership is time-correct, stable and explicit when unavailable. Pairings are not inferred from player kills or current map lists. This is distinct from campaign outcome events; reported Server MR [!630](https://gitlab.waremu.com/ReturnOfReckoning/Server/-/merge_requests/630) only adds a keep/objective relation and does not by itself satisfy this contract.

### Draft KC-039/KC-074 — Filter and report recorded item sources

**Title:** `[API] Filter item search by recorded acquisition source`

**Use case:** Let Item search find equipment through its recorded acquisition category without filtering only the current page or implying that a recorded source is currently available.

**Required data and filters:** A bounded Item query accepts one or more supported recorded source categories (vendor, quest, chapter, creature or Game Object only where a relationship is actually stored). Apply the source filter before `totalCount` and pagination. Return the matching source category and linked record IDs/names where present; vendor currency/price and vendor-spawn details are returned only when explicitly recorded. Preserve unknown source data separately from a known empty source set.

**Acceptance:** Counts and pages reflect the same server-side source filter; results do not infer current availability, drop chance, exhaustive sources, or zero price from missing relations. Unknown and confirmed-empty source states remain distinguishable.

### Draft KC-040 — Add a time-scoped current Item availability state

**Title:** `[API] Expose current Item availability with freshness metadata`

**Use case:** Allow players to filter for items that can currently be obtained instead of treating a historical catalogue/source relation as proof of availability.

**Required data and filters:** For Item records, return an explicit current availability state (obtainable, unavailable, or unknown), an `asOf`/last-verified timestamp, scope and source coverage. Item searches may filter by the state before count and pagination.

**Acceptance:** Availability has a documented update/freshness contract; missing or stale evidence maps to unknown, not unavailable or available. The existing Item source relations remain historical provenance and are not silently promoted to current status.

### Draft KC-041 — Expose grouped Creature death-loot records

**Title:** `[API] Expose bounded Creature death-loot groups and conditions`

**Use case:** Show players which items may come from a Creature's recorded death loot and the conditions that affect those drops.

**Required data and filters:** Bounded Creature detail/query by creature ID, with loot group ID, candidate item ID, event kind, chance or possible/guaranteed semantics, eligibility/gating conditions and source coverage. Keep ordinary death loot separate from quest rewards, gathering and other conditional sources.

**Acceptance:** Return only recorded source data, preserve unknown chance/conditions, and label possible drops accurately. Missing loot data is not an empty confirmed table; query size is bounded and item fields reuse the existing Item records.

### Draft KC-042 — Expose Game Object loot relations

**Title:** `[API] Expose Game Object loot contents and source semantics`

**Use case:** Show recorded loot contents for a selected Game Object without assuming that every object has a confirmed loot table.

**Required data and filters:** Bounded lookup by Game Object ID; return linked loot group/item IDs and available source/event semantics, eligibility and conditions. Reuse existing Item records and return only stored relations.

**Acceptance:** Distinguish a known empty table from absent/uncollected loot data; preserve unknown conditions/eligibility; do not label a relation as a guaranteed drop without server evidence. Keep results bounded.

### Draft KC-044 — Report ingestion freshness and coverage

**Title:** `[API] Expose feed and aggregate ingestion freshness`

**Use case:** Tell users how current a feed or long-range aggregate is without treating the latest event timestamp or an average as a data-ingestion guarantee.

**Required data and filters:** For each relevant feed/aggregate result, return authoritative last-ingested/updated UTC time, affected data scope and retained/processed-through coverage. Do not add unrelated per-record timestamps.

**Acceptance:** Metadata identifies the exact feed/aggregate and coverage window; event time remains separate from ingestion time. Consumers can distinguish delayed data from an empty result.

### Draft KC-049 — Discover Game Objects from a Zone

**Title:** `[API] Add bounded Zone-to-GameObject discovery`

**Use case:** Let players discover Game Objects located in a selected zone without requiring an object name or loading the entire object catalogue.

**Required data and filters:** Zone ID, bounded cursor pagination, optional name search and a stable object type/category filter if the server stores one. Return Game Object ID/name and recorded spawn positions/map references where present.

**Acceptance:** Results are server-filtered by zone before pagination, use stable IDs and documented ordering, and preserve missing spawn data instead of manufacturing coordinates. Existing `GameObject.spawns` remains usable when an object is already known.

### Draft KC-050 — Classify live events authoritatively

**Title:** `[API] Add canonical live-event kind and weekend-warfront classification`

**Use case:** Distinguish weekend warfronts from other live events using server classifications rather than event names or calendar guesses.

**Required data and filters:** For each event, canonical ID, stable event-kind/classifier, start/end UTC time and correction/identity information where applicable. Query by event ID or bounded event window.

**Acceptance:** The weekend-warfront distinction is an authoritative typed value, unknown kinds remain unknown, and corrected IDs can be reconciled. Event names alone never determine the classification.

### Draft KC-051 — Expose live Scenario queue membership

**Title:** `[API] Expose bounded live Scenario queue membership and wait data`

**Use case:** Show who is currently queued and whether the queue contains solos or groups before a match starts; completed-match premade fields cannot answer this.

**Required data and filters:** Bounded current query by queue/scenario type and realm where supported; queue snapshot/as-of time, queued character IDs, group ID/membership, group size, solo state and queue-joined UTC timestamp. Use cursor/page limits and a short documented freshness window.

**Acceptance:** The response represents live queue state and wait time, not historical scoreboard data; timestamps and snapshot freshness are explicit, results are bounded, and groups are not inferred from completed matches.

### Draft KC-054 — Add bounded instance encounter distributions

**Title:** `[API] Add bounded Instance encounter duration and death summaries`

**Use case:** Compare encounter difficulty and completion time using complete distributions rather than histograms reconstructed from paginated run rows.

**Required data and filters:** Bounded time range and selected encounter/instance IDs; return duration and player-death distribution bins or specifically requested percentiles, plus the sample count and coverage for each result. Preserve unknown durations/deaths.

**Acceptance:** Aggregates cover all matching retained runs, document exclusions and coverage, and return bounded output. A percentile is accompanied by its sample count; no client-side page sample is presented as a complete distribution.

### Draft KC-082 — Return top guild opponents for the selected period

**Title:** `[API] Add complete time-bounded top guild opponents`

**Labels:** `api-request`, `server-dependency`, existing `enhancement`. Do not apply `campaign`; Guild Feud is distinct from the RvR campaign feature.

**Use case:** In Guild Feud, show for each selected guild its three guilds with the most recorded kills by it and the three guilds responsible for the most recorded kills against it during the selected period.

**Required data and filters:** Source guild ID and the exact inclusive-start/exclusive-end UTC bounds already used by the page. Compute the complete matching event population server-side, group by opposing guild and direction, then return the top three per direction with opponent guild ID/name/realm, exact event count, documented historical guild attribution and coverage. Use a stable tie-break.

**Acceptance:** Ranking is based on all matching retained events, not loaded kill rows or a sample. Both directions use identical period bounds; empty/incomplete coverage is explicit. The current head-to-head totals and row list remain unchanged. The already deployed `kills(guildFeudFilter:)` pair filter does not provide this grouped ranking.

### Requests deliberately held from issue drafting

- **KC-037 item eligibility:** partial career/race fields are present, but Server MR [!628](https://gitlab.waremu.com/ReturnOfReckoning/Server/-/merge_requests/628) reportedly adds character-specific eligibility. Wait for verified deployment and query semantics before opening a potentially duplicate request; unknown must remain distinct from unrestricted.
- **KC-043 current Kill Activity chart:** its production query already supports the current chart's full required bounds, hourly unique-participant counts, career and realm. Do not open another issue asking for existing behavior or raw kill-event totals that the chart does not use.
- **KC-061 comparisons:** the recorded wish for same-range career/realm/zone/scenario slices does not identify the page, metric (participant count versus kill-event count), or visible controls. Specify those first; no additional chart filter combinations are requested here.
- **KC-045 population/retention:** the requirement permits either live presence or historical login/session data. Select the player question and measure before asking for one or both server contracts.
- **KC-048 scoreboard filters:** the workload does not identify the exact scoreboard-row filters already used/planned by the client. Define that filter list before asking Dalen to add a resolver.
- **KC-060 guild activity summary:** no specific guild-page metric is defined. KC-082 is the concrete top-three opponent request; do not bundle speculative broad guild analytics into it.

## Separately tracked Server WebAPI additions reported merged — 2026-11-30

These are Dalen’s additions from the user-pasted GitLab notifications, kept separate from the 21 pre-existing API / External Dependency workload requirements listed below. The notifications report merge commits and corresponding commits on release/2026-11-27; the latest pasted release pipeline (#25438) failed. Production schema comparison on 2026-11-30 found none of these additions in the live WebAPI. The configured mcp__waremu_devapi exposes WarEmu world-database REST resources, not the development WebAPI GraphQL schema. Killboard Apollo/codegen configuration points only to production, so development-only availability and representative dev GraphQL results could not be verified. Do not label any addition production or development-only, and do not mark dependent product work complete until schema and runtime behavior are verified.

| Enhancement (merge request) | Reported merge/release commits | Current production schema | Classification |
| --- | --- | --- | --- |
| Alternate appearance of equipped items (!626) | ae4dd61f, 48adb25f / release c9a605da, 35231575 | CharacterItem has equipSlot, item, talismans; no alternate appearance field. | Merged upstream; awaiting verified deployment. |
| Chapter reward choices and career filter (!627) | 3dd8f294 / release 8acb049e | ChapterInfluenceReward has tier: UnsignedByte, realm: Realm, item: Item, count: UnsignedShort; no choice or career fields. | Merged upstream; awaiting verified deployment. |
| Whether a character can use an item and filter items by character (!628) | a9ce99f6, 3f8c90e2 / release 4bd31c17, 6ed6b299 | Query.items accepts usableByCareer: Career, not usableByCharacter; Item has no character-eligibility field. | Merged upstream; awaiting verified deployment. |
| Character appearance with detailed heraldry (!629) | 9a0a2b99; heraldry commits 0edce602, ad1ea0b2, 9db0a8ba / release fd8d5e7c, 7fab6b4d, e9c0636a, 1d0b4c84 | Character has id: ID, name: String, level: UnsignedByte, renownRank: UnsignedByte, career: Career, guildMembership, items, ratings, with no appearance fields. GuildHeraldry has emblem: Int, pattern: Int, color1: Int, color2: Int, shape: Int; no emblemDetails/patternDetails. | Merged upstream; awaiting verified deployment. |
| Keep-pin objective relation (!630) | ca14cd72 / release d3f76d0b | Keep and BattlefieldObjective each expose id: ID, name: String, position: Position; no keep-pin objective relation. | Merged upstream; awaiting verified deployment. |
| Use gender for character sex in the WebAPI (!631) | 5947d18e / release 22f30479 | Production Character exposes neither sex nor gender. | Merged upstream; awaiting verified deployment. |
| Keep realm and holder (!633) | 4e050b20 / release 0198d173 | Keep exposes id, name, position; no realm or holder fields. | Merged upstream; awaiting verified deployment. |

The item eligibility change may eventually provide useful evidence for KC-037, but KC-037 remains an API dependency until the development/production schema and representative character-item query results are confirmed. Gear Preview stays in its dedicated worktree; DEV-03 was notified of the appearance and heraldry additions and the verification boundary.

The Guild Feud top-three opponents request is separately tracked as KC-082 and is not one of these reported WebAPI additions.

## Current workload dependency map for Dalen (2026-11-30)

This is a status mapping to the existing documented requests, not a new schema audit. Production limitations below remain based on the dated evidence in this file; recheck only when deployed-schema or API-release evidence changes. Reconciled against the canonical workload on 2026-11-30: all 22 API / External Dependency requirements map to these server capabilities; the documented production features below satisfy only their stated partial uses, not the missing acceptance contracts.

| Workload IDs | Dalen capability requested | Current product boundary |
| --- | --- | --- |
| KC-033, KC-063 | Complete bounded Scenario ranking aggregates with defined population, tie-breaking, filters and coverage. | Do not derive server-wide rankings from paginated rows or samples. |
| KC-034 | Bounded, ordered, batched recent teammate history with scenario, time, team and completeness metadata. | Do not fetch full history client-side. |
| KC-035, KC-036 | Canonical campaign/zone-pairing history and outcomes with effective timestamps. | Kill activity is not a campaign outcome or pairing record. |
| KC-037 | Stable, queryable item career and race eligibility with unknown distinct from unrestricted. | Production exposes item career/race restriction data and `usableByCareer`, but the item-specific eligibility update is not deployed and the required unknown-versus-unrestricted contract is not established. Do not infer eligibility from incomplete client data. |
| KC-039, KC-074 | Acquisition-source filters applied before item counts and pagination. | Preserve source category and missing-data states; no page-local filtering presented as complete. |
| KC-040 | Current item availability state with a defined freshness contract. | Historical catalogue presence does not prove current obtainability. |
| KC-041 | Bounded Creature loot groups, candidate items, event kind, chance and conditions. | Keep death loot distinct from quest, gathering and conditional sources. |
| KC-042 | Game Object loot relations with source semantics and eligibility. | A missing relation is not an empty, confirmed loot table. |
| KC-043, KC-060, KC-061 | Efficient complete historical aggregates over bounded dates and supported dimensions, with sample/time coverage. | The existing Active Characters series powers the deployed chart for its documented hourly/peak-hour participant metrics and date/career/realm filters; it does not provide the complete supported-dimension, guild, or coverage contract needed by these requirements. Never sum paginated pages as complete totals. |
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

10. Guild Feud opponent aggregates (KC-082): for a selected source guild and bounded time window, return complete grouped kills by opposing guild in both directions (source killed opponent; opponent killed source), with opponent ID/name/realm, exact counts and coverage. Apply the Guild Feud page’s inclusive start/exclusive end semantics. The UI can then show the top three in each direction. Do not rank a paginated or sampled set of kill rows.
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
