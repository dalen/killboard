# Gear Preview Warhammer UI assets

These route-scoped assets are small PNG crops and original fonts from the local Return of Reckoning client data. They are used only by the lazily loaded Gear Preview stylesheet.

The controls follow the client window skin definitions in `INTERFACE.MYP/interface/default/eatemplate_defaultwindowskin/`:

- `textures/EA_Shared01_32b.dds` and `textures/defaultskintextures.xml`: shared window, button, dropdown, separator, checkbox, radio, and scrollbar sprites.
- `source/defaultframe.xml`: frame-only window nine-slice and section separator layout.
- `ea_characterwindow/source/characterwindow.xml` defines `CharacterWindowDefaultBG` using the `Background-Metal-Fill-*` atlas regions at `(256,157)` through `(366,212)` with a `78×25` center tile. The existing `warhammer-window-fill.png` is that original center tile and now textures the expanded character window surround behind the existing golden scene and equipment slots.
- `ea_characterwindow/source/characterwindow.xml` places `EA_Default_CharacterImage` at the title-bar corner; `eatemplate_defaultwindowskin/source/defaultcornerimages.xml` maps it to `EA_CornerIcon_Character`, and `textures/defaultskintextures.xml` maps that name to `Textures/EA_Icon_Corner_Character.dds`. The extracted `warhammer-character-window-ornament.png` preserves the original 128×128 RGBA image and transparency. It is archived here for the remaining #48 frame-ornament integration; it is not yet referenced by the route.
- `source/defaultbutton.xml`: horizontal three-slice button states and checkbox overlays.
- `source/defaultcombobox.xml`: dropdown frame and arrow overlay.
- `source/defaultscrollbar.xml`: vertical scrollbar thumb slices.
- `interface/interfacecore/fonts/english/corefonts.xml`: `AgeOfReckoning.ttf` UI text and `CasloAntVL.ttf` headings.

The layout was also checked against `interface/interfacecore/source/characterselectwindow.xml` and `interface/default/ea_characterwindow/source/characterwindow.xml`, which define character creation, equipment visibility and dye controls. Sprite crops preserve the original client pixels; CSS only scales them to the web control dimensions. The centre viewport and paper-doll slot art use their existing resources and were not changed.
