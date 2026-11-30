# Gear Preview Developer Preview

## Access and isolation

Open the unlisted Dressing Room directly at `/character/:id/gear-preview`. It has no public navigation, character-tab, menu or search link and sets `noindex,nofollow,noarchive`. The route lazy-loads its renderer and data; ordinary Killboard routes do not request Gear Preview chunks, catalogues or model assets.

## Included functionality

The preview reuses the shared Killboard header and character identity, with an independent player-facing 3D viewer, equipment selection, appearance controls, dyes, pose and backdrop controls, and character import/restore. The Dressing Room and Looks/Dyes panels use original client window textures, button states, the Character Window metal fill and character ornament. The golden background, stone platform, camera framing and paper-doll slots remain intact.

## Verification

The release candidate passed `npm test` and `npm run build`. Hardware-WebGL regression checks confirmed the seven armour-slot primary/secondary dye, reset and share-state behavior, and the female Zealot art 16 Tattoo 1 colour change (FigurePart 5297; palette 6; source trait bytes retained as `trait_1=0` and `creatorColor_6=1`). The tattoo's torso pixels changed between the two selected palette colours with the source decal and tint assets loaded and no page, console or relevant request errors. The production-style browser run opened and refreshed the direct route, checked `noindex,nofollow,noarchive` and the preview label, and verified that the populated ordinary Players route (`/`) made no Gear Preview chunk/data/model requests. Desktop, 1024×900 tablet and 390×844 mobile layouts were checked for horizontal overflow. Captures were saved during verification for review.

## Known limitations

- This is an experimentation preview; it does not complete the full Gear Preview workload or establish ScryTome rendering parity.
- Some client models are unavailable from the public asset library. Belt model 2630 has no resolved visual mapping, and Slayer hair `dw_base_hair_sl_c_01/dwm.glb` returns 404.
- Appearance, equipment, imported-character fidelity, dyes, weapons and animation have not been verified across every supported career, race, gender, item and pose.
- The feature uses the existing public Killboard API and WarEmu client asset library. It adds no privileged API or external renderer dependency.

## Rollback

To withdraw the preview, revert the Gear Preview pull request merge commit on Dalen's `main` and redeploy. Keep any shared Warhammer UI assets still referenced by the Armory, tooltips, profile tabs, forms or scroll panes. The rollback must leave unrelated Killboard changes intact.
