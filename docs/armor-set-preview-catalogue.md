# Armor Set preview catalogue

The catalog contains static front-facing renders for 35 production API ItemSets across each of the 24 careers. Renders use the shared Gear Preview/Wartool character renderer, a solid `#252525` background, no scenery or viewer UI, and normalized 640×760 framing.

The production API supplies set membership and item IDs. The capture pipeline selects only career-eligible members and verifies that the renderer loads them. It records the character, race, career, gender, model IDs, framing, source commit, and image metadata in each career's `public/armor-set-previews/<career>/manifest.json`.

Run `npm run armor-previews:capture` to fill or resume the cache. Completed PNGs are validated and reused; each finished set and career is checkpointed. The browser uses `GEAR_PREVIEW_BASE_URL` (default `http://127.0.0.1:4186` for the bulk job) and production API calls are throttled. The runner caps concurrent Playwright browsers at four.

Run `npm run armor-previews:index` to regenerate the application image index from completed manifests. Identical PNG content reuses one canonical path. Run `npm run armor-previews:verify` to validate each career, index entry, manifest record, PNG signature, and 640×760 dimensions. `scripts/verify-armor-set-preview-catalogue.cjs` checks representative rendered routes at desktop and mobile viewports.

`public/armor-set-previews/catalogue-gaps.json` records static catalogue rows whose item IDs were not returned by the production API. Those rows have no rendered substitute and remain on the existing unavailable-preview fallback until authoritative items become available.
