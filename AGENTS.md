# Killboard Project Instructions

## Browser verification

- Use headless Chromium and Playwright for routine automated browser verification. The user does not need to watch routine testing.
- Allow up to three project-owned headless browser verification sessions at once, each isolated to its own worktree, browser context/profile and development port. Keep viewport cases sequential inside each session and reduce concurrency if resource contention appears. Playwright scripts must close the browser in `finally`, including failed assertions and timeouts. Before terminating a Chrome for Testing process, confirm its executable, profile, parent and owning project; never terminate the user's Chrome or another development session.
- Do not force SwiftShader for visual checks by default. Inspect Chromium's GPU/WebGL capabilities and use hardware acceleration when available; if the environment requires software rendering, record that fact and preserve screenshot fidelity. Disable continuous character animation only for static captures where animation is not under test.
- When a task requires an authenticated route, first check whether an authorized browser session can be reused securely.
- If manual authentication is required, use the in-chat browser. Never launch, control, resize, or interfere with the user's desktop browser; if in-chat authentication is unavailable, explain that and continue independent work.
- Reuse authenticated sessions where supported to avoid repeatedly requesting login.
- Never expose credentials, authentication tokens, or session cookies in logs, source code, screenshots, or project documentation.
- Never commit browser authentication state to the repository.
- If authentication blocks one task, continue other independent tasks where practical. Treat authentication as a project-wide blocker only when it prevents all remaining work.
- Known working headless Playwright setup for this Windows checkout (verified 2026-11-27): from a `.cjs` script, load `chromium` with `require('C:/Users/Trevor/AppData/Local/npm-cache/_npx/e41f203b7505f1fb/node_modules/playwright-core')`; launch with `headless: true`, `executablePath: 'C:/Users/Trevor/AppData/Local/ms-playwright/chromium-1255/chrome-win64/chrome.exe'`, and `args: ['--enable-gpu', '--use-gl=angle']`. Reuse this exact setup instead of importing `playwright` from the project or searching other package directories. If the recorded path is no longer present, inspect recent successful Killboard scripts for the updated path before changing the setup.

## Player-facing feature review

- For newly implemented player-facing features, open each populated local route in the in-chat browser when it helps the user review and interact while development continues. Do not wait for approval between features unless a decision is required; apply visual feedback as steering and follow the current checkpoint.
- Keep the designated lead preview server available for user review. A specialist's temporary server must use its isolated worktree and port, then be closed immediately after verification. Never commit browser auth state or expose credentials.
- Never open, control, resize, or interfere with the user's personal desktop browser during development. Use the in-chat browser for interactive previews; if it is unavailable, use headless Playwright screenshots/checks and state that limitation.

## Single-lead development and worktree policy

- The lead agent is the sole developer for this project. Do not spawn or assign subagents unless the user explicitly approves delegation for that task.
- Use the configured primary development worktree consistently. Complete one feature at a time, including implementation, functional checks and rendered desktop/tablet/phone verification, before moving on.
- Create another worktree only when required to isolate a release candidate or prevent a demonstrated conflict. Before worktree changes, inventory paths, branches, commits, staged/modified/untracked files and owned processes. Never delete a worktree, discard or overwrite changes, reset, clean, force-push or perform destructive consolidation without the user's approval.
- Consolidate only reviewed compatible changes. Preserve uncertain, conflicting or unverified candidates in place and record their exact worktree and next action in the single recovery checkpoint.
- Reuse prior research and valid verification evidence. Do not repeat audits or tests when the intervening changes do not affect their scope.
- Use headless Chrome by default and the documented Playwright setup. Check actual functionality, console errors, failed requests and rendered screenshots where visual verification is required. Keep hardware-accelerated WebGL for 3D checks; close browser/context/server resources in `finally` immediately after verification.
- Do not terminate a process unless its executable, profile, parent and project ownership are confirmed. Do not interfere with the user's personal browser or another project session.
## Change verification

