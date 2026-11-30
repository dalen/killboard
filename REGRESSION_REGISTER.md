# Killboard regression register

This register records reproducible defects and their corrective evidence. It is not a second feature backlog; durable requirement status remains in `KILLBOARD_CORE_MASTER_WORKLOAD.json`.

## KC-081 — guild heraldry vertically displaced when About is expanded

- **Observed defect:** The shared Warhammer identity frame vertically centered the guild crest when an expanded About description made the card taller, leaving the crest below the guild title.
- **Correction:** `.guild-profile-card.warhammer-identity-frame` now sets `align-items: start; display: grid;`.
- **Automated regression:** `src/components/guild/GuildInfo.test.ts` compiles the stylesheet and asserts the scoped alignment rule remains present.
- **Production verification:** Normal browser sessions at desktop/tablet/phone used the unmodified production response path. The published stylesheet returned HTTP 200, the rule applied, both expanded crests aligned with their titles, and no horizontal overflow, page errors or failed requests were observed. Earlier stale stylesheet 404 is resolved for this verification. Screenshots are listed in `RELEASE_SUMMARY.md`.
- **Release:** Merged/deployed as `098a182fbb38f895e867714ba620a47220d327c`; Build and Deploy run `46444305750` passed.

## KC-046 — custom Guild Feud bounds differed between totals and kill rows

- **Observed defect:** Selecting custom dates sent inconsistent bounds to directional totals and result rows.
- **Correction:** Both queries use the same selected date bounds.
- **Verification:** Regression evidence and the deployed correction are recorded in `RELEASE_SUMMARY.md`; retain this behavior when changing Guild Feud date handling.

## Kill Activity tooltip escaped the chart panel on narrow screens

- **Observed defect:** On phone width, hovering/focusing the final daily peak point placed the tooltip below the chart panel, overlapping the Kills heading and result content.
- **Correction:** Measure the panel, chart wrapper and tooltip after render, then clamp tooltip top to the available panel bounds. The layout effect runs consistently during loading, error and populated renders; the prior CSS translate-up heuristic is removed.
- **Automated regression:** `src/components/kill/killActivityTooltip.test.ts` covers unchanged placement when it fits and clamping at the panel's top and bottom edges. Full `npm test` passed with 53 tests across 10 files; see `RELEASE_SUMMARY.md`.
- **Production verification:** Build and Deploy `46467375593` succeeded for `f431a71`. A normal production browser loaded current JS/CSS assets with HTTP 200 and no response interception. Tooltip bounds remained within the panel at 1440×960, 768×1024 and 390×844; no horizontal overflow or page errors. Screenshots are listed in `RELEASE_SUMMARY.md`.

## Global search failed when a LiveEvent result was returned

- **Observed defect:** A production `search(query: "Night of Murder")` query selecting common `SearchContent.id` and `name` returned GraphQL error HC0053 for `LiveEvent.id`; the resolver could not cast its database event object to `ISearchContent`. The same failure occurred on map-point `liveEvent { id }`.
- **Client correction:** Search now selects IDs only inside concrete result-type fragments for routes that need them. It omits `LiveEvent.id`, but retains its name, translated category, calendar link and icon. This allows other matching results and LiveEvent results to render. The API defect is tracked in [dalen/killboard#1126](https://github.com/dalen/killboard/issues/1126).
- **Automated regression:** `src/pages/searchResults.test.ts` covers new routes/icons and asserts the global query does not request the broken common or LiveEvent ID field. The exact query was replayed against production and returned the `Night of Murder` LiveEvent without errors.
- **Release verification:** Pending successful release and ordinary rendered desktop/tablet/phone production verification; see `RELEASE_SUMMARY.md`.

## Upstream compatibility and verification baseline — 2026-11-30

- PRs #1088–#1092 remain present in the baseline: React Router 8, regenerated GraphQL types, Vitest/Testing Library, daily peak-hour activity chart data and gap-free Warhammer tabs. Preserve these changes during future releases.
- Full `npm test` is the release gate; on the #16 local candidate it passed TypeScript, 50 Vitest tests across 9 files, Vite production build and type-aware Oxlint (exit 0). Do not count the local candidate as deployed functionality.
- Normal production browser evidence for Character, Guild, Scenario, Instance, Equipment and Kills tab families at desktop/tablet/phone is recorded in `RELEASE_SUMMARY.md`. Static deep-route documents returned HTTP 404 from the established SPA fallback while populated client routes rendered; stylesheet and tab assets loaded successfully.
