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