- Verify the rendered route and populated behavior; a passing build alone does not establish that a UI change works.
- Include phone and tablet viewport checks in the implementation task for responsive UI work.
- Follow the user's standing release authorization for routine small batches. A current instruction that explicitly withholds deployment authorization, a material scope change, or a safety blocker takes precedence.

## Automated testing and upstream baseline

- Use the repository's Vitest and Testing Library setup. Add focused unit tests for new logic and regression tests for reproducible defects; keep existing tests when changing their associated behavior. Never remove, weaken, skip or bypass tests to obtain a passing build.
- Run the complete `npm test` script before each release candidate and record its result in `RELEASE_SUMMARY.md` and the release verification record. It runs TypeScript, `vitest run`, the Vite production build and type-aware Oxlint.
- Add coverage where applicable for filter/reset behavior, date ranges and time calculations, pagination/sorting, Guild Feud calculations, equipment statistics/set bonuses, dungeon/instance classification, API response/missing-data handling, and navigation/URL persistence.
- Automated tests supplement rendered browser verification; they do not replace populated desktop, tablet and phone checks or normal-browser production verification when a release requires it.
- Preserve merged upstream PRs #1084–#1092, including zero spacing between Warhammer-style tabs, daily peak-hour chart information, Vitest/Testing Library, refreshed generated GraphQL types, React Router 8 and dependency updates. Do not restore older styling/dependencies or stale generated types while releasing unrelated work.

## Shared API request tracking

- Use the GitHub issue tracker in `dalen/killboard` as the shared source of truth for API requests, server dependencies, bugs and feature requests. Keep `DALEN_API_REQUESTS.md` as the internal technical specification/history and link each published request to its issue. Keep `KILLBOARD_CORE_MASTER_WORKLOAD.json` and the Command Center authoritative for DEV-02 requirement status, assignments and coordination; do not substitute one tracker for another.
- Before proposing an issue, reconcile the relevant workload/request against all existing open and closed GitHub issues and repository labels, then recheck production API support before publication when overlap is plausible. Link an existing issue when it already covers the same request; do not create duplicates, or edit/close another contributor's issue without authorization.
- Prepare concrete issue drafts and proposed labels for Trevor's approval before publishing an issue or creating labels. An explicit approval of a draft authorizes only that draft and its stated labels.
- Each API issue must state the player use case, minimum required data/fields, filters the existing or explicitly planned UI uses, bounded query/pagination or aggregation semantics where needed, and testable acceptance criteria. Keep public issue text contributor-focused; do not include internal agent coordination instructions, private assignment details or workload bookkeeping. Do not request speculative dimensions, redundant precomputation or server work the client can accurately and cheaply do.
- Distinguish implemented and production-verified fields, partial existing contracts, merged upstream changes awaiting deployment, development-only fields and unfulfilled requests. A merge or schema field alone does not complete a workload requirement; verify production behavior before integrating or updating status.
- Proposed label vocabulary: use existing `enhancement`/`bug` where appropriate; add `api-request` for API contract requests, `server-dependency` for upstream work, `awaiting-deployment` only after a linked server change is merged, and optional `gear-preview`/`campaign` domain labels. Do not repurpose the existing `dependencies` label, which is used for dependency-update work.

## Small, frequent releases

- Prepare a release after one substantial feature or two to three related smaller improvements.
- Reevaluate release readiness every 30–45 minutes of active implementation; do not accumulate hours of unrelated uncommitted work.
- Complete functional, visual, desktop, tablet and mobile verification as each feature is implemented.
- Maintain `RELEASE_SUMMARY.md` incrementally and keep a running inventory of verified changes and outstanding defects.
- Reuse valid verification evidence when later changes have not affected the tested behavior. Run the final required release pipeline against the exact release candidate.
- Keep major experimental features, including the Dressing Room, isolated in separate branches and checkouts. Do not let an unfinished feature indefinitely delay independently verified improvements; preserve unfinished work safely for a later release.
- For routine, small and verified Killboard batches within the active queue, commit, push to `main` and deploy without requesting another approval. Stop for approval if the user limits the release scope, a safety blocker appears, or the release materially expands beyond the authorized queue. After deployment, verify production and immediately resume the development queue.
- Aim for smaller, safer and faster releases, less repeated testing, lower context use and easier rollback.

