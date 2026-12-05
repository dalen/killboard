# Armory and Gear Preview character rendering

Armory and Gear Preview own their interfaces. The character renderer takes one prepared character snapshot. Equivalent source records and equivalent edits must resolve to equivalent prepared render inputs, including under a cold load, after returning to a page, and after importing or restoring a look.

## Existing boundary

PR #1187 introduced `prepareCharacterRender` and `PreparedCharacterRender`. Both routes use that preparation function and `NpcModelView`. The common code owns FigurePart coverage, visible variants and helmet hair, the renderer and its texture composition, native attachment rendering, and heraldry normalization. It accepts inputs that callers have already resolved. The two routes still independently interpret parts of the same character profile before supplying those inputs.

The D2E-003 adapter extraction satisfies the common snapshot and renderer boundary. Full profile-to-render unification is still open. The numbered Gear Preview pose requirement has independent acceptance.

| Boundary                                 | Existing duplication or risk                                                                                                                                                                                    | Consolidation step                                                                                                                                                                                                                                       |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Career, body and art                     | `armoryCharacterRenderPreparation.ts` resolves the recorded model and finds its CharacterArt. `GearPreview.tsx` also resolves import identity, then selects a compatible preview body and art.                  | Share profile-to-body and CharacterArt resolution. Pass deliberate career and sex changes as explicit preview inputs. Keep the source profile model and selected presentation rig as separate fields.                                                    |
| Equipment, alternate appearance and dyes | `armoryPreparation.ts` reads applied and item-default byte values. Gear Preview resolves profile/catalog/manual dye IDs and alternate models in multiple places.                                                | Normalize one record per slot with equipped item, visual item, visibility and dye provenance. Resolve primary and secondary independently before the shared renderer consumes the slot.                                                                  |
| Creator traits and tint sources          | Both routes map creator trait bytes but build palette selections, per-FigurePart defaults and data-provider inputs separately. Armory and Gear Preview fetch and merge source tables through different loaders. | Use one source merge and one trait/palette resolver. Preserve authored per-part defaults, secondary channels, variant metadata and exact asset fallbacks.                                                                                                |
| Helmet, hair and restoration             | Both routes already share coverage and hair variant resolution. Gear Preview alone owns URL hydration, look selection and equip/remove controls.                                                                | Keep control state at the surface. Feed the same visibility, trait and equipment commands to the shared preparation path. Keep saved selections intact while prerequisites settle.                                                                       |
| Weapons and poses                        | Both use shared stance policy, with separate held item assembly, animation selection and weapon scale sources.                                                                                                  | Resolve visual weapon, source model scale, attachment transforms and fallback clips once. Treat default versus explicitly requested pose as an input.                                                                                                    |
| Trophies, cloaks and heraldry            | Shared renderer mounts attachments. Gear Preview resolves placement and availability before building the snapshot, while Armory passes more raw profile locations.                                              | Distinguish recorded and renderable locations. Share eligibility, occupancy and fallback resolution. Keep editing controls and routing within their own surface.                                                                                         |
| Asset loading and caching                | Gear Preview uses lazy asset hooks. Armory fetches a profile-related source bundle. They converge on a shared renderer provider and cache only after adapter-specific merges.                                   | Define one source bundle with shared versions, completeness and fallback rules. Allow route-specific timing and cancellation. Key derived data by source revision, body, traits and equipment. Preserve last good compatible data in returning sessions. |

## Incremental order

1. Establish parity tests against the actual adapter output and record known divergences. Compare normalized identity, active FigureParts, worn geometry, dyes and attached equipment using matched profile fixtures.
2. Share source-bundle normalization and dependency completeness. Preserve request timing where possible. Use cold and warm captures and verify actual painted skin, base tint, and missing optional asset behavior.
3. Move profile identity, source-backed trait and palette resolution behind the shared boundary. Keep explicit Gear Preview overrides separate from normalized source identity. Verify all body rigs and supported career and sex combinations.
4. Consolidate effective equipment slot projection, alternate models, visibility and per-channel dyes. Verify gear selection, import, clear, restore, share and refresh with existing saved look formats.
5. Consolidate ready motion, weapon scale and attachments. Close the recorded trophy eligibility differences with valid, unplaced, duplicate, and unavailable socket cases. Use a dedicated release for each behavior change.
6. Retire redundant code after the old and new preparation results match on relevant fixtures and the rendered production behavior is verified in both routes.

## Regression standard

Test the two real call sites with equivalent inputs. Keep the common snapshot deterministic. Compare the active geometry and dye choices as well as the rendered result. Ordering may be normalized when it does not affect the rendered result. Test ordered decal and variant inputs in order when order is meaningful. Camera, layout, time within a motion clip and availability of edit controls are route behavior. Do not treat those as preparation mismatches. Retain temporal and attachment checks where the selected pose affects rendering.

Run the focused browser regression against an isolated local preview.

```powershell
$env:GEAR_PREVIEW_BASE_URL = 'http://127.0.0.1:4236'
node scripts/gear-preview-verify-preparation-parity.cjs
```

The verifier reads the prepared snapshots that both routes pass to the renderer after the character loads. It uses live profile examples, so a change to a fixture's equipped items can require reselecting the fixture. The main comparison covers recorded appearance, alternate equipment and dye values, held items and scale, visibility, heraldry, and mounted trophy inputs. It filters the known unplaced trophy location `0`. Run with `--strict-trophies` to reproduce the current discrepancy on character 2237440. Armory retains the raw unplaced record in the attachment input, while Gear Preview rejects it. The finding concerns preparation and does not establish that an invalid trophy was drawn.

Use owner visual approval for significant renderer and appearance changes. Verify both production routes in fresh and returning sessions after releasing a shared correction. Add cases as each stage expands the contract.
