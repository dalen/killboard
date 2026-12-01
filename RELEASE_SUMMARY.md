# KC-062 Scenario scoreboard clarity — satisfied by approved reference

No new application change was needed. The approved Scenario reference in aadd107c13448f631d8e802fce414586024719d6 (Build and Deploy 46309129143) displays both teams and player counts, recorded career composition with its estimate clearly labelled, recorded metric leaders/ties, and the sortable scoreboard. Production Garden of Morr verification recorded 10 rows and Order 40 / Destruction 115; desktop/tablet/phone checks passed without overflow, page errors or failed requests. The accepted reference already meets KC-062; existing evidence was reused.

---

# Upstream production verification — Guild Register ordering — 2026-11-30

Dalen PR [#1117](https://github.com/dalen/killboard/pull/1117) merged at `7424137d220581ee4cb993e1101b4e4f67ea9864`. It adds full-result ordering by guild name, level and member count. The PR says WarEmu [MR !636](https://gitlab.waremu.com/ReturnOfReckoning/Server/WarEmu/-/merge_requests/636), which adds `GuildInfoSortInput.memberCount` and applies the `order` argument, was deployed before merge. Killboard Build and Deploy [46486369582](https://github.com/dalen/killboard/actions/runs/46486369582) succeeded.

- In a normal production Chrome session on `/guild-register`, members-most-first produced descending visible counts `156374`, `141850`, `2002`, `540`, `499`; members-fewest-first began with five one-member guilds in name order. The selected sort persisted in the URL as `sort=members-desc` / `sort=members-asc`, with 25 populated rows on page one.
- Rendered at 1440×960, 768×1024 and 390×844. Document widths were 1425, 753 and 375 pixels respectively (no page-level horizontal overflow); on phone width the 538px table remains within its horizontally scrollable 333px table container.
- Screenshots were displayed from the browser session during verification and were not saved as repository or temporary files. The CUA console reported storage-access-denied messages from the browser context during navigation; this check does not attribute them to the production application and does not claim a failed-network audit.
- Dalen's PR reports 71 passing tests and local API-backed browser verification. DEV-02 did not rerun the test suite because no DEV-02 source change was made. The current workload has no guild-sorting requirement; this upstream capability does not change workload counts.

---

---

# KC-057 Career guide and progression assessment — 2026-11-29

Assessment complete; no new route was warranted. Current production provides ability lookup by ID and general text search (which can return AbilityInfo), but no career-filtered abilities collection or career-to-ability progression relation. AbilityInfo has mastery, minimum-level and combat fields but no career association. Existing Character, Items and Equipment routes cover character/career item browsing, and global search already supports ability lookup by name. A progression guide would duplicate external guides without a distinct Killboard benefit until an authoritative career mapping or specific player need exists.

---

# KC-058 Quest page Warhammer styling — reused production evidence

KC-058 is complete from the deployed Quest filter release in commit 3721edcb0e33a7ea160b2e6a88e742f7d3100dcb (Build and Deploy 46281871852). The current Quests catalogue uses WarhammerFilterPanel, WarhammerTextInput and WarhammerSelect for search, numeric levels, type, repeatability and realm, with Apply and Reset together. Existing quest icons, reward tooltips, choice counts, formatted numbers and pagination remain present. The release ledger records populated production results, successful Reset, URL/history and responsive local checks. Later shared pagination work shipped in 0993c08. Existing evidence was reused; no additional tests or deployment were needed.

---

# KC-055 Mask Finder opportunity assessment — 2026-11-30

Assessment complete; no application change was warranted. The player task supported by the available career mask/item data is finding items usable by a selected career. The existing /items page already sends the selected career to production Query.items.usableByCareer, requests bounded pages (25 by default), and provides pagination. Live production GraphQL introspection confirmed Item.modelId/careerRestriction/raceRestriction fields and the current filter contract; ItemFilterInput has no modelId or careerRestriction predicate. Bounded live requests returned 107,777 total item records, 23,564 Witch Hunter matches and 23,170 Witch Elf matches. A separate Mask Finder would duplicate existing career browsing, and the current API has no server filter to power a distinct model-ID finder.

---

# Deployed release — Guild activity result panels — 2026-11-30

Deployed to Dalen `main` in commit `7f9059ffb8b0878f96ee1b2c429bd09b15f1349e` (`feat: frame guild activity lists`). GitHub Actions Build and Deploy run [46345844773](https://github.com/dalen/killboard/actions/runs/46345844773) succeeded.

- Guild Kills and Guild Deaths results now use separate shared WarhammerPanel frames, and Guild Skirmishes uses a shared frame around its populated results.
- Local and production Kingsmen routes retained existing filters and 25 populated rows per result table/list. Desktop/tablet/phone verification at 1440/768/390px had no page overflow, page errors or failed requests.
- Screenshots: `%TEMP%\guild-kills-panels-prod-final-{desktop,tablet,phone}.png` and `%TEMP%\guild-skirmishes-panels-prod-final-{desktop,tablet,phone}.png`.

---

# Deployed release — Guild Overview panels — 2026-11-30

Deployed to Dalen `main` in commit `93c84d239fbc9660b9a34b17fce7f7ad09cef395` (`feat: frame guild overview panels`). GitHub Actions Build and Deploy run [46345241741](https://github.com/dalen/killboard/actions/runs/46345241741) succeeded.

- The battle record, recent battles, and rivals sections now use WarhammerPanel; the existing populated summary, time-range select, battle rows and rival links remain intact.
- Local and production Kingsmen verification confirmed five recent battles, three rivals, and working time-range selection at desktop/tablet/phone with no overflow, page errors or failed requests.

---

# Deployed release — Guild Member results frame — 2026-11-30

Deployed to Dalen `main` in commit `a6ee3589b896ec583c544e0bf88cf9be3ec38046` (`feat: frame guild member results`). GitHub Actions Build and Deploy run [46344264084](https://github.com/dalen/killboard/actions/runs/46344264084) succeeded.

- The existing Guild Members table and pagination footer now sit in a shared WarhammerPanel. Career Composition, filters, clickable career bars, Reset Filters, sorting, ranks, links and pagination were preserved.
- Local and production Kingsmen verification showed 25 populated rows and functional page 1-to-2 navigation at desktop/tablet/phone, with no overflow, page errors or failed requests.

---

# Deployed release — Gunbad dungeon family aliases — 2026-11-30

Deployed to Dalen `main` in commit `787b030` (`fix: include Gunbad wing aliases`). GitHub Actions Build and Deploy run [46347123045](https://github.com/dalen/killboard/actions/runs/46347123045) succeeded.

- Added populated Gunbad Nursery (instance 63) and Gunbad Lab (instance 64) to the Gunbad family. Live production records include completed six-player runs for both; Squig Boss (65) and Gunbad Barracks (66) remain grouped with Gunbad.
- The grouping algorithm has no seven-hour run-duration cutoff. Its one-hour interval is only used to decide whether consecutive segments join; any run that does not join remains listed as its own group.
- The exact candidate passed TypeScript, Vite build, Oxlint, and `git diff --check`; existing repository Sass/Oxlint/chunk-size warnings remain. The production custom-date filter returned records for IDs 60, 63, 64, 65 and 66, including the populated Nursery and Lab examples. Ten grouped rows rendered at desktop/tablet/phone widths (1440/768/390px), with no horizontal overflow, page errors or failed requests.
- Older dates outside the default first 25 records were used to verify the Nursery/Lab examples. No screenshots required for this data-filter correction.

---

# Deployed release — Instance Directory Warhammer panels — 2026-11-30

Deployed to Dalen `main` in commit `394f3eb673a8ab49dd982ec443a0537ece430b3e` (`style: frame instance directory panels`). GitHub Actions Build and Deploy run [46340641990](https://github.com/dalen/killboard/actions/runs/46340641990) succeeded.

- The Instances search filter and populated result table now use the shared WarhammerPanel. Search, Reset Filters, grouped instance sections, run/statistics links and pagination remain intact. The Reset Filters control stays compact on phone layouts.
- The exact candidate passed `npm test` (TypeScript, Vite build and Oxlint; existing Sass/Oxlint/chunk-size warnings only) and `git diff --check`. Local desktop/tablet/phone verification showed 12 populated entries, no page overflow, page errors or failed requests. Gunbad search returned one row; Reset Filters restored 12 rows, cleared the URL and disabled itself.
- Production cache-busted desktop/phone verification showed both framed panels and 12 populated entries. Gunbad filtering and immediate reset passed; no page overflow, browser errors or failed requests.
- Screenshots: `%TEMP%\kc032-instance-directory-desktop-final.png`, `kc032-instance-directory-tablet-final.png`, `kc032-instance-directory-phone-final.png`, and production desktop/phone counterparts.

Recovery records for this release were pushed in docs-only commit `4868de6d83b87bd9003f01b44ce5ce422d634b1b`. Build and Deploy run [46341427288](https://github.com/dalen/killboard/actions/runs/46341427288) succeeded and redeployed the unchanged Instance Directory application code. The complete recovery checkpoint and replacement-session prompt are in `KILLBOARD_CORE_CHECKPOINT.md`. The current handoff refresh of the five recovery documents remains local and uncommitted at the user's requested stop point.

---

# Deployed release — Guild Register Warhammer panels — 2026-11-30

Deployed to Dalen `main` in commit `37bc63886c1cbf234969ecbbfbf03637ce72cfee` (`style: frame guild register panels`). GitHub Actions Build and Deploy run [46339318569](https://github.com/dalen/killboard/actions/runs/46339318569) succeeded.

- Guild Register filter controls and results now use the accepted shared `WarhammerPanel` frame. Existing search, realm/level filters, current-page sorting, guild/leader links, 25-row default and pagination remain intact.
- The exact candidate passed `npm test` and `git diff --check`. Local populated verification showed 25 rows at desktop/tablet/phone (1440/768/390px), with no document overflow, page errors or failed requests. Kingsmen filtering returned one result; Reset Filters immediately restored 25 rows, cleared the URL filter and disabled itself.
- Production verification on the cache-busted `/guild-register?release=37bc638` route showed two framed panels and 25 records at desktop and phone widths, with no document overflow, page errors or failed requests. The client route rendered through the established static-host SPA fallback (HTTP 404 response).
- Screenshots: `%TEMP%\kc032-guild-register-desktop.png`, `kc032-guild-register-tablet.png`, `kc032-guild-register-phone.png`, and production desktop/phone counterparts.

---

# Deployed release — Equipment vendor costs — 2026-11-30

Deployed to Dalen `main` in commit `b49974c589f1c11a82e447d4baff128e0a169c5c` (`feat: show recorded vendor costs in Equipment`). GitHub Actions Build and Deploy run [46337548301](https://github.com/dalen/killboard/actions/runs/46337548301) succeeded.

- Equipment browse fetches seller data only for the current page of item IDs, capped at three vendor listings per item. Rows show recorded currency amounts, a named seller and a link to the item's seller records. Missing price data is labelled “Cost not listed”; it is not treated as free or unavailable.
- The exact candidate passed `npm test` and `git diff --check`. Populated local ARCHMAGE/Sovereign results returned 19 rows and 16 vendor summaries. Desktop/tablet/phone checks at 1440/768/390px showed no horizontal overflow. The seller link opened the item's vendor page with its recorded seller row.
- Production verification returned the same populated 19-item list and 16 vendor summaries. War Crest amounts and named sellers were visible; “View sellers” opened the corresponding item page and seller record. Desktop/tablet/phone production layouts had no horizontal overflow or GraphQL errors. The static host returned its established 404 fallback status for the client route, which rendered normally; GraphQL requests canceled by the intentional seller-link navigation were not treated as data failures.
- Screenshots: `%TEMP%\\kc052-equipment-production-final-desktop.png`, `kc052-equipment-production-final-tablet.png`, and `kc052-equipment-production-final-phone.png`.

---

# Deployed release — Equipment career selector and set catalogue reconciliation — 2026-11-29

Deployed to Dalen `main` in commit `da706c1094d9e66b0296c900cddd36b2a6bf60ec` (`Simplify equipment career selection and reconcile sets`). GitHub Actions Build and Deploy run [46327919023](https://github.com/dalen/killboard/actions/runs/46327919023) completed successfully. The candidate was based directly on the latest `origin/main` commit `cd07bede24bc0ea1345394f8df74c0eb364aacf0` and contained only the four reviewed Equipment files.

- Replaced the 24-career button grid with one alphabetized shared Warhammer dropdown containing all 24 careers and the All careers default. Selection stays in the URL, survives refresh, and All careers removes only the career filter.
- Bounded per-career item queries now confirm set membership by stable item-set IDs. Entirely unmatched sets are excluded; mismatched pieces and incomplete set records are labelled and excluded from confirmed totals. No full item database request or dependency change was added.
- The exact candidate passed `npm test` and `git diff --check`. Local populated comparison of Archmage Triumphant and Victorious showed 7/8 listed pieces confirmed for each; the unconfirmed jewellery pieces were labelled and not counted as confirmed membership. The rendered comparison retained combined statistics, differences and set-bonus thresholds.
- Production verification opened the populated Equipment route and confirmed all 25 selector entries (All careers plus 24 alphabetized careers), URL selection and refresh persistence, two populated set comparisons, and the mismatch disclosures. Desktop, tablet and phone viewports (1440, 768 and 390px) had no horizontal document overflow or failed data requests. A browser console 404 was the existing static-host response for a client-side route; the app and populated data rendered normally.
- Production screenshots: `%TEMP%\killboard-equipment-production-desktop.png` and `%TEMP%\killboard-equipment-production-phone.png`. The shared candidate branch is `codex/equipment-catalogue-reconciliation`. Gear Preview, the inactive Ranked recovery edit, other worktree changes and untracked textures were not part of this release.

# Deployed release — full-width character pagination — 2026-11-29

Deployed to Dalen `main` in commit `b8ee1300fd9e9a578316a3df71656bc416fa8b3c` (`fix: unify character pagination footer`). GitHub Actions Build and Deploy run [46324140757](https://github.com/dalen/killboard/actions/runs/46324140757) succeeded. Based on deployed character pagination correction `6955bedacad871aed842864f9bb6369a25d643fe`.

- `npm test` and `git diff --check` passed before deployment. Populated local character #2986096 verified the full-width shared footer at desktop/tablet/phone, one selector, two independent pagers, 25-to-50 changes, and separate page navigation. The menu opens upward within the viewport at its bottom edge. Character Scenario panels had 24px between the table and footer and 18px below the footer inside the frame at desktop/tablet/phone. Production Playwright confirmed one selector, both pagers in the full-width footer, 25-to-50 results, upward menu placement, and the Scenario panel clearances (24px and 18px). No page errors, failed application requests or document overflow. Production screenshots: `%TEMP%\\killboard-character-pagination-fullwidth-production.png` and `%TEMP%\\killboard-scenario-footer-production.png`.

# Deployed release — shared character pagination — 2026-11-29

Deployed to Dalen `main` in commit `6955bedacad871aed842864f9bb6369a25d643fe` (`fix: share character kill pagination control`). GitHub Actions Build and Deploy run [46322423350](https://github.com/dalen/killboard/actions/runs/46322423350) succeeded. The change is based on deployed `0993c08830bd445afc0d21296a0b12b0521347eb`.

- `npm test` and `git diff --check` passed before deployment. Headless Playwright on populated character #2986096 verified one selector at desktop/tablet/phone widths; 25 rows per list became 50 per list (100 combined), with 50 mobile cards per column. At the bottom of the viewport, the 25/50 menu opened upward and stayed within the screen. Next moved the kills list to Page 2 while deaths remained on Page 1. Production verification passed at desktop and phone sizes with no browser errors or failed requests. Screenshots: `%TEMP%\\killboard-character-pagesize-open.png` and `%TEMP%\\killboard-character-shared-pagesize-phone.png`.
- Only the character Kills pagination, shared footer/dropdown implementation and release records are in scope. The inactive Ranked recovery edit remains excluded.

# Latest deployed release — shared pagination footer — 2026-11-29

Deployed to Dalen `main` in commit `0993c08830bd445afc0d21296a0b12b0521347eb` (`feat: standardize pagination footers`). GitHub Actions Build and Deploy run [46320525973](https://github.com/dalen/killboard/actions/runs/46320525973) succeeded. The feature commit changed 37 reviewed files with 424 insertions and 118 deletions.

- Active paginated routes default to 25 records and allow 25 or 50. The retired Ranked route is excluded and retains its existing paginator.
- Replaced the cramped floating pagination row on active routes with a compact footer inside the result area, using the shared Warhammer dropdown and action buttons. Previous and Next stay in fixed positions and show disabled states when unavailable; the current page is shown between them, with total pages where the result count is available.
- Updated Guild Members' separate page-index controls to match and retain its page indicator. Old `guildPerPage=10` and `membersPerPage=10` URLs return to the 25-row default while preserving other filters and route context.
- `npm test` and `git diff --check` passed before deployment. Production headless Playwright verified populated Guild Feud, Guild Members and public Scenarios. Scenarios (`tier=1`) showed 25 rows and Page 1 of 30; Guild Members (Chosen) showed 25 rows and Page 1 of 3; Guild Feud showed 25 rows, then 50 after changing size, and Next/Previous changed both records and page number. Production desktop/tablet/phone layouts (1440/768/390px) had no browser errors, failed application requests or horizontal overflow. Screenshot: `%TEMP%\killboard-pagination-production.png`.
- Local screenshots: `%TEMP%\killboard-pagination-footer-final.png`, `%TEMP%\killboard-pagination-footer-final-phone.png`, and `%TEMP%\killboard-pagination-members-phone.png`.
- `src/pages/RankedLeaderboard.tsx` and `src/components/RankedLeaderboardTable.tsx` were excluded. The retired route remains unchanged.

# Latest deployed release — Guild Register and Storyline Reset Filters

Deployed to Dalen `main` in commit `705fe94104cb237a07c6eb3af36bf374ac87c4ce` (`feat: add reset filters to guild register and storylines`). GitHub Actions Build and Deploy run [46302371944](https://github.com/dalen/killboard/actions/runs/46302371944) succeeded.

Production Guild Register showed 25 default guilds; filtering for Kingsmen returned one row, and Reset restored the default results and URL immediately. Greenskin Storyline #1 showed 36 entries; search returned a matching entry, and Reset cleared only its filters while preserving unrelated query state. Desktop, tablet and phone layouts passed without document overflow. Both routes hydrated and loaded populated data. The static host returned its configured 404 fallback for direct deep-link document requests; the application rendered normally. No failed application data requests or page errors were observed.

The feature commit contains only `src/pages/GuildRegister.tsx`, `src/pages/Storyline.tsx` and this release record. KC-028 and unrelated local changes were excluded.

## Retired local-only recovery — KC-028 Ranked Leaderboard Reset Filters

`src/pages/RankedLeaderboard.tsx` adds the shared immediate Reset Filters action. Season and Solo/Group selections remain in the URL; reset returns to latest main season and Solo while preserving unrelated query state. Local `npm test`, `git diff --check` and targeted Oxlint passed. Headless Playwright verified selectors, URL changes, Back/Forward, reset disabled/enabled states, unrelated parameter preservation, and desktop/tablet/phone layouts without document overflow. The current Season 18 and tested Preseason 1 Group returned no leaderboard entries, so the empty table state was inspected. Screenshots: `kc028-ranked-desktop-final.png`, `kc028-ranked-768-final.png`, `kc028-ranked-390-final.png` in `%TEMP%`. EXEC-00 instruction #13 permanently retires Ranked Leaderboard work. Preserve the local edit in `src/pages/RankedLeaderboard.tsx` as inactive recovery material; exclude it from release scope and do not restore, test, or deploy it. Existing production code remains untouched.

# Latest deployed release — Item Purchase and Vendor Reset Filters

Deployed to Dalen `main` in commit `98bdffccac82444c1831f78ac525473c66e69f36` (`feat: add reset filters to item vendors`). GitHub Actions Build and Deploy run [46294563894](https://github.com/dalen/killboard/actions/runs/46294563894) succeeded.

Production item `435290` showed three vendor rows by default; Order + Altdorf narrowed it to two, and Reset restored three rows, cleared only the vendor filters, preserved `foo=keep` and disabled itself. Production purchase item `450704` reports one source relationship but has no displayable vendor spawn rows. Career selection persisted in the URL; Reset restored All and preserved unrelated state. Local headless checks covered populated seller rows, refresh, Back/Forward, and desktop/tablet/phone layouts without horizontal overflow. The SPA hydrated both direct routes and loaded live data; the static host returned its configured 404 fallback status for deep-link document requests, with no failed data requests.

Only `src/components/item/ItemVendorsFilters.tsx`, `src/components/item/ItemVendorsPurchase.tsx`, `src/components/item/ItemVendorsSell.tsx`, `CONTINUOUS_IMPROVEMENT.md` and `RELEASE_SUMMARY.md` were included in the feature commit. Gear Preview and unrelated local work were preserved.

## Previous deployed release — Game Objects and Instances Reset Filters

Deployed to Dalen `main` in commit `543eab1b73bc17c02d5258b195fb354a4d41c7d7` (`feat: add reset filters to game objects and instances`). GitHub Actions Build and Deploy run [46292622095](https://github.com/dalen/killboard/actions/runs/46292622095) succeeded.

Production Game Objects `query=thul&direction=desc` reset from one row to the default 25, restoring ascending name order. Production Instances `name=gunbad` reset from one match to 12 rows. Both cleared only their filters, preserved unrelated `foo=keep` state, disabled Reset at defaults, and showed no browser errors. The local candidate passed `npm test`, `git diff --check` and desktop/tablet/phone rendering.

Only `src/pages/GameObjects.tsx`, `src/pages/Instances.tsx` and the two release records were included. Gear Preview, InstanceRun partial work and all 29 unrelated textures were preserved.

## Previous deployed release — Instance Runs and Instance Statistics Reset Filters

Deployed to Dalen `main` in commit `f3d0c9f8cb82968f90fd3701c7bbc3e45ea3dadb` (`feat: add reset filters to instance run views`). GitHub Actions Build and Deploy run [46289892216](https://github.com/dalen/killboard/actions/runs/46289892216) succeeded.

Production Instance Runs reset cleared instance, period, encounter/rating and cursor filters, returned 25 populated filtered rows to 16 rows in the default 7-day window, preserved the unrelated `foo=keep` value and disabled itself. Production Instance Statistics #260 retained 23 populated encounter rows while reset cleared date, comparison, completion and rating filters, preserved the route and unrelated query state, and disabled itself. The deployed static host returned its SPA fallback response for direct deep links; the app rendered both populated routes and all reset interactions completed. No data requests failed. Desktop/tablet/phone checks passed locally on the exact candidate.

Only the two Instance filter components and associated release records were included. Previous Creature and Guild Members Reset deployment remains recorded below.

## Previous deployed release — Character Scenario record summary

Deployed to Dalen `main` in commit `0d32fad03bcc90eca1d678a92fd8b5332f50cc73`. GitHub Actions Build and Deploy run [46287489070](https://github.com/dalen/killboard/actions/runs/46287489070) succeeded.

Production `/character/2986096/scenarios` showed populated results: 272–238, 53% wins among matches with a recorded winner, 47 solo and 18 grouped records. Group size was unavailable for 445 older matches and is identified as such. Production was checked at desktop, tablet and phone widths with no overflow or page errors.

## Previous deployed release — Items and Equipment Browse Reset Filters

Deployed to Dalen `main` in commit `ed7792fa2d9cbeff474bfa0b3be0a4b22583e3b5` (`feat: add reset filters to item browsing`). GitHub Actions Build and Deploy run [46288216253](https://github.com/dalen/killboard/actions/runs/46288216253) succeeded.

Production `/items?query=overlord` reset immediately to the default first 25 results and disabled Reset. Equipment Browse reset preserved `career=ARCHMAGE` and `view=browse`, cleared the name filter and disabled Reset. Both routes rendered populated data without page errors or failed responses; desktop/tablet/phone widths had no horizontal overflow.

Only `src/pages/Items.tsx` and the associated release records were included.

## Previous deployed release — Creature and Guild Members Reset Filters

Deployed to Dalen `main` in commit `d1115a1fc52d1bda8a4f3fbbd2cee075780d74f6` (`feat: add reset filters to creatures and guild members`). GitHub Actions Build and Deploy run [46288911200](https://github.com/dalen/killboard/actions/runs/46288911200) succeeded.

Production Creature Reset cleared the realm filter, restored the default 50 rows, disabled itself and preserved unrelated URL state. Production Goblin Workers Union members (#3936) reset from page 3 (9 rows) to page 1 (25 rows), clearing career/page filters while retaining sort and page-size settings. Desktop/tablet/phone checks passed with no overflow or failed data requests.

# Previous deployed release — Instance Run encounter attempt history

Deployed to Dalen `main` in commit `b2c619f1650c8b09eb8dd34a7245540895a54528` (`feat: show grouped dungeon encounter attempts`). GitHub Actions Build and Deploy run [46286577983](https://github.com/dalen/killboard/actions/runs/46286577983) completed successfully.

Production `/instance-run/74d47d21-0cd6-4365-81b5-0eb88321a921?runs=74d47d21-0cd6-4365-81b5-0eb88321a921` showed populated Bastion Stair data. Expanding the encounter displays Attempt 1 (Wipe, 10:57–11:00, 2m29s) followed by Attempt 2 (Completed, 11:01–11:07, 5m55s), with links to each attempt. Production layout was checked at 1440, 768 and 390px without document overflow. Direct deep-link requests use the known static-host SPA fallback; navigating through the app renders the route and data correctly.

Only `InstanceRun.tsx`, its English strings and release records were included. Gear Preview, its rollback procedure, the 29 untracked textures and unrelated local work were preserved.

# Previous deployed release — Guild Feud comparison improvements

Deployed to Dalen `main` in commit `ca7b28082f9de7f6a82016063558e48715291dd3` (`feat: improve Guild Feud comparisons`) after explicit approval. GitHub Actions Build and Deploy run [46283164349](https://github.com/dalen/killboard/actions/runs/46283164349) completed successfully.

Production `/guild/16/feud/3936?period=90` showed populated Kingsmen versus Goblin Workers Union results: 1,126 and 1,684 directional recorded kills, a difference of 558, across 10 rows. Reset returned to Last 30 days, cleared the period parameter and disabled itself. Desktop, tablet and phone layouts were verified; no page errors or failed requests occurred. Screenshot: `C:\Users\Trevor\AppData\Local\Temp\production-guild-feud-ca7b280.png`.

Only the Guild Feud page, its styling, English strings and associated release documentation were included. Gear Preview, Instance Run work and the 29 untracked textures were preserved.

## Previous deployed release — Scenario group-size filters

Deployed to Dalen `main` in commit `a1c45f34e4f211a04dc516d55166bca474c334bf` (`feat: filter scenario scoreboards by group size`) after explicit approval. Build and Deploy run [46282827093](https://github.com/dalen/killboard/actions/runs/46282827093) completed successfully for this SHA.

Production headless Chromium rendered 609 recent scenarios with Solo (1) selected and 25 rows per page. Reset returned the selector to All groups, removed the group-size filter from the URL, restored 10,282 recent results and disabled itself. No page errors occurred; one data request was canceled as the reset query replaced it. Local Solo/Small/Large predicates, URL/history, keyboard selection and desktop/tablet/phone layouts were verified before release.

The release included only the Scenario filter, its shared control styling, English strings and the two release documents. Gear Preview, Quests source, Instance Run changes, the 29 untracked textures and other local work were preserved and excluded.

## Previous deployed release — Quests realm filters and Reset Filters

Deployed to Dalen `main` in commit `3721edcb0e33a7ea160b2e6a88e742f7d3100dcb` (`feat: add Warhammer quest realm filters`). Build and Deploy run [46281871852](https://github.com/dalen/killboard/actions/runs/46281871852) succeeded.

Production headless Chromium rendered 25 populated Order quests. Reset restored all realms, removed the realm parameter and disabled itself. The complete local Order, Destruction and Neutral, pagination, URL/history and responsive checks passed. An initial browser request briefly received a cached old asset; the fresh cache-busted check used the deployed bundle successfully.

The release contained three Quest application files plus the release and design-system documentation. Gear Preview and unrelated local work were preserved and excluded.

## Previous deployed release — Kills activity filters and Reset Filters

Deployed in feature commit `44725fd72fc538171249e062083835826f63189d` (`feat: add Kills activity filters and reset controls`) after the separately committed Gear Preview rollback-ledger update `1d400ba`. Build and Deploy run [46280212829](https://github.com/dalen/killboard/actions/runs/46280212829) succeeded.

Production headless Chromium rendered populated `/kills`, `/activity` and `/zone-comparison`. Reset Filters cleared only page filter parameters, returned controls/results to defaults, disabled itself and preserved `timeZone=local` on Kills and Activity. No application page errors occurred. Direct deep-route requests return the static host's HTTP 404 fallback before the SPA hydrates; an analytics request canceled during navigation did not affect the app.

Gear Preview functionality, partial Instance Run changes, the 29 untracked textures and other local work were preserved and excluded.

## Earlier deployed baseline — authorized Gear Preview update

Dalen `main` is at `5d7b9e84dc56f96575b21e26f033199832b7b43e`. PR #1083 updated the authorized Gear Preview preview files; GitHub Actions Build and Deploy run [46233629776](https://github.com/dalen/killboard/actions/runs/46233629776) succeeded. The Gear Preview commit history and selective rollback instructions are recorded in `GEAR_PREVIEW_ROLLBACK.md`.

At this historical checkpoint, the latest Killboard feature release was compact Skirmish filters:

The map-link correction was deployed separately by the delegated release task in `ec25e4423eb85b5f20a4b77ac83fa0617aeb9611`; GitHub Actions run [46224342760](https://github.com/dalen/killboard/actions/runs/46224342760) succeeded and production Creature/Quest maps were verified.

Commit: `a74d2899258ff9943114e084dce4e965b68165b9` (`feat: add compact skirmish filters`). GitHub Actions Build and Deploy run [46227257234](https://github.com/dalen/killboard/actions/runs/46227257234) passed. Production `/skirmishes?type=scenario` rendered 15 populated rows; Last 7 days plus 500+ kills narrowed results to five, refresh preserved URL state, and Reset restored 15. No page errors occurred.

## Next verified candidate — Instance Run attempt history

The candidate is based on current `origin/main` `ca7b28082f9de7f6a82016063558e48715291dd3`. It contains only `src/pages/InstanceRun.tsx` and six English strings in `src/i18n/en/pages.json`. `npm test` and `git diff --check` passed. Populated Bastion Stair attempts show a wipe followed by a completion with dates, durations and links. Desktop, tablet and phone layouts passed without document overflow, page errors or failed requests; screenshots are in `C:\Users\Trevor\AppData\Local\Temp\instance-run-attempts-ca7b280-{desktop,tablet,phone}.png`. This candidate remains uncommitted pending its own release approval.

---

# Latest deployed release — advanced Zone Heatmap filters

Status: deployed to Dalen `main` in `d8893552ecb971f75724fb68df73aa4c44b6aa8e` (`Add advanced Zone Heatmap filters`). GitHub Actions Build and Deploy run [46224954515](https://github.com/dalen/killboard/actions/runs/46224954515) succeeded.

- Added shared Warhammer filters for time period, killer/victim character and guild IDs, instance and solo-only. Filter selections persist in the URL; Reset restores the 30-day default and clears filter parameters while preserving the zone route.
- `npm test` and `git diff --check` passed on the exact release candidate. Existing Sass deprecations, Oxlint warnings and bundle-size notices remain.
- Production headless Playwright verified populated zone #106 map and heat overlay, five numeric filter fields, solo-only URL persistence and reset behavior. No page errors or failed requests occurred.
- Only six reviewed application and documentation files were committed. The 29 untracked textures, Gear Preview and partial `InstanceRun.tsx` work were excluded and untouched.

---

# Previous deployed release — PvP heatmap links removed from location maps

Status: deployed to Dalen `main` in `ec25e4423eb85b5f20a4b77ac83fa0617aeb9611` (`Remove PvP heatmap links from location maps`). GitHub Actions Build and Deploy run [46224342760](https://github.com/dalen/killboard/actions/runs/46224342760) succeeded.

- Removed the PvP kill-heatmap link from Creature and quest-giver location panels. The creature spawn map, quest-giver map, zone labels and location markers remain.
- `npm test` and `git diff --check` passed. Fresh production checks confirmed both pages retain their maps and markers, have zero links to `/zone_heatmap/`, and no JavaScript errors. The expanded Quest Givers panel showed Cuthbert's Nordland map.
- The 29 untracked textures, Gear Preview, and partial `InstanceRun.tsx` work were excluded and untouched.

---

# Previous deployed release — concise Equipment set labels

Status: deployed to Dalen `main` in `ab30f8fce13769521487b05422db2e2c0c2436d0` (`fix: shorten armor set comparison labels`). GitHub Actions Build and Deploy run [46223104187](https://github.com/dalen/killboard/actions/runs/46223104187) succeeded.

- Equipment set selectors now show concise set names such as Carnage, Hunter, Protector, Braggart and Decimator, retaining level and renown requirements. The previous formatter only handled Firecaller-pattern names, leaving High Mage variants long.
- `npm test` and `git diff --check` passed on the exact release candidate. Existing Sass deprecations, Oxlint warnings, and bundle-size notices remain.
- Local headless Playwright verified populated Bright Wizard set comparison and short option labels at desktop, tablet and phone widths, with selected sets and URL state preserved, no page errors and no overflow.
- Production headless Playwright verified the selected Carnage/Hunter sets and all 35 available Archmage options. The dropdown contained no remaining `High Mage` or `Firecaller` labels. The page had no client errors or overflow at desktop, tablet or phone widths. The first check received a cached older index; a cache-busted rerun loaded the deployed hashed bundle and confirmed the correction.
- No Dressing Room functionality, partial `InstanceRun.tsx` work or untracked texture files were staged or changed.

---

# Previous deployed release — Scenarios default to 25

Status: deployed to Dalen `main` in `c7d1934d1a5e64979a72459244681d315db9f82b` (`fix: default scenario listings to 25`). GitHub Actions Build and Deploy run [46221778323](https://github.com/dalen/killboard/actions/runs/46221778323) succeeded.

- The main Scenarios listing now requests 25 records by default instead of 10; character and guild scenario-list defaults are unchanged.
- Local headless Playwright confirmed 25 populated rows, a 25-item selector, preserved `tier=1`, no errors, and no horizontal overflow at desktop, tablet, and phone widths.
- Production headless Playwright confirmed 25 populated rows, a 25-item selector, preserved `tier=1`, no page errors, and no desktop overflow. As with other static-host deep routes, the initial document response is 404 before the SPA fallback hydrates and renders the live data.

Previous feature batch: scenario queue-group identification shipped in `6fac4c1a5458fe9fcd56b0817d6e484b642a0e07`; its workflow and production verification are recorded below.

## Included

- Scenario scoreboards now show verified queue-group IDs and recorded group sizes, mark solo players, identify quitters, and explain when older records lack group details.
- Generated GraphQL types include the production-verified group fields and bounded historical group-size filter. The small `ItemCompare.tsx` query refactor was needed for type generation.
- Updated `DALEN_API_REQUESTS.md` and `CONTINUOUS_IMPROVEMENT.md` with the verified capability, limitations, and remaining queue.

## Verification

- The exact candidate passed `npm test` and `git diff --check`. The full test command exits successfully with existing repository-wide Oxlint warnings, Sass deprecations, and bundle-size notices. Production dependency audit remains clean; the documented development-only `minimatch` alert #175 is unchanged.
- Local headless Playwright checked a populated recent scenario at desktop, tablet, and phone widths, plus a legacy scenario with unavailable group data. Group and solo counts and the unavailable state matched the rendered records; no horizontal overflow or page errors occurred.
- Production headless Playwright checked the populated Reikland Factory scenario at desktop and phone widths. It displayed 4 grouped scoreboard labels, 8 Solo labels, and 1 Quitter marker, with no application errors or phone-width overflow. The static host returned HTTP 404 for the initial deep-route document request, then its existing SPA fallback hydrated the page and rendered live scenario data normally.
- No Dressing Room, partial `InstanceRun.tsx` work, or untracked texture files were staged or changed. The existing authorized Gear Preview baseline remains intact.
- Local branch `codex/equipment-phase2-main-release` and `origin/main` are synchronized at `6fac4c1a5458fe9fcd56b0817d6e484b642a0e07`.

## Next queue

Continue with the next actionable API-enabled feature from `CONTINUOUS_IMPROVEMENT.md`: advanced heatmap filters. Keep it as its own small batch and preserve the separate Gear Preview checkout and all excluded local work.

---

# Latest release — Equipment set comparison and mixed loadouts

Status: deployed to Dalen `main` in `31cec37b8834231313d5fbc12dd6c0e1c029ad23` (`feat: compare mixed equipment loadouts`). GitHub Actions Build and Deploy run [46216257627](https://github.com/dalen/killboard/actions/runs/46216257627) succeeded. Focused production verification passed. The Phase 2 feature commit is `5c4850d4c2419bb796fcd254579f7585e7e293f0`.

## Included

- Equipment Phase 2: career-specific armor-set discovery from bounded catalogue item IDs and current set membership; compact familiar set names sorted by minimum level; compare set pieces, rank/renown requirements, combined equipment statistics, numerical gains/losses, active numerical set thresholds, conditional effects, and catalogue/API coverage differences. Existing `/items` and `/item-compare` routes remain unchanged. Character profile identity tab displays `Armory` and retains `/character/:id/armory`.
- Equipment Phase 3a: URL-backed per-slot compatible piece selection across the two compared sets, including unequipped slots; recalculate combined statistics and active numerical set thresholds from each loadout; list conditional effects and disclose unequal slot coverage.
- Recent character Kills and Deaths: remove the redundant Order/Destruction word tags beside character names; keep career icons, character links, guild links and level/renown details.
- Gear Preview rollback record and permanent release rules; current deployed Gear Preview code, route, assets and dependencies are unchanged.

Phase 2 files: `AGENTS.md`, `CONTINUOUS_IMPROVEMENT.md`, `GEAR_PREVIEW_ROLLBACK.md`, `RELEASE_SUMMARY.md`, `src/components/character/CharacterArmory.tsx`, `src/components/global/WarhammerFormControls.tsx`, `src/components/kill/KillsListTable.tsx`, `src/components/item/EquipmentSets.tsx`, `src/components/item/EquipmentSets.scss`, `src/components/item/equipmentStats.ts`, `src/data/armorSetCatalogue.json`, `src/i18n/en/common.json`, `src/i18n/en/pages.json`, `src/pages/Items.tsx`, and `src/style.scss`. Phase 3a files: `CONTINUOUS_IMPROVEMENT.md`, `RELEASE_SUMMARY.md`, `src/components/item/EquipmentSets.scss`, `src/components/item/EquipmentSets.tsx`, and `src/i18n/en/pages.json`.

## Excluded and preserved

- Partial, unrelated `src/pages/InstanceRun.tsx` edits.
- The 29 separate untracked texture extracts. Do not stage, alter or delete them.
- Uncommitted Gear Preview work in the Emissaryx checkout. The already deployed preview is retained as the authorized baseline.
- No dependency changes or Gear Preview runtime changes.

## Verification

- Exact candidate `npm test` passed: TypeScript, production Vite build and type-aware Oxlint. Existing Sass deprecation, bundle-size and repository-wide Oxlint warnings remain; the command exits successfully.
- One headless Playwright instance selected populated Bright Wizard Carnage (level 5) and Hunter (level 8) sets, then verified URL-backed `setA`/`setB`, confirmed pieces, combined statistics, numerical differences and active set thresholds. Levels are sorted ascending. Desktop, tablet and phone screenshots are in `%TEMP%\equipment-sets-{desktop,tablet,phone}.png`; all three widths had no document overflow.
- The same rendered check confirmed the character Kills page on `/character/2986096` has populated rows, no redundant realm tags and no horizontal overflow at desktop, tablet or phone widths. Screenshots are in `%TEMP%\character-realm-labels-{desktop,tablet,phone}.png`.
- Browser console and page-error checks were clean. The browser closed in `finally`; only headless Playwright and the in-chat browser were used.
- `git diff --check` passed. `npm audit --omit=dev` passed with zero production vulnerabilities. Full `npm audit` still reports the documented moderate development-only minimatch alert #175; the suggested Codegen downgrade is a major change and was not applied.
- Production Equipment loaded 36 level-ordered choices. Headless Chromium selected Carnage and Hunter and confirmed URL state, six set pieces, eight combined-stat rows, and active set bonuses.
- Production `/character/2986096` showed 25 populated character Kills rows with no redundant realm tags. Both routes had no horizontal overflow at 1440×1000, 768×1024, and 390×844.
- Phase 3a production loaded Carnage (level 5) and Hunter (level 8), three confirmed items each, eight combined-stat rows and four active thresholds. Swapping the first loadout's body item to Hunter's Flamerobe persisted `loadoutA_BODY=2646`, changed displayed differences and correctly reduced active thresholds to three. Production had no page errors or desktop overflow; local desktop/tablet/phone checks passed. Screenshot: `%TEMP%\\equipment-phase3-production-swapped.png`.
- Direct deep routes rendered through the existing static-host SPA fallback. No missing asset, API, or application errors occurred; the browser closed after verification.
- The MYP source index differs from current membership for some sets; partial counts and mismatches are labelled in the comparison. This remains a known catalogue coverage limitation.

## Change totals

- Phase 2 feature commit `5c4850d`: 15 files, 1,242 insertions, 163 deletions.
- Phase 3a commit `31cec37`: 5 files, 157 insertions, 60 deletions.
- Included Equipment set discovery/comparison, shared gear-stat aggregation, concise character Kills/Deaths realm labels, rollback documentation, release rules, and the release/queue checkpoint.
- No dependencies or Gear Preview runtime files changed. The authorized Gear Preview remains in the deployed baseline. The unfinished `InstanceRun.tsx` edit and 29 untracked texture extracts remain excluded.

## Next queue

The next local batch uses production-verified scenario queue group fields in the scoreboard. It displays true scenario group IDs, observed group sizes and solo queue status; legacy data is marked unavailable. Desktop, tablet and phone rendered checks passed against a populated recent scenario, and a bounded 2025 data read confirmed the legacy null state. This batch is local and not deployed. The production/development schema comparison and queue decisions are documented in `DALEN_API_REQUESTS.md` and `CONTINUOUS_IMPROVEMENT.md`. Preserve partial `src/pages/InstanceRun.tsx`, all untracked texture files and separate Gear Preview development.
---

# Latest deployed batch — shared debounced search

Status: deployed to Dalen's `main` in `2c76841e4e4a1544293a7e34dde93f9b139d9006` (`feat: debounce shared search`). GitHub Actions Build and Deploy run [46097367467](https://github.com/dalen/killboard/actions/runs/46097367467) succeeded.

## Scope

- Updated the shared search box so typed searches apply after 300ms, while Enter applies immediately. Search terms are URL-encoded.
- Kept the character and guild search fields mounted while results load, and restored keyboard focus when a homepage search navigates to its results route. Character search continues to query characters only.
- Creature name filtering now uses the same debounce while preserving its URL parameter. The character result count uses concise player-facing wording.
- No dependency or asset changes. The separate Dressing Room remains excluded; all 29 untracked `public/gear-preview/ui/` texture extracts remain untouched and excluded.

## Verification

- `npm test` passed (TypeScript, production Vite build and type-aware Oxlint); existing Sass deprecation, bundle-size and repository lint warnings remain. `git diff --check` passed.
- One headless Playwright instance verified the 300ms delay, retained focus, populated character search (`Mrak`, 115 substring matches), populated guild search (`Kingsmen`), Creature URL-filter synchronization, and browser back/forward behavior. Populated character results rendered without horizontal overflow at 1440×900, 768×1024 and 390×844. Screenshots: `%TEMP%\killboard-search-{desktop,tablet,phone}.png`.
- Production headless Chromium verified homepage debounce and focus transfer, populated Mrak character and Kingsmen guild results, browser back/forward, Creature URL-filter synchronization, and populated character search at 1440, 768 and 390px without horizontal overflow or page errors.
- The browser closed in `finally`; no personal desktop browser was used. The in-chat browser is unavailable in this session.

## Release state

The deployment contains four application/localization files plus these two checkpoint documents. Commit `2c76841` is on `origin/main`; the 29 untracked texture extracts remain preserved and excluded, and the Dressing Room remains excluded.

---

# Latest deployed batch — Live Event Calendar and Database menu

Status: deployed in commit `2b69023ea10b2de85755d980040bd4139d0388f7`; Build and Deploy run [46095228779](https://github.com/dalen/killboard/actions/runs/46095228779) succeeded. The calendar was introduced in `f41d9b7c574106ef7e7eeca9a5d3c29b0de122da`; copy refinement followed in `be034945f837d742b05cabbe0f576e756fd019a9`.

## Candidate scope

- Added `/events` using the existing Warhammer framed panel, Altdorf time formatter and Database navigation menu. The view shows active and upcoming events with local and server start/end times and a concise count. Error and empty states use plain player-facing wording.
- Alphabetized the Database menu and added the player-facing content standard to `AGENTS.md`; future copy should avoid developer-facing terms and redundant explanations.
- No dependency changes, new MYP assets or Dressing Room functionality are included. The 29 untracked `public/gear-preview/ui/` texture extracts remain excluded and preserved.
- Deployed source changes: `src/App.tsx`, `src/components/global/MainNav.tsx`, `src/i18n/en/pages.json`, `src/pages/Events.tsx`, and `src/pages/Events.scss`. Checkpoint documentation changes are in `CONTINUOUS_IMPROVEMENT.md` and this file.

## Verification

- `npm test` passed: TypeScript, Vite production build and type-aware Oxlint. Existing Sass deprecation and repository lint warnings remain; there were no errors.
- `git diff --check` passed.
- Production headless Chromium checks at 1440, 768 and 390px confirmed the alphabetical menu, 8 populated event rows, player-facing count, no horizontal overflow and no page errors. A cache-busted rerun was needed after one request returned a stale menu response. A simulated event-data failure showed a friendly retry message without exposing raw error details. Screenshot: `%TEMP%\\event-calendar-production-menu.png`.
- After a later user screenshot showed a fetch error, a targeted production recheck on 2026-11-27 loaded all 8 events with no failed requests or page errors; the reported failure did not reproduce.
- The known Playwright configuration was reused with one browser and sequential viewport checks; the browser closed in `finally`. The in-chat browser is unavailable in this chat, so no personal desktop browser was opened or controlled.

## Release state

The user-approved calendar and menu follow-up is deployed and production-verified. The 29 untracked `public/gear-preview/ui/` texture extracts remain excluded and untouched; no Dressing Room functionality or dependencies were included. Resume the queue with shared debounced search as a separate small batch.

---

# Latest deployed batch — Armory tooltips and Skirmish filters

Status: deployed after explicit approval in commit `8d0988dfbb1962477305a738d759abef90b834de` (`feat: refine Armory tooltips and skirmish filters`). GitHub Actions Build and Deploy run [46092546941](https://github.com/dalen/killboard/actions/runs/46092546941) succeeded.

## Candidate scope

- Armory equipment tooltips: 312px maximum width (304px at a 320px viewport), 68vh height cap, opaque black background, tighter readable spacing, viewport-clamped placement and no redundant native slot `title`. The shared authentic chain scrollbar appears when content overflows; in a constrained 320×568 headless render, the tooltip was 304×386px, content scrollHeight was 473px versus a 374px client area, the actual chain track/thumb textures rendered, and wheel scrolling moved the content 98px. Tooltip edges stayed within the viewport and the native scrollbar was hidden. Desktop and phone screenshots were captured in `%TEMP%`.
- Skirmish filters: replaced the generic controls with existing Warhammer filter/select components while retaining query behavior and URL state. On populated Mrak (#3207915), `type=rvr&minPlayers=12` returned 19 rows; selection updated the URL, browser back/forward restored the prior states, and refresh restored the selected labels and parameters. At desktop 1440×900, tablet 768×1024 and phone 390×844, all 19 records remained visible and document width matched viewport width; no client errors occurred.
- Guild Members production verification: Goblin Workers Union (#3936) rendered 470/470 members, 12 career composition entries and 25 table rows at 1440, 768 and 390px with no horizontal overflow or client errors. Career selection wrote `career=CHOSEN`; clearing returned to the base URL. This code is already deployed and is not a source change in this candidate.
- `AGENTS.md` records the known-working Windows Playwright import, browser binary and launch arguments for reuse after context compaction.
- No dependencies or production assets change in this candidate. The 29 untracked `public/gear-preview/ui/` texture extracts are preserved and excluded. The separate Gear Preview/Dressing Room remains excluded.

## Final checks

- `npm test` passed: TypeScript, production Vite build and type-aware Oxlint. Existing Sass deprecation notices, existing lint warnings and the large-bundle warning remain.
- `npm audit` still reports three Moderate development/transitive records for minimatch alert #175 through GraphQL Codegen. The suggested forced Codegen change is breaking; no override or forced dependency change was made. `npm audit --omit=dev` passed with zero production vulnerabilities.
- `git diff --check` passed. Production Playwright verification rendered the deployed Armory tooltip at 320×568 with visible chain textures and confirmed all seven scrollbar texture/arrow assets returned HTTP 200. The deployed Skirmish route rendered 19 populated filtered rows at 1440, 768 and 390px, with no page errors or horizontal overflow. Direct route document requests return HTTP 404 before the existing SPA fallback hydrates the app; the populated page works normally after hydration.
- Headless screenshots and checks used the existing Playwright installation and one browser at a time; every script closes the browser in `finally`. No personal desktop browser was used. The in-chat browser is unavailable in this session.

## Release state

The approved six-file source/documentation batch is committed and deployed. The current local branch `codex/database-page-fixes` and `origin/main` are synchronized at `8d0988dfbb1962477305a738d759abef90b834de`. Exactly 29 untracked texture extracts remain untouched and excluded. The local Vite server remains available on port 3002. Resume the next queue item, the assessed compact live-event calendar, as a separate small batch.

---

# Latest deployed release checkpoint — Guild Members

Status: `ca8f8e77a68587dbd84ead3165a22321a8b7c316` (`feat: style guild member roster with Warhammer controls`) is deployed to Dalen's `main`. GitHub Actions Build and Deploy run [46089078017](https://github.com/dalen/killboard/actions/runs/46089078017) succeeded. Production Guild Members verification is recorded in the candidate section above. The 29 untracked texture extracts remain local and preserved.

---

# Previous deployed release checkpoint — Kills section

Status: deployed to Dalen's `main` in `3199ad7348fd3d52909a47bb36e1846a039a6b37`; GitHub Actions Build and Deploy run [46084829887](https://github.com/dalen/killboard/actions/runs/46084829887) succeeded. The shared Scenarios form controls and approved button fix are already deployed in `0a0b452d2c3198bb2a5611deb1ef8d7f77a535f1` and are not being retested here. This approval applied only to this batch.

## Included in the deployed batch

- Shared Warhammer tabs across Kills, Recent Activity and Zone Comparison; compact filters and framed panels reuse approved components.
- Kills: reduced activity chart, compact career selector, thousands-formatted totals, realm-aware table entries and phone cards.
- Recent Activity: compact combat log with the approved heading typography and Details buttons, narrower Activity Type column, accessible activity and killer/victim career icons, clear selected counter state, deduplicated skirmish location, and consistent panel padding.
- Zone Comparison: zone labels without internal IDs, existing map thumbnails, common-scale themed bars, formatted combined/difference values and preserved API-backed date coverage and heatmap links.

## Verification and production state

- `npm test` passed on this source batch (TypeScript, production Vite build and Oxlint); existing Sass deprecation, generated-code lint and large-bundle notices remain. `git diff --check` passed.
- Local populated headless Playwright checks at 1440, 768 and 390px verified all three routes and shared tabs, responsive widths, Activity's 10-per-type display and 30 combined rows, 20 career icons, 30 compact Details actions, counter URL state across refresh/back/forward, Kills phone cards, populated Zone Comparison values, and no page errors or horizontal overflow.
- Production headless Playwright then checked all three live routes sequentially at 1440px. Kills showed 10 rows; Activity showed 30 rows and current counters; Zone Comparison showed Ekrund 1,635 and Kadrin Valley 1,784 (combined 3,419, difference 149, 9%). Each route showed the three shared tabs with the correct active state; there were no client errors or horizontal overflow. GitHub Pages returns HTTP 404 for direct routes before the existing SPA fallback hydrates the app and renders live data.
- Recent Activity desktop rows measure about 50px. The in-chat browser was unavailable in this chat after reset; required rendered checks were completed with headless Playwright without opening the personal desktop browser.
- No dependency files changed in this batch. The separate Gear Preview/Dressing Room remains excluded and untouched; the untracked `public/gear-preview/ui/` crop files remain excluded from any release staging.
- Next batch checkpoint: Guild Members Warhammer styling for Goblin Workers Union (#3936) is complete and verified locally. It is not committed or deployed and needs its own release approval. The live-event calendar assessment is queued as a separate batch after that release.

## Next queue assessment — Live event calendar

The current schema exposes `Query.events` without arguments and returns the common Event fields. A live read returned 8 events, 5 upcoming. The query works without selecting the historical problematic LiveEvent `id`. Recommendation: build a compact upcoming schedule with event types and server/local times, linked from the existing Database menu. The API offers no pagination, so display a coverage caveat if the response grows. Assessment only; no calendar code is included in the Guild Members batch.

---

# Previous follow-up release — shared Warhammer controls

Status: release candidate verified locally; approved for push and deployment. Previous production release and its evidence are preserved below. No dependency files changed in this follow-up.

## Included

- Shared Warhammer form controls, starting with Scenarios: authentic MYP combobox fields/arrows and menus, text/date entries, checkboxes/radios, and compact filter framing. Custom dates appear only for Custom range; Apply remains on the desktop filter row. Filtering and URL state are retained.
- Shared action-button rendering uses one complete MYP state image with the original fixed end caps and scalable center. The user visually approved the button design.
- Shared scroll pane focusability adjustment needed by the accessible filter menu.
- Updated AGENTS.md permanent MYP compositing and design-acceptance rules; updated the continuous-improvement queue.
- New production assets are isolated to public/images/warhammer/controls/.

## Explicitly excluded

- Separate Gear Preview / Dressing Room route, renderer, models, textures, features and dependencies. No experimental route or application code is part of this follow-up.
- Untracked `public/gear-preview/ui/` extraction/crop files are excluded from staging. The existing Armory's already approved shared UI assets are untouched.
- No dependency upgrades or package-lock changes.

## Verification

- `npm test` passed: TypeScript, production build and type-aware Oxlint. Existing Sass deprecation, generated-file lint and bundle-size warnings remain.
- `npm audit` reports the previously documented three Moderate development/transitive records for minimatch alert #175; the safe path remains deferred because the proposed forced Codegen downgrade is breaking. No override or forced upgrade was introduced. `npm audit --omit=dev` reports zero vulnerabilities.
- `git diff --check` passed; all ten new Warhammer control assets appear in the production build with matching filename case.
- Headless Playwright verified populated Mrak Scenarios (114 matches), custom date bounds, URL-backed type/tier filters, keyboard selection, compact expanded menu, and preset/custom date visibility. The guild Premade Only checkbox adds/removes its URL parameter. Desktop 1440x1000, tablet 768x1024 and phone 390x844 layouts show no horizontal overflow; the phone option menu fits its viewport.
- The user has accepted the action-button design. The earlier Armory scrollbar interaction is user-confirmed and was not modified by this batch.

## Deployment

Deployed to Dalen's `main` as `0a0b452d2c3198bb2a5611deb1ef8d7f77a535f1`. GitHub Actions Build and Deploy run [46080764607](https://github.com/dalen/killboard/actions/runs/46080764607) succeeded. Production headless verification loaded the deployed bundle and 114 populated Mrak matches, confirmed preset dates hidden/custom dates revealed, no page errors, and no horizontal overflow at desktop (1440px), tablet (768px) or phone (390px). The production SPA fallback returns HTTP 404 for a direct route document request while the app hydrates and works normally; record this existing hosting behavior as a routing caveat, not an application failure.

---

# Current release — deployed

Status: deployed to Dalen's `main` after explicit approval on 2026-11-27. Application release commit: `c60f0b14bef6cd8235d44341e0604c6cf169e3d9` (`feat: release compact Warhammer profile and Armory updates`). GitHub Actions Build and Deploy run [46076658075](https://github.com/dalen/killboard/actions/runs/46076658075) completed successfully with the expected head SHA. A documentation-only follow-up records completed production verification and release status.

## Candidate contents

### Included — Killboard and shared Warhammer UI

- Shared compact character identity and framed tab navigation across Kills, Scenarios, Skirmishes and Armory; complete MYP tab-state textures eliminate the black seams at 75%, 80%, 100%, 125%, 150%, 175% and 200% browser zoom.
- Compact guild identity and framed tabs; Kingsmen overview, kills, members, scenarios and skirmishes show populated data. Header alignment remains stable, the emblem stays anchored while the description expands, and desktop/tablet/phone layouts have no horizontal overflow.
- Expanded full-width Armory paper doll with authentic empty-slot art, rarity-colored item names, bounded equipment tooltips and reusable MYP chain scrolling. The visible scrollbar was captured at top/middle/bottom; the user confirms its Armory interaction works.
- Shared MYP action buttons, including complete normal, hover, pressed and disabled artwork; compact table actions and Browse Guilds fit their labels.
- Equipment Compare improvements, API-backed Players result count, character-only search and 25-row defaults for the relevant character lists and Recent Kills.
- Item-to-creature/quest related links and Warhammer scroll panes for long item relation lists.
- Approved compatible `react-i18next` 17.0.16 and Prettier 3.9.10 updates, with `package-lock.json` refreshed against this codebase.
- Localization fixes, render-key warning fixes, `AGENTS.md` release workflow rules and updated queue/security documentation.

### Explicitly excluded — separate Gear Preview / Dressing Room feature

- The separate checkout is `C:\Users\Trevor\.codex\worktrees\gear-preview-emissaryx\killboard-emissaryx` (HEAD `a23660cc5d761563ab87a446632703328cb0b8f7`); this candidate checkout is `C:\Users\Trevor\Documents\Codex\2026-11-24\killboard\work\dalen-killboard-release` on `codex/database-page-fixes`.
- Excluded are its `/character/:id/gear-preview` route and navigation/tab entry, 3D renderer and models, Gear Preview components/materials/dyes, model assets, and `three`, `@react-three/fiber` and `@react-three/drei` dependencies. These changes remain in the separate checkout untouched.
- The only `public/gear-preview/` content staged for this release is 49 PNG UI assets referenced by the existing Killboard Armory, authentic window/tab/button/chain artwork, and empty equipment slots. They are shared UI resources, not character-model assets. The 29 unreferenced MYP extraction/crop files remain unstaged and local. The production build contains no Gear Preview route or feature component, and this candidate adds no Gear Preview dependencies.
- Some files also changed in both checkouts (`Character.tsx`, `CharacterItemPopup.tsx`, `enums.json`, package manifests/lockfiles and the asset directory). The candidate contains only its own profile/Armory/tooltip/translation changes and two approved dependency updates; no route, renderer or 3D dependency was copied over. Keep the other checkout's implementation intact.

## Release verification

- `npm test`: passed on the exact candidate after the final render-key fix (TypeScript, production Vite build and type-aware Oxlint). Existing Sass deprecation, generated-type/lint warning and large-chunk notices remain.
- `npm audit`: three Moderate records, all the same development-only `minimatch` #175 advisory. The dependency path is Codegen → `graphql-config` → `minimatch`; npm's suggested fix is a breaking Codegen downgrade. No override or forced change was made.
- `npm audit --omit=dev`: passed, zero production vulnerabilities.
- `git diff --check`: passed. Asset filename/path casing and build-copy checks passed for the Killboard's shared UI assets. No unfinished Dressing Room route or renderer was found in this candidate's source/build.
- Populated routes were checked with headless Playwright: character Kills, Scenarios, Skirmishes and Armory; all five Kingsmen guild tabs; Players, Recent Kills, Browse Guilds, Item Compare and related item pages. Guild/character responsive checks covered desktop, tablet and phone. Character and guild tab artwork also passed the actual zoom levels listed above. There were no application page errors or horizontal overflows.
- Gear bonus values were independently recomputed from the live Armory GraphQL result by summing equipped-item stats, talismans and active ItemStat set bonuses. The computed values matched every displayed stat. `Critical Damage Taken Reduction` is translated.
- The local Vite server remains available on port 3002. No authenticated or personal desktop browser was used.

## Production deployment verification

- GitHub Actions run 46076658075 completed with `conclusion: success`; deployed SHA matches `c60f0b14bef6cd8235d44341e0604c6cf169e3d9`.
- Headless Chromium verified populated live character Kills (50 rows), Scenarios (25), Skirmishes (25), and Armory (23 equipment slots); all five Kingsmen guild tabs loaded, including Kills (20), Scenarios (15) and Skirmishes (15). Tablet and phone passes confirmed the requested tabs and populated records with no horizontal overflow. No application page errors or failed shared UI asset requests were reported.
- The initial broad route sweep observed `/guild-register` during a transient GraphQL error and `/search/Emissary` before results settled. A focused retry waited for live data: Guild Register rendered 25 populated guild rows, and Players search rendered 8 matching characters returned by the API. Both completed without browser errors.
- PR #1081 (`react-i18next` 17.0.16) and #1077 (Prettier 3.9.10) were incorporated in the release, passed candidate verification, and were closed with explanatory comments after deployment verification. Alert #175 remains documented development-only maintenance.

## Release size and repository state

- 91 release files: 36 modified tracked files and 55 new files (49 referenced PNG UI assets and 6 source/style files). The 29 unreferenced PNGs are preserved locally and excluded from the release.
- Text changes: 2,440 insertions and 537 deletions; binary asset bytes are excluded from line counts.
- At application deployment, local `codex/database-page-fixes` and `origin/main` both resolved to `c60f0b14bef6cd8235d44341e0604c6cf169e3d9` (0 ahead / 0 behind). The 29 unreferenced extracted/cropped PNGs remain untracked and preserved locally; they were not included or staged. A documentation-only follow-up records this release verification.
- Known maintenance item: development-only Moderate Dependabot alert #175. The site-wide Warhammer filters/forms work remains deferred to the next batch. Other pending independent queue items and API-specific blockers remain listed in `CONTINUOUS_IMPROVEMENT.md`.

## Next batch

The site-wide Warhammer filter/form redesign is the next feature batch, starting from Scenarios. It is not part of this deployed release. Keep future changes local until a new release approval. The separate Gear Preview checkout and experimental feature remain excluded and untouched.

---

# Previously deployed release review summary

Status: released to `main` on 2026-11-27 after explicit user approval. Release commit: `986dcef96ca8977a1602b88597602f5d15c3af66`. GitHub Pages deployment succeeded in [run 45933054161](https://github.com/dalen/killboard/actions/runs/45933054161).

## Track A — dependency security

### Current Dependabot reconciliation (2026-11-27)

- GitHub Dependabot has reconciled the deployed updates: open alerts fell from 38 to 1. Alert #175 is the remaining Moderate, Development, Transitive `minimatch` globparts-amplification denial-of-service alert.
- `npm explain minimatch` confirms `@graphql-codegen/cli@7.4.6` → `graphql-config@5.1.8` → `minimatch@10.2.6`; `graphql-config` requires `^10.0.0`. Patched `minimatch` 11.0.1 is outside that range. npm's proposed Codegen 5.0.2 remedy is a major downgrade. No overrides or forced dependency changes were introduced.
- `npm audit --omit=dev` reports zero vulnerabilities. Reconciliation is complete; retain #175 as a maintenance item pending compatible upstream support or a separately tested Codegen migration.

- Scope: compatible dependency updates in `package-lock.json`; root `package.json` is unchanged.
- Reviewed baseline: 38 Dependabot alerts (1 critical, 19 high, 16 moderate, 2 low) across 18 package families. Critical/high findings and other safely patchable findings were resolved with in-range updates.
- Verification: `npm audit --omit=dev` reports zero findings. Alert #175 remains in the development-only `minimatch` path (`graphql-config@5.1.8` → Codegen); no unsafe override or major downgrade was applied. See `DEPENDABOT_REVIEW.md` for severity, exposure and follow-up.
- Historical note: GitHub temporarily continued to show 38 records open after the first deployment; after the later approved scenario release it reported one open alert. The latest Dependabot reconciliation confirms the 37 patched alerts are now closed and only #175 remains.
- This track does not include Phase II UI work.

## Track B — Phase II player-facing improvements

- Scope includes existing local creature/quest location heatmap links and the new `/zone-comparison` feature, with navigation from the existing Kills area and zone heatmaps.
- The comparison requests two selected zone counts in one bounded GraphQL operation using the same UTC window (24 hours, 7 days, or 30 days). It displays exact date coverage, recorded player-kill event counts, and links to each zone heatmap.
- Live sample reviewed: Ekrund (#6) and Praag (#105), last seven days. Their comparison totals matched the corresponding bounded zone heatmaps when queried. Counts represent recorded player-kill events, not unique players or faction strength.
- Limitation: public API does not expose canonical campaign-pairing membership or campaign outcomes. The page compares only the zones the player selects. It makes no campaign-result claim.
- Verification: in-chat browser showed populated data. Headless Playwright checked 1440×900, 768×1024, and 390×844; route navigation, URL-backed controls, date period changes, heatmap links, page errors and horizontal overflow. TypeScript, production Vite build, Oxlint, and `git diff --check` passed. Existing Sass deprecations, large bundle notice, and baseline lint warnings remain.
- Production verification: opened the existing Kills navigation, then Zone Comparison. The deployed page rendered the UTC coverage and populated counts (Ekrund 1,791; Praag 19,288 at verification time), plus both heatmap links and the campaign-data limitation.
- This track does not change the dependency finding disposition.

## Review disposition

Both tracks were included in the approved release. The local development server remains available on port 3002. Dependabot reconciliation is complete: only alert #175 remains, intentionally retained pending a compatible upstream dependency update or separately validated Codegen migration. No further release action is authorized by this summary.

# Released batch — Creature filters and vendor inventory

Status: deployed to Dalen's `main` at `0ad71f48c128226e69c7f05fc81c265211becb84`.

## Scope

- Replaced the Creature list’s generic search, realm, role and location controls with the shared Warhammer text field, selects and compact framed filter panel.
- Kept the controls mounted during loading so keyboard focus remains in the name field. Name filtering updates after 300 ms, Enter submits immediately, and all active filters remain in the URL.
- Added a local vendor item name filter explicitly scoped to the currently displayed page. Existing cursor pagination and full inventory counts remain unchanged; the component does not prefetch the entire inventory.
- Added a shared Warhammer career filter using each item's recorded career eligibility. Items with no recorded career restriction remain visible for every selected career.
- Corrected the Character navigation label from “Armory” to “Equipment” as a label-only follow-up; existing URLs and bookmarks are unchanged. This was requested for the prior shared-search release but was missed there, so it is not claimed as deployed.
- Framed the vendor inventory with the shared Warhammer window panel and reused `WarhammerScrollPane` for overflow.
- Deferred retired Instance Hub PR #1070 after finding its navigation duplicated existing routes and its long-range workflow was unbounded.
- No dependency or asset changes. All 29 untracked texture files remain untouched and excluded; the separate Dressing Room remains excluded.

## Verification

- `npm test` passed (TypeScript, production Vite build and type-aware Oxlint). Existing Sass deprecation, bundle-size and repository lint warnings remain. `git diff --check` passed.
- Local headless Playwright verified 50 populated Creature records; realm, role and location controls update URL filters; direct `?name=Imperator` returned two matching creatures; 300 ms debounce and Enter submission worked; focus remained in the search field during loading; browser Back restored the prior filter state. On Imperator Yran (#4), the Bright Wizard filter reduced the current vendor page from 25 entries to two eligible items; unrestricted War Crest prices remained visible. Desktop, tablet and phone layouts had no horizontal overflow.
- A populated vendor-inventory check used Imperator Yran (#4), with 96 total vendor items and 25 rows on the current page. Filtering “Ironmantle” reduced the displayed page to one row without changing the “Items 1–25 of 96” page range. The chain scrollbar rendered visibly when content overflowed (scrollHeight 1040px / clientHeight 540px), and its down arrow advanced the scroll position 40px.
- Creature list screenshots at desktop/tablet/phone: `%TEMP%\creatures-desktop.png`, `%TEMP%\creatures-tablet.png`, `%TEMP%\creatures-phone.png`. Vendor inventory screenshots: `%TEMP%\vendor-items-chain-overflow.png`, `%TEMP%\vendor-items-desktop.png`, `%TEMP%\vendor-items-tablet.png`, `%TEMP%\vendor-items-phone.png`.
- Document width matched 1440, 768 and 390px viewports on the populated vendor route; chain visibility and overflow detection remained enabled at each width. No page or console errors were observed. Each Playwright browser closed in `finally`; the personal desktop browser was not used. The local Creature list, vendor inventory and Mrak Equipment pages were also opened for interactive review in the in-chat browser.

## Release state

Build and Deploy run [46101783455](https://github.com/dalen/killboard/actions/runs/46101783455) completed successfully. Production verification confirmed the populated Creature filter controls at `/creatures`, career selection on Imperator Yran (#4) narrowed the current vendor page to the two Bright Wizard-compatible items while War Crest costs remained visible, and Mrak (#3207915) shows “Equipment” with the original `/armory` route intact. The pushed tree contains only the eight reviewed files listed in this batch. The incomplete Instance Run edit and all 29 untracked Gear Preview texture files were preserved and excluded. Local `HEAD` and `origin/main` are synchronized at the deployed commit.

The Equipment discovery and comparison hub is queued as a separate future feature; it is not part of this deployment.

## Current local candidates — 2026-11-29

- **KC-029 Storylines Reset Filters:** deployed to Dalen's `main` in `e373e3b5487de50d0f0fad50ced5d3e4c7a2c03f`; GitHub Actions Build and Deploy run [46308467502](https://github.com/dalen/killboard/actions/runs/46308467502) succeeded. Production populated verification passed: 9 default records, 2 Greenskin matches, immediate reset to all 9 and disabled state; desktop/tablet/phone layouts had no browser errors or failed requests.
- **KC-030/KC-031 Scenario reference and reusable Warhammer panel:** deployed in `aadd107c13448f631d8e802fce414586024719d6`; GitHub Actions Build and Deploy run [46309129143](https://github.com/dalen/killboard/actions/runs/46309129143) succeeded. Populated Garden of Morr production verification confirmed 10 rows, Order 40 / Destruction 115, 9 framed panels and desktop/tablet/phone layouts without page errors or failed requests. Direct deep-link navigation returns a static-host fallback 404 status while rendering the SPA route and data successfully. Local fractional-scale checks use viewport/device scale equivalents, not browser chrome zoom.
- **KC-032 first Scenarios list family batch:** deployed in `de3516f2cf0f6bbb843d2ddd1499e9dec30714ea`; GitHub Actions Build and Deploy run [46310127995](https://github.com/dalen/killboard/actions/runs/46310127995) succeeded. WarhammerPanel now frames the shared outcome summary and results/pagination on public, character and guild Scenario lists. Populated routes passed desktop/tablet/phone production checks with no overflow, page errors or failed requests; local tier URL/reset behavior and `npm test` passed. Remaining KC-032 route families stay queued as independent batches.
- **KC-032 Skirmish detail panels:** deployed in `4ea0fbef4d66b802e3257edc51628d551254582b`; Build and Deploy run [46311339386](https://github.com/dalen/killboard/actions/runs/46311339386) succeeded. Reused WarhammerPanel for the summary, top guilds, leaders, heatmap and scoreboard. Populated production match rendered 25 rows and 9 framed panels at desktop/tablet/phone widths with no page errors, failed requests or document overflow. Kills/Scoreboard navigation passed. A cache-busted in-app route was used after the initial deep-route load served a stale bundle. No unrelated route families are included.
- **KC-032 Instance Hub header/navigation:** deployed in `bd3bec80c81a467796ed1d0fa50842553f28a8a4`; Build and Deploy run [46312126154](https://github.com/dalen/killboard/actions/runs/46312126154) succeeded. Production Gunbad (#60) showed the shared framed title, all three tabs and 10 populated Runs rows. Runs/Characters/Leaderboards URL state and populated views passed at desktop/tablet/phone with no errors or overflow.
- **KC-076 Scenario group-size refinement:** deployed to Dalen's `main` in `b6c51405d59c4a89a0b9217425346e90323a69ce`; GitHub Actions Build and Deploy run [46314566729](https://github.com/dalen/killboard/actions/runs/46314566729) succeeded. Shared public, character and guild filters offer All groups, Solo (1), Duo (2), Small group (3–5), Full group (6) and Warband (7+). Production checks confirmed all options and URL/control synchronization on all three routes, with no page errors, failed requests or horizontal overflow at desktop/tablet/phone sizes. Local populated navigation, reset, keyboard, responsive and full npm pipeline checks passed. Older records with no group-size data remain under All groups and are excluded from size-specific results; legacy `groupSize=large` bookmarks retain their previous 6+ meaning. Current City Siege records show no 7+ group, which describes available data only.
- Keep `src/pages/RankedLeaderboard.tsx`, Gear Preview, its rollback procedure, and all 29 untracked texture files out of release staging.

## Released batch — Reset Filters for chapter rewards and creature vendor items

Status: deployed to Dalen's `main` at `cc6f3b8f92a1e91288ace70aae4819162df829ed` (base `e269054`). GitHub Actions Build and Deploy run [46295255431](https://github.com/dalen/killboard/actions/runs/46295255431) completed successfully.

- Chapter reward career filtering is URL-backed and Reset Filters clears only its career and cursor parameters, immediately restoring all careers and the first page while retaining item/route context.
- Creature vendor item name and career filters, cursor and page state are URL-backed. Reset Filters clears only those keys and returns to the unfiltered first page while preserving the current creature and unrelated query parameters.
- Both routes use the shared Warhammer Reset Filters control and disable it at their established defaults.
- The exact rebased candidate passed `npm test` and `git diff --check`. Existing Sass deprecations, bundle-size notice and repository lint warnings remain.
- Production verification on `/item/37964/chapters` showed the populated Black Orc chapter reward, URL-backed career selection and the expected reward-count change. Reset Filters restored All Careers immediately, removed only career/cursor parameters, and preserved the item route plus `foo=keep`. Desktop, tablet and phone widths (1440, 768 and 390px) had no horizontal overflow.
- Production verification on Thul the Overlord's vendor items (`/creature/5/vendorItems`) showed 96 items. An Iron search plus second-page state narrowed to one visible entry; Reset Filters immediately restored 25 rows on page 1, cleared search/career/cursor state and kept the creature route and `foo=keep`. The Bright Wizard filter showed two compatible entries and reset returned to the full page. No failed API requests or page exceptions occurred. Direct deep-route document responses used the site's existing SPA fallback (HTTP 404) while the application shell and populated client route rendered; this is unrelated to this batch.
- Production screenshots: `%TEMP%\chapters-prod-desktop-final.png`, `%TEMP%\chapters-prod-tablet-final.png`, `%TEMP%\chapters-prod-phone-final.png`, `%TEMP%\vendor-prod-desktop.png`, `%TEMP%\vendor-prod-tablet.png`, `%TEMP%\vendor-prod-phone.png`.
- Local `origin/main` is synchronized at the deployed feature commit. No Dressing Room textures or unrelated work were included.

## KC-032 Instance Hub header and KC-076 group-size refinement — 2026-11-29

- **Instance Hub:** deployed in `bd3bec80c81a467796ed1d0fa50842553f28a8a4`; Build and Deploy run [46312126154](https://github.com/dalen/killboard/actions/runs/46312126154) succeeded. Gunbad (#60) production showed the shared framed header, three tabs and 10 populated Runs rows. Runs/Characters/Leaderboards updated URL state and loaded populated content; desktop/tablet/phone checks had no page errors, failed requests or overflow.
- **KC-076 Scenario group-size refinement:** deployed in `b6c51405d59c4a89a0b9217425346e90323a69ce`; Build and Deploy run [46314566729](https://github.com/dalen/killboard/actions/runs/46314566729) passed. Production public, character and guild routes display all six group-size options and correctly synchronize Warband selection with URL state. All three routes loaded without browser errors; no horizontal overflow at desktop/tablet/phone sizes. Full local test and responsive evidence is recorded above.

## KC-032 Guild Feud results panel

- Deployed in `71b1c293a52b74c62d1788e1abbd31e51ba90599`; GitHub Actions Build and Deploy run [46315971484](https://github.com/dalen/killboard/actions/runs/46315971484) succeeded. The Guild Feud recent-kill list now uses the shared WarhammerPanel frame and heading. Goblin Workers Union (#3936) versus Kingsmen (#16) rendered 10 populated rows on desktop and 10 mobile cards. Production desktop/tablet/phone checks showed no page errors, failed requests or horizontal overflow; local period URL filtering, immediate Reset Filters, preserved query context, totals, links and pagination passed. `npm test` passed. Screenshots: `%TEMP%\guild-feud-panel-desktop.png`, `%TEMP%\guild-feud-panel-prod-desktop.png`, `%TEMP%\guild-feud-panel-prod-tablet.png`, `%TEMP%\guild-feud-panel-prod-phone-panel.png`.

## KC-032 Instance Encounter detail and count label — deployed 2026-11-30

- Reused the shared WarhammerPanel for the populated encounter title/summary and scoreboard; arranged summary metrics responsively and kept the existing scoreboard data and links intact.
- Changed the Instance Runs list count label to “Bosses killed,” matching its completed-kill count. The grouped detail page retains the accepted “Bosses recorded” 11/20 summary and continues to show recorded wipes while omitting bosses with no kill or attempt.
- Local populated browser checks passed at desktop/tablet/phone widths (1440/768/390px) on the Instance Encounter detail and Instance Runs list. No document overflow, page errors or failed requests. `npm test` and `git diff --check` passed. Screenshots are listed in `KILLBOARD_CORE_CHECKPOINT.md`.
- Deployed to `main` in `0f69d2952f55719b29b7321a5da6b437a68d9d27`; GitHub Actions Build and Deploy run [46333201524](https://github.com/dalen/killboard/actions/runs/46333201524) succeeded. Production Encounter detail `/instance-run/45c697cd-a8f2-4b17-b504-8c36bb59747c/774513` visibly rendered the framed Borzhar Rageborn summary and six populated scoreboard rows. The approved grouped-run boss display was not retested.

## KC-046 Custom Guild Feud date ranges — deployed 2026-11-30

- Added a Custom date range option to Guild Feud. Start/end dates are URL-backed, use local calendar boundaries and apply the same bounds to the directional totals and kill rows. Changing filters clears stale cursor/page parameters while retaining other URL context; Reset Filters immediately restores Last 30 days.
- Local populated verification on Goblin Workers Union (#3936) vs Kingsmen (#16) confirmed 25 rows, exact inclusive date selection (Nov 20–27), matching GraphQL bounds, pagination reset, URL state and reset behavior. Desktop/tablet/phone custom-range layouts passed with no overflow, browser errors or failed requests. `npm test` and `git diff --check` passed. Existing Sass deprecation, bundle-size and repository lint warnings remain nonblocking.
- Deployed in `a47b75d7dfe8a08ee51e1c1a5fbbca490b28329b`; GitHub Actions Build and Deploy run [46335196418](https://github.com/dalen/killboard/actions/runs/46335196418) succeeded. Production #3936 vs #16 for Nov 20–27 rendered 25 rows and directional totals 483 and 332 (difference 151). Reset restored Last 30 days. Production desktop/phone checks had no page errors or failed requests.
- Resume KC-047, advanced PvP heatmap filters.

# KC-073 Keep Instance Run summaries accurate under filters and grouping — 2026-11-29

Released as `ef21ee1db600fd20d30235aab40744801b11df67`; GitHub Actions Build and Deploy run `46350217163` succeeded. The Instance Runs list now labels completed encounters as “on this page.” The grouped detail query names its 50-record candidate limit, reads `totalCount`, and displays a note when the fetched family candidate set is truncated.

Local populated Gunbad checks for 2025-10-21 showed 10 filtered groups and the explicit page label at desktop/tablet/phone (1440/768/390px). A simulated response with more than 50 candidates displayed the truncation note at all three sizes. Production cache-disabled checks used bundle `index-EZMGw26E.js`; all viewports showed the page label and 10 groups without overflow, page errors or failed requests. The selected group had 16 total nearby family candidates and fetched all 16, so no truncation note was expected for that production sample. Filter criteria are applied by the server to the list page; grouping and completed-encounter counts are page-scoped, while detail attempt/status grouping is derived from selected runs and the bounded related-run lookup.

# KC-056 Pie Finder opportunity assessment — 2026-11-29

Assessment complete; no duplicate Killboard feature was warranted. The exact player task is finding Pie Week recipes by pie/effect search and the two ingredients a player has. The existing [Pie Finder](https://maartenson.net/ror_pie_finder.html) is populated with 45 recipes and supports effects, ingredient selection, sorting and copied filter links. Live page inspection confirmed it obtains current product information from the production WarEmu GraphQL API using bounded requests: `PieFinderOvens` fetches at most 50 oven records and one vendor sample each; `PieFinderProducts` fetches at most 50 products by their discovered IDs (45 returned) with abilities and buffs. Vendor `requiredItems` supplies ingredient pairs. The [RoR Wiki Pie Week guide](https://wiki.returnofreckoning.com/Pie_Week) documents the two-ingredient recipes and effects. This task is distinct from general Items/Equipment browsing and already has a dedicated working tool; adding another route would duplicate it.

## KC-046 Guild Feud custom-date query regression — fixed 2026-11-29

Guild Feud is discoverable from a guild profile's Overview → Rival Watch → Compare head-to-head. It is contextual rather than a main-navigation page. A production recheck exposed that the custom date range affected the directional summary counts, while the generic KillsList URL parser replaced the list query's explicit `time` variable with an empty filter.

`KillsList` now has an opt-in `preserveQueryTime` behavior used only by Guild Feud, so this page's list query retains the same custom bounds as the directional totals and other Kills pages keep their current filtering. Commit `e9895ce926257a70205d40ba24cf3599f687998f`; Build and Deploy run `46353730736` succeeded. Local `npm test` and `git diff --check` passed. Production Goblin Workers Union (#3936) vs Kingsmen (#16), Nov 20–27, sent identical bounds (`gte 2026-11-20T05:00:00.000Z`, `lt 2026-11-28T05:00:00.000Z`) to both queries and showed 25 in-range rows with directional counts 483/332 (difference 151). Desktop/tablet/phone (1440/768/390px) had no overflow, page errors, or failed requests.

## Queue reconciliation — 2026-11-29

The current workload has no standalone feature that can be responsibly implemented from existing requirements. KC-059 remains opportunity-gated until a concrete unmet player need is verified. KC-064–069, KC-072 and KC-075 are ongoing acceptance and release standards applied when actual work ships. The dependency report in `DALEN_API_REQUESTS.md` maps all 21 API / External Dependency requirements for Dalen; KC-060/061 depend on KC-043 aggregates and KC-074 depends on KC-039 source filtering.

## KC-078 Guild Feud discoverability and KC-079 guild About layout — deployed 2026-11-30

- Added a top-level Guild Feud navigation entry, Guilds-page shortcut and a paired-guild search launcher that opens the existing feud URL. No new comparison or data feature is introduced.
- Fixed the guild identity card selector conflict that squeezed the emblem/name when About expanded.
- Local populated browser verification selected Goblin Workers Union (#3936) and Kingsmen (#16) and generated /guild/3936/feud/16. Launcher and comparison route passed at desktop/tablet/phone (1440/768/390px) with no document overflow, page errors or failed requests. Expanded About stayed open with grid layout, 42px emblem and approximately 299px name area at 390px width.
- Local `npm test` and `git diff --check` passed. Existing Sass deprecations, bundle-size notice and repository lint warnings remain. Deployed to `main` in `023465bf580f60e38a3cb782f6086c4648f27d32`; Build and Deploy run [46358443451](https://github.com/dalen/killboard/actions/runs/46358443451) succeeded. Production navigation from `/guilds` opened Guild Feud; live search selected the intended guild pair and Compare head-to-head generated `/guild/3936/feud/16`. Six GraphQL requests returned HTTP 200. Expanded About stayed open with grid layout at 1440/768/390px, emblem widths 56/56/42px and a 299px phone name area; no page errors or document overflow. The Guilds SPA route rendered populated content despite the static host’s established 404 document status. Screenshots: `%TEMP%\guild-feud-discoverability-prod-desktop.png`, `%TEMP%\guild-feud-discoverability-prod-phone.png`.

## KC-078 Guild Feud navigation placement and KC-080 replace a comparison guild — deployed 2026-11-30

- User requested that Guild Feud live under Guilds rather than in the global header, and that either member of a current feud can be removed/replaced without losing the other selection.
- Local candidate removes the global Guild Feud nav item, retains the Guild Feud button on the Guilds page, adds Change guilds on feud results, preselects both guilds in the launcher and adds an explicit Remove guild action to each selected side. Selected guild IDs remain in query parameters, including partial selections.
- Local interaction from `/guild/16/feud/4542` reopened both guilds, removed #16 while preserving #4542, selected #3936, produced `/guild/3936/feud/4542`, and restored that pair on refresh. At 1440/768/390px there was no page overflow or page errors. `npm test` and `git diff --check` passed; existing Sass, bundle-size and repository lint warnings remain.
- Deployed to `main` in `367ca83188e0d225502743acff73f5a757562b02`; Build and Deploy [46362536443](https://github.com/dalen/killboard/actions/runs/46362536443) succeeded. Production confirms Guild Feud is absent from the global header and available on `/guilds`. The comparison page's Change guilds action prefilled both selections. Removing #16 retained #4542; selecting #3936 generated `/guild/3936/feud/4542`, and refresh retained the pair. The change action and launcher controls passed 1440/768/390px without overflow or page errors. Seven GraphQL responses returned HTTP 200; four in-flight calls were cancelled during SPA route transitions (`ERR_ABORTED`). Screenshots: `%TEMP%\guild-feud-replacement-prod-results-desktop.png`, `%TEMP%\guild-feud-replacement-prod-launcher-phone.png`.

## KC-081 Guild Feud heraldry alignment correction — deployed 2026-11-30

- Added align-items: start to .guild-profile-card.warhammer-identity-frame. Local populated Guild Feud Playwright verification with both About sections expanded confirmed both heraldry icons and guild titles share the top row at 1440/768/390px; no horizontal overflow or page errors. npm test passed in the release candidate: TypeScript, 44 Vitest tests, Vite build and oxlint; existing Sass, bundle-size and repository warnings remain.
- Merged in 098a182fbb38f895e867714ba620a47220d327c6; Build and Deploy run 46444305750 passed. Follow-up production verification used ordinary browser sessions with no manually supplied stylesheet or intercepted response. The published stylesheet `/assets/index-q48VlmuU.css` returned HTTP 200 at desktop/tablet/phone. Both expanded cards had aligned icon/title rows at 1440/768/390px, no overflow, page errors or failed requests; captures were visually inspected. The earlier stale CSS 404 is resolved for the verified production path. Screenshots: `%TEMP%\guild-feud-heraldry-normal-prod-desktop.png`, `%TEMP%\guild-feud-heraldry-normal-prod-tablet.png`, `%TEMP%\guild-feud-heraldry-normal-prod-phone.png`.
- Added `src/components/guild/GuildInfo.test.ts`, a focused stylesheet regression test for the scoped top alignment. Full release-candidate `npm test` result is recorded below.

- **Release gate:** `npm test` passed on 2026-11-30: TypeScript passed; 45 Vitest tests across 7 files passed; Vite production build passed; type-aware Oxlint completed with existing repository warnings. Build reports existing Sass deprecations and large JS chunk warnings. No tests were skipped or weakened.
- The requested top-three opponent guilds in the selected period are tracked separately as KC-082, an API / External Dependency. Production schema has guild/time kill filters but no grouped counterparty aggregate.
- Dalen’s appearance, item eligibility, heraldry, Chapter reward and Keep WebAPI updates are listed separately in DALEN_API_REQUESTS.md; production does not yet expose them, and the development WebAPI GraphQL schema could not be reached through configured tooling. Do not mark related requirements complete.

## Kills Activity chart precompute contract for Dalen — 2026-11-30

- Recorded the existing chart’s exact filter and aggregation contract in DALEN_API_REQUESTS.md under KC-043: hourly unique participants by Order/Destruction/total, UTC buckets, optional realm/career, up to 31 days, processed-hour lag; longer ranges show per-date peak hourly participants grouped client-side in display timezone.
- Solo-only and zone filters affect the results list, not the chart. The chart does not show raw kill totals and has no scenario/open-world filter. Timezone remains a client display/grouping choice. No chart code or UI was changed.

## Permanent testing and visual verification standards — 2026-11-30

- Incorporated Dalen's merged PRs #1084–#1092 into `AGENTS.md` and `CONTINUOUS_IMPROVEMENT.md`: preserve the current React/Router/dependency baseline, generated GraphQL types and zero-gap Warhammer tabs; use Vitest/Testing Library, retain tests, add focused regression coverage and run `npm test` before release. The script covers TypeScript, Vitest, Vite production build and type-aware Oxlint.
- Regression records are maintained in `REGRESSION_REGISTER.md`; these document reproducible defects and corrections without creating a parallel backlog. Historical Dependabot review language about the absent test suite was explicitly superseded.
- KC-081's normal production verification returned the published stylesheet with HTTP 200 at all three viewport sizes; no response interception or supplied stylesheets were used. This resolves the earlier 404 verification concern for the inspected route/session.
- Merged in PR [#1097](https://github.com/dalen/killboard/pull/1097) as `8252647e15a44c71aae736ef6d4bc3548e4669f9`; Build and Deploy run [46450984039](https://github.com/dalen/killboard/actions/runs/46450984039) succeeded. The merge contained only standards/recovery documentation and the KC-081 regression test; no Gear Preview files or player-facing UI changed.

## Kill Activity tooltip containment correction — deployed 2026-11-30

- Production verification of the Kill Activity testability release exposed a narrow-screen regression: the tooltip could extend below the activity panel into the kill results. The correction clamps measured tooltip geometry to the activity panel and removes the old translate-up placement heuristic. A React hook-order error found during the first local browser pass was fixed by placing the layout effect above loading/error early returns.
- Added pure geometry tests for in-range placement, bottom-edge clamping and top-edge clamping. Full `npm test` passed on the release candidate: TypeScript, 53 Vitest tests across 10 files, Vite build and type-aware Oxlint (exit 0). Existing Sass deprecations, bundle-size notice and repository lint warnings remain.
- Commit `f431a71afa50c0acd3251daa516f9c55464b9364` was pushed to Dalen `main`; Build and Deploy run [46467375593](https://github.com/dalen/killboard/actions/runs/46467375593) succeeded. The production HTML referenced `/assets/index-C_sjzk1o.js` and `/assets/index-BCG5mErN.css`; both returned HTTP 200 in a normal browser session with no supplied stylesheets or intercepted responses. The first immediate navigation still received the prior edge-cached bundle; a fresh route URL parameter loaded the new release assets. No application page errors or failed requests occurred on the fresh session.
- After interacting with the last chart point, tooltip geometry remained inside the Kill Activity panel at desktop 1440×960, tablet 768×1024 and phone 390×844. No horizontal overflow occurred. Current screenshots, captured from the normal production browser session with provenance: `%TEMP%\dev02-killactivity-tooltip-prod-desktop.png`, `%TEMP%\dev02-killactivity-tooltip-prod-tablet.png`, `%TEMP%\dev02-killactivity-tooltip-prod-phone.png`.
- The tooltip correction changes no workload acceptance criteria or completion count. Keep the four original Kill Activity helper/test files and this regression test in the separate release; do not touch Gear Preview.
- Documentation follow-up `80789e4` updated the recovery checkpoint and workload baseline and added the GitHub API issue reconciliation/drafts and permanent tracking standard. Its Build and Deploy run [46470045086](https://github.com/dalen/killboard/actions/runs/46470045086) succeeded; it changed no application code or workload status.
- Checkpoint alignment `dbcb89c` records the current main SHA and successful docs-only workflow [46470372568](https://github.com/dalen/killboard/actions/runs/46470372568); no application code or workload status changed.
- The held-scope count correction and current-main pointer are committed at `e83fd6b`; Build and Deploy [46471047699](https://github.com/dalen/killboard/actions/runs/46471047699) passed. These docs-only edits did not change application code or workload counts.

## DEV-02 assignment #16 — November 30 upstream integration baseline

- Read-only audit confirmed upstream PR #1088 `4dff1bd9380aa7f484583b78c21e801536935715` (React Router 8.5.3), #1089 `b6fa211cd3a89dc1ab2a659f8081e4a28dce642e` (generated GraphQL types), #1090 `c765dacfd2009336da9497dfb8ad7feac14f22f2` (Vitest/Testing Library), #1091 `de994288b279d5b84b10cbaf77416b0f5a0996c8` (daily peak-hour activity chart information) and #1092 `e5de01112b4addbf93b039c44f24b12e0bd88181` (zero-gap Warhammer tabs). React and React DOM are 19.3.1; Router is 8.5.3. Installed Node 24.19 satisfies Router's >=22.22 engine; CI uses Node 22.x and `npm ci`. Preserve these updates and generated types.
- The `npm test` release gate is TypeScript, Vitest, Vite production build and type-aware Oxlint. On the preserved local chart candidate, the full suite passed 50 tests across 9 files; focused tests cover peak-hour selection, display-date aggregation, accessible Order/Destruction/Total labels and supported query parameters. The tracked generated GraphQL output has no local diff.
- Current production browser evidence used normal stylesheet/network delivery at 1440×960, 768×1024 and 390×844 for character, guild, scenario, instance, equipment and kills tab families (2026-11-30 16:13:10–16:14:04 UTC). All rendered the SPA with zero tab gap, no document overflow, browser errors, failed requests or stylesheet/tab asset errors. Direct deep-route document requests returned the site's established HTTP 404 SPA fallback status; client routes and populated content still rendered. Desktop tab links navigated to expected routes. Captures/contact sheets and per-route manifest: `%TEMP%\dev02-issue16-profile-tabs\`.
- This verification did not merge, rebase, push, deploy, modify generated GraphQL files or touch DEV-03. The chart helper/test candidate was preserved at the #16 checkpoint and was later committed separately as `1633d21`; its independent release is recorded below. Existing Sass, bundle-size and Oxlint warnings remain non-blocking.
- Local candidate browser check: `/kills?period=last7d` rendered 16 populated daily peak-hour points with accessible Order/Destruction/Total values. Hovering a point displayed its date/hour, “Daily peak hour,” and all three realm/total values. Desktop 1440×960, tablet 768×1024 and phone 390×844 had no document overflow, page errors or failed requests. Screenshots: `%TEMP%\dev02-issue16-local-desktop.png`, `dev02-issue16-local-tablet.png`, `dev02-issue16-local-phone.png`, captured 2026-11-30 16:28:28–16:28:37 UTC; tooltip check completed successfully around 16:29 UTC. The temporary Vite server on port 3057 and Playwright browser were closed after verification. These local results do not imply deployment.

## Kill Activity testability release candidate — post-assignment #16 review

- Release decision: suitable as a separate, narrowly scoped testability/maintainability release after #16 closed. It extracts the existing daily peak-point selection into a pure helper and adds regression tests; player-facing behavior remains the same. It does not add chart filters or server API requirements.
- Source/test commit: `1633d21` (`test: cover Kill Activity peak-hour aggregation`), based on Dalen `origin/main` `7ab55e9`; deployment pending.
- Focused coverage verifies <=24-hour hourly behavior, >24-hour daily peak selection, preserving all values and timestamp from the chosen hour, display-timezone grouping and tie handling, chart accessibility labels, and that the chart query uses only its supported date/career/realm filters. The full pipeline and populated local browser/tooltip evidence are recorded above.
- The 22 existing API-dependent requirements were reconciled against the documented production capabilities without repeating schema checks: active-character series, item career/race restriction fields, career-usable item browsing, and known-object spawn coordinates are partial existing capabilities, not the complete contracts required by KC-037, KC-043/KC-060/KC-061 or KC-049. The seven newer Server additions remain merged upstream/awaiting verified deployment. No API workload status changes.
- The nine Outstanding entries remain eight cross-release standards plus opportunity-gated KC-059; review found no additional standalone feature. Canonical progress remains 50/81 (61.7%).

## Global search for newly deployed WebAPI entities — release candidate

- Production GraphQL search now exposes Zone, GameObject, Keep, BattlefieldObjective, PublicQuest, Instance, LandmarkMapPoint, WarcampMapPoint, WarJournalEntry, WarJournalStoryline and LiveEvent results. Representative populated records and schema findings are recorded in `DALEN_API_REQUESTS.md`; none completes an existing API-dependent workload requirement.
- Preserved Dalen PR [#1125](https://github.com/dalen/killboard/pull/1125), which already adds the new Instance, War Journal, map-point and LiveEvent routes/context and translated categories. This candidate adds the missing entity icons and a query workaround for production's broken `LiveEvent.id` resolver, tracked in [dalen/killboard#1126](https://github.com/dalen/killboard/issues/1126). Existing pages, search behavior and pagination remain in use.
- `npm run codegen` passed. Full `npm test` passed on the release candidate: TypeScript, 95 tests across 15 files, Vite production build and type-aware Oxlint. Existing Sass deprecations, bundle-size notice and repository lint warnings remain.
- Local Playwright verification passed on the populated `/search/Night%20of%20Murder` route at desktop 1440×960, tablet 768×1024 and phone 390×844. The “Live event” label, calendar icon, `/events` link and zero horizontal overflow were verified; `/search/Gunbad` linked the Instance “Gunbad” result to `/instance/60`. Screenshots: `%TEMP%\dev02-global-search-desktop.png`, `%TEMP%\dev02-global-search-tablet.png`, `%TEMP%\dev02-global-search-phone.png`. No unhandled page errors or failed requests were recorded. When item results were present, React logged `Accessing element.ref was removed in React 19`; the console location was Vite's wrapper and supplied no component stack. This message is recorded, not hidden or attributed to the new routes. The temporary Vite server and browser sessions were closed. Normal production viewport verification is still pending release.
- Workload completion remains 50/81; no requirement was marked complete by schema or search integration alone.

# Gear Preview requirement #30 set-cycle and appearance-persistence slice — released

Candidate branch `codex/gear-preview-set-cycle-rc-2026-11-30` is based on verified Dalen/Emissary main `01702ed303519b6fe5fdd1d0e9fec7b6266706a5`. It contains the isolated requirement #30 set-cycle and share-state restoration changes, the focused browser verifier, and permanent workflow/release-policy documentation. The NPC model loading candidate commit is excluded from this branch.

Focused headless verification on this exact branch passed with the mounted WarTool renderer at `http://127.0.0.1:4193`: Knight Sovereign armour set 4485→Braggart 6009→Sovereign, Braggart Body/Belt/Boots and cleared armour-slot restoration through the shared URL, and weapon-set forward/back. Four current armored/unarmored front/back screenshots were inspected. There were zero browser page errors. Optional face/beard texture 404s and existing React/Three/Sass warnings remain unrelated.

`npm test` passed on this branch: TypeScript, 18 Vitest files / 106 tests, Vite production build and type-aware Oxlint. Existing Sass deprecation, dependency-install, and lint warnings remain. `git diff --check` passed. The owner has granted standing authorization for routine verified workload changes, and authorized this candidate for immediate release. Commit `04fce78395be9e1620f7ea4f36ae4a4ea65bd50d` is on both Dalen and Emissaryx `main`. Dalen CI 46542123687 and Build and Deploy 46542124083 passed; Emissaryx CI 46542184775 and Build and Deploy 46542184758 passed. The deployed production route passed the focused browser verifier for set cycling and share-state restoration with zero page errors. This is a verified partial slice of #30; the full requirement remains In Development and is not counted complete.

---