## Player-facing design preference

- Aim for a site that is unmistakably a Return of Reckoning community project: roughly 70% authentic Warhammer visual identity and 30% modern web usability. Reuse the existing MYP catalogue, extracted art and approved shared controls before researching new assets. Never generate substitute fantasy artwork where suitable game art already exists.
- When a new shared visual treatment is needed, assign one owner to the shared components and have page specialists reuse them; coordinate file ownership to avoid competing dashboard or panel systems. Prefer extending existing components such as panels, headers, realm panels, stat lists, tables, badges and dividers.
- For the Scenario detail page, first prepare a populated visual reference using compact authentic match framing, Order/Destruction panels, aligned match-leader rows and a cohesive scoreboard. Show that reference in the in-chat browser for approval before broad rollout. Preserve accurate calculations and all existing functionality.
- Before accepting player-facing work, judge whether it feels like a considered Return of Reckoning project made by people who know the game, rather than a generic analytics dashboard with Warhammer colors. A design the user has approved and that passes its required functional and responsive checks is accepted; do not repeatedly redesign or retest it without evidence of a defect.

### Player-facing content standard

- Write descriptions and labels for players, not developers. Avoid implementation terms such as public API, GraphQL, endpoints, schema and query limitations in ordinary interface copy.
- Explain data coverage or limitations in concise plain language only when players need that context. Keep headings and explanatory text short; remove redundant introductions.
- Keep technical details in development documentation. Apply this standard to new features and existing player-facing text whenever that area is updated; do not initiate a separate site-wide copy rewrite unless requested.
- Keep the site unmistakably specific to Warhammer Online: Return of Reckoning and its community. Use natural player language and established game terms; avoid generic assistant-like copy, filler introductions, formulaic dashboard headings and interchangeable SaaS styling. Make each layout feel deliberate through authentic game artwork, the approved Warhammer controls, compact hierarchy and careful alignment. Do not add prose merely to make a page sound polished.

- Prioritize usable screen space. Keep character headers, navigation and decoration compact so they do not unnecessarily push primary content down the page.
- When recreating the original Warhammer interface, prioritize authentic MYP textures and UI definitions over approximations.
- Keep the homepage compact and data-focused. Do not add duplicate navigation sections, unnecessary introductions, or oversized low-value cards that push player data down the page.
- Put new features in a logical existing navigation item or dropdown. Do not add duplicate links or a second navigation menu when the top-level navigation or a feature's existing page already provides access.
- Treat “Explore the Killboard” homepage shortcuts as a rejected design; do not reintroduce them. Keep newly added routes accessible through the existing navigation hierarchy.
- For character Armory and dressing-room paper dolls, reuse the local game slot art in `public/gear-preview/ui/empty/` and `slot-frame.png`; do not substitute unrelated item icons for empty slots. Keep the equipment view narrow, show equipped item names in their rarity/set colors, and center the gear-stat panel between the slot columns.
- Use one shared horizontal character identity header on Kills, Scenarios, Skirmishes and Armory. Keep it about 70–90px high on desktop and responsive on smaller screens; preserve the character emblem, career icon, level, renown, and guild link. Keep the framed character tabs directly below it in the same position on every tab, and remove duplicate identity blocks inside Armory.
- Let character pages use their available width. Keep filters, cards, vertical margins and padding compact so identity/navigation do not push primary records down the page.
- Keep Armory item hover details anchored beside the hovered slot. Prefer the side with room, flip at viewport edges, and clamp position/size so the card stays visible; do not move it to a remote column solely to avoid covering the center.
- Keep equipment tooltip text and icons at their normal readable sizes. Let the tooltip use the available viewport height and a compact wider width, clamped to screen edges, so long item details fit without a scrollbar when possible. Keep the chain scroll control as a fallback only when content exceeds the full available viewport; do not scale text or icons down to fit.
- Use the reusable `WarhammerScrollPane` for the Armory stats panel and every scrollable equipment tooltip. Its visuals must use the exact `EA_ScrollBar_DefaultVerticalChain` slices from `E:\Warhammer Things\gitlab\Data\INTERFACE.MYP\interface\default\eatemplate_defaultwindowskin\textures\EA_Shared01_32b.dds`, as defined in `defaultskintextures.xml` and `source\defaultscrollbar.xml`: 22px chain gutter, 14px segmented thumb offset 5px, 5×20 nubs and 26px directional buttons with normal/hover/pressed states. Preserve wheel, drag, arrow, keyboard and touch scrolling; hide the custom control when content fits and hide the browser scrollbar. Avoid utility class names such as Bulma `is-hidden` for its visibility state because global `display:none` collapses geometry needed for overflow measurement. Compare rendered screenshots with the original MYP slices; an asset URL alone does not prove the chain is visible.
- Use the same MYP's `EA_Window_DefaultFrame` nine-slice for the Armory paper-doll and stats boxes, with the in-game black translucent fill. Draw only its frame edges; the atlas area inside the frame contains unrelated controls and must not be stretched into the panel. Prefer source game textures for other Armory box chrome over hand-drawn CSS borders.
- For site-wide action buttons, use `EA_Button_DefaultResizeable` and its normal/rollover/pressed/disabled states from `EA_Shared01_32b.dds`, mapped by `eatemplate_defaultwindowskin/textures/defaultskintextures.xml` and `source/defaultbutton.xml`. Preserve the original 27px left/right caps and 39px height; resize only the 76px center span as `HorizontalResizeImage` does. Never center/repeat the middle slice over the caps. `EA_Button_DefaultPregameResizeable` is a large pregame control and `EA_Button_Tab` is navigation chrome; neither replaces the standard action template. Keep table actions compact, retain semantic button/link behavior and visible keyboard focus, and do not style ordinary text links as buttons. Use the original dark inset, metal frame and gold text rather than generic gradients or flat fills. Before implementation, compare full native-size states and resized output against MYP sources; after implementation, visually inspect the rendered result.
- Prevent seams in all MYP controls at fractional browser zoom: reconstruct each interaction state into one complete, seamless PNG from the original atlas/template slices, then paint it as a single CSS `border-image` using the source's fixed cap/slice dimensions and resize behavior. This is the proven navigation-tab fix. Do not independently position neighboring background slices or layer separate pieces whose fractional rounding can reveal a black gap. Keep labels in their own foreground layer above the artwork. Inspect both source-state PNGs and rendered controls at 75%, 80%, 100%, 125%, 150%, 175% and 200% zoom; compilation and a 100% screenshot alone are not evidence of seam-free rendering.

## Site-wide Warhammer filters and form controls

- Inspect the actual INTERFACE.MYP Lua/XML templates and atlas coordinates before styling. Build shared controls for selects and menus, text/search fields, dates/calendars, checkboxes/radios and filter panels; preserve browser keyboard, focus, touch and semantic behavior.
- Use MYP artwork only where a matching game control exists. Style web-only controls such as calendar pickers in a complementary Warhammer treatment without claiming an authentic game asset. Keep filters compact, place Apply beside controls on desktop when it fits, and avoid showing custom date fields when a preset makes them redundant.
- Verify normal, hover, focus, expanded/selected and disabled states at desktop, tablet and phone widths. Compare rendered output with source atlases to catch seams, clipping and incorrect stretching.
- Once the user has visually approved a design and its required functional and responsive checks pass, consider it accepted. Do not repeatedly inspect, redesign or retest accepted visual work without new evidence of a defect.

## Filter reset standard

- Every new filterable page must include the shared Warhammer Reset Filters action. Disable it when filters are at their established defaults. Reset immediately, clear only that page's filter parameters, restore its established defaults and first page, and preserve route context and unrelated preferences such as the selected time zone. Keep the visible controls, results and URL synchronized. Audit existing filterable routes in small batches and retain correct reset implementations.

## Continuous improvement and handoff

- For continuing Killboard work, read `CONTINUOUS_IMPROVEMENT.md` and the original comparative audit ledger before acting. Treat user steering as additive unless the user explicitly cancels/replaces the goal. Checkpoint the active task and resume point before switching; after urgent interruptions, resume automatically.
- The current objective is Killboard Phase III, recorded in the current sections of `CONTINUOUS_IMPROVEMENT.md`. The original comparative audit is evidence and a source of opportunities, not the scope limit. Historical handoffs that paused work pending an API update are superseded; an individual API limitation never stops independent queue work.
- Maintain the task queue and audit ledger through interruptions and compaction. Progress summaries are checkpoints, not completion. Pause only when requested, when the goal is complete, or when only documented external blockers remain.
- Conserve context: rely on the persistent ledger, avoid repeating completed research or tests on unchanged code, inspect only relevant files, and continue independent work when one item is blocked. Keep progress updates concise.
- Every UI change includes populated desktop, phone, and tablet rendering in the implementation pass, plus a check that desktop behavior remains sound. A passing build alone is insufficient. Localize new strings using project conventions.
- Browser resource discipline is part of verification: run one project-owned browser session at a time, retain the designated lead preview server, and close each temporary browser session and server immediately after its evidence is captured. Keep in-chat interactive review on the lead-controlled queue.
- Maintain exactly one authoritative `KILLBOARD_CORE_MASTER_WORKLOAD.json` and one concise `KILLBOARD_CORE_CHECKPOINT.md` in the primary worktree. Keep durable requirement IDs, priorities, status, acceptance criteria, API dependencies, evidence and next action in the workload; use the checkpoint only for current branch/worktree state and the immediate resume point. Integrate only allowlisted workload summaries into the Command Center, and never infer completion without evidence.
- At a recovery handoff, update that checkpoint with the exact primary path/branch/HEAD and `origin/main` comparison, deployed application commit and latest successful workflow, workload counts, completed and remaining route families, next requirement, API blockers, preserved stashes/worktrees and uncommitted changes. Include one complete copyable replacement-session prompt there; do not create parallel checkpoint ledgers.
- Command Center reporting must not interrupt feature implementation. Let synchronization run automatically; do not repeatedly inspect, modify, test or visually verify the dashboard. Record synchronization or infrastructure failures for DEV-01 and continue feature work. Keep routine reporting and checkpoint administration to 60 seconds per milestone.
- Follow the user's standing release authorization: routine small, independently verified batches in the agreed Killboard queue may be committed, pushed and deployed without asking again. Do not deploy when the current task explicitly withholds deployment authorization, when scope changes materially, or when a safety blocker appears.
- Do not revisit completed or owner-approved functionality without a demonstrated regression. Do not repeat a documented blocker investigation unless new evidence appears; consult existing verification records before investigating, and do not repeat production checks that already establish the required behavior.
- Do not repeatedly reconcile workload records without a substantive status change. Prioritize closing actionable requirements; skip blocked requirements and continue to the next actionable item.
- At the start of each requirement, state its ID, title, objective and acceptance criteria. Keep the authoritative workload and Command Center synchronized with actual development progress without letting reporting interrupt implementation.
- Preserve Gear Preview and unrelated changes in other worktrees. Do not overwrite, discard or clean them up while completing an active requirement.

## Gear Preview release isolation and rollback

- Treat deployed `origin/main`, including the authorized Gear Preview developer preview, as the baseline. Do not remove, revert, disable, or modify that deployed preview unless explicitly requested.
- Keep new Gear Preview development in its dedicated checkout and branch. Gear Preview changes must use dedicated commits and must never share a commit with unrelated Killboard improvements.
- Maintain `GEAR_PREVIEW_ROLLBACK.md` whenever Gear Preview changes. Record deployed commits, pre-deployment base, preview-only code/assets/dependencies, and shared Killboard dependencies.
- Preserve backward compatibility for shared components. Before rollback, inspect current references and retain every component or asset used outside the preview. Keep existing character Armory, tooltip, Warhammer navigation, controls, frames and chain scrollbar functionality intact.
- Roll back with selective `git revert` commits in a new branch/worktree. Never use `git reset --hard` or force-push. Validate rollback feasibility in an isolated worktree; never test rollback by modifying `main`.
- Keep a documented route-level access-disable procedure available for urgent removal of preview access; do not disable the currently authorized preview without a request.

## Lessons Learned

Keep this cumulative record after associated work is complete. Add significant recurring failures and discoveries here, with an enforceable rule or regression test where appropriate. Consolidate only when no meaning is lost.

- **LL-001 — Infinite loading:** Unstable query variables can repeatedly trigger API requests. Stabilize rolling date boundaries and verify actual loading behavior.
- **LL-002 — Responsive verification:** Responsive CSS does not prove a page works on mobile or tablet. Test rendered layouts at representative viewport sizes.
- **LL-003 — Production asset delivery:** A deployment can succeed while a published stylesheet fails to load. Normal production browser verification must confirm successful asset delivery.
- **LL-004 — Artificial verification:** Injecting stylesheets or intercepting network responses cannot establish that normal production behavior works.
- **LL-005 — API authority:** Schema availability, merged server code and deployed API functionality are different states. Verify the actual endpoint.
- **LL-006 — DateTime coercion:** GraphQL date arguments must use the required ISO DateTime format rather than unsupported numeric timestamps.
- **LL-007 — Statistical accuracy:** Unique character participation, total kill events and peak-hour activity are different metrics and must not be represented interchangeably.
- **LL-008 — Historical data limitations:** Unknown scenario group sizes must remain unknown. Never invent classifications to populate filters or statistics.
- **LL-009 — Shared component consistency:** Changes to shared filters, pagination and navigation require verification of affected consumers.
- **LL-010 — Regression protection:** Reproducible defects should receive permanent automated regression coverage whenever feasible.
- **LL-011 — Upstream preservation:** Dalen's dependency, testing and interface improvements must be preserved during integration.
- **LL-012 — Context compaction:** Essential knowledge must remain in repository documentation rather than exclusively in conversation history.
- **LL-013 — Screenshot integrity:** Historical screenshots cannot establish current functionality. Current evidence requires verified provenance.
- **LL-014 — Worktree confusion:** Confirm the authorized worktree, branch and current source before making changes.
- **LL-015 — Completion accuracy:** Time spent developing or investigating a requirement does not establish completion. Completion requires appropriate verification.
- **LL-016 — Unnecessary investigations:** Do not repeatedly audit previously completed functionality without a meaningful reason or demonstrated regression.
- **LL-017 — Automated testing limitations:** Successful builds and passing unit tests complement browser verification but do not replace it.
- **LL-018 — Storage management:** Unmanaged temporary artifacts and abandoned worktrees create storage, recovery and verification problems.
- **LL-019 — Coordination failures:** Confirm that coordination messages reach the correct active session. Failed messages must not be reported as delivered.
- **LL-020 — Standing authorization:** Routine authorized work should continue without unnecessary approval requests while explicitly gated operations retain their restrictions.
