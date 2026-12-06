import { EquipSlot } from '@/__generated__/graphql';
import {
  type TraitChoiceGroup,
  resolveTraitComposition,
} from '../gearPreviewTraits';
import type { DyeColour, PartDyes } from './dyes';
import type { TraitLook } from './characterArt';
import {
  type FiguresIndex,
  type HeldItem,
  type WornItem,
  appearanceSlotByEquipSlot,
  paintedPart,
  wornPart,
} from './npcAssets';
import {
  type VisibleFigurePart,
  resolveGearPreviewHairGeometry,
  resolveGearPreviewHairState,
  resolveVisibleFigureStateRequests,
} from './figureStates';
import { resolveUnderwearVariantRequest } from './figurePartVariants';
import {
  type FigureBody,
  hasFigurePartDyeLayer,
} from './figurePartDecalSources';
import type {
  WartoolAppearanceSnapshot,
  WartoolDyeSnapshot,
} from './sourceData';
import { weaponIsStowed } from '../gearPreviewWeaponPose';
import type { MiscHeldMotionRow } from '../gearPreviewHeldMotion';

import {
  isEquipmentVisible,
  prepareEquipmentDyes,
} from './equipmentPreparation';

const careerAssetIds: Record<string, string> = {
  IRON_BREAKER: '1',
  SLAYER: '2',
  RUNE_PRIEST: '3',
  ENGINEER: '4',
  BLACK_ORC: '5',
  CHOPPA: '6',
  SHAMAN: '7',
  SQUIG_HERDER: '8',
  WITCH_HUNTER: '9',
  KNIGHT_OF_THE_BLAZING_SUN: '10',
  BRIGHT_WIZARD: '11',
  WARRIOR_PRIEST: '12',
  CHOSEN: '13',
  MARAUDER: '14',
  ZEALOT: '15',
  MAGUS: '16',
  SWORD_MASTER: '17',
  SHADOW_WARRIOR: '18',
  WHITE_LION: '19',
  ARCHMAGE: '20',
  BLACK_GUARD: '21',
  WITCH_ELF: '22',
  DISCIPLE_OF_KHAINE: '23',
  SORCERER: '24',
};

/** The exact client CareerLine ID used by Gear Preview's FigurePart item maps. */
export const careerAssetIdForPreparation = (
  career: string,
): string | undefined => careerAssetIds[career];

export type CharacterHeldModel = Readonly<{
  nifName: string;
  animMatrixId: number;
  shield: boolean;
  skeletonHeld: number;
  skeletonStowed: number;
}>;

const heldBoneNames: Readonly<Record<number, string>> = {
  2: 'Attach_Offhand',
  3: 'Attach_Shield',
  4: 'Stow_Mainhand',
  5: 'Stow_Offhand',
  6: 'Stow_Shield',
  7: 'Stow_BackL',
  8: 'Stow_BackR',
};
const heldSlotNodeNames = [
  'Attach_Mainhand',
  'Attach_Offhand',
  'Attach_Mainhand',
  'Attach_Mainhand',
  'Attach_Mainhand',
  'Attach_Shield',
  'Attach_Shield',
  'Attach_Shield',
  'Attach_Shield',
  'Attach_Shield',
];
const stowedSlotNodeNames = [
  'Stow_Mainhand',
  'Stow_Offhand',
  'Stow_BackL',
  'Stow_BackR',
  'Stow_BackR',
  'Stow_Shield',
  'Stow_Shield',
  'Stow_Shield',
  'Stow_Shield',
  'Stow_BackR',
];

const heldBone = (
  model: CharacterHeldModel,
  slot: EquipSlot,
  stowed: boolean,
): string | undefined => {
  const slotIndex =
    slot === EquipSlot.MainHand
      ? 0
      : slot === EquipSlot.OffHand
        ? 1
        : slot === EquipSlot.RangedWeapon
          ? 2
          : -1;
  if (slotIndex < 0) return undefined;
  const node =
    heldBoneNames[stowed ? model.skeletonStowed : model.skeletonHeld];
  if (node) return node;
  return (stowed ? stowedSlotNodeNames : heldSlotNodeNames)[
    (model.shield ? 5 : 0) + slotIndex
  ];
};

/** Convert recorded held equipment using the same ObjectCsv bone defaults as Gear Preview. */
export const heldItemsForPreparation = <TModel extends CharacterHeldModel>(
  equipment: readonly CharacterPreparationSlot[],
  heldModels: Readonly<Record<string, TModel>>,
  rangedDrawn: boolean,
  resolveBone: (
    model: TModel,
    slot: EquipSlot,
    rangedDrawn: boolean,
    stowed: boolean,
  ) => string | undefined = (model, slot, _rangedDrawn, stowed) =>
    heldBone(model, slot, stowed),
): HeldItem[] =>
  equipment.flatMap((item) => {
    if (
      !item.visible ||
      ![EquipSlot.MainHand, EquipSlot.OffHand, EquipSlot.RangedWeapon].includes(
        item.slot,
      )
    )
      return [];
    const modelId = item.alternateAppearanceModelId ?? item.modelId;
    if (modelId == null) return [];
    const model = heldModels[String(modelId)];
    if (!model) return [];
    const slot =
      item.slot === EquipSlot.MainHand
        ? 0
        : item.slot === EquipSlot.OffHand
          ? 1
          : 2;
    const bone = resolveBone(model, item.slot, rangedDrawn, false);
    const stowBone = resolveBone(model, item.slot, rangedDrawn, true);
    return bone && stowBone
      ? [
          {
            model: model.nifName,
            bone,
            stowBone,
            slot,
            initiallyStowed: weaponIsStowed(item.slot, rangedDrawn),
          },
        ]
      : [];
  });

export type CharacterPreparationIdentity = Readonly<{
  characterId: number;
  characterName?: string;
  career: string;
  careerId: string;
  artId?: number;
  race: number;
  sex: number;
  body: string;
  modelId?: number;
  playerBaseBody?: string;
  playerBaseAnimationSet?: number;
}>;

export type CharacterPreparationSlot = Readonly<{
  slot: EquipSlot;
  itemId: string;
  modelId?: number | null;
  alternateAppearanceId?: string | null;
  alternateAppearanceModelId?: number | null;
  dyes?: PartDyes;
  visible: boolean;
  trophyLocation?: number | null;
  trophyLocationIndex?: number | null;
}>;

export type CharacterPreparationHeraldry = Readonly<{
  enabled: boolean;
  patternId: number;
  emblemId: number;
  colourIds: readonly number[];
}>;

export type CharacterPreparationVisibility = Readonly<{
  showHelm: boolean;
  showCloak: boolean;
  showCloakHeraldry: boolean;
}>;

/** Keep source trophy placement records, including slot 0, at the shared adapter boundary. */
export const trophiesForPreparation = (
  equipment: readonly CharacterPreparationSlot[],
  visibility: CharacterPreparationVisibility,
) =>
  equipment.filter(
    (item) =>
      item.trophyLocation != null &&
      item.visible &&
      item.itemId !== '0' &&
      (item.slot !== EquipSlot.Helm || visibility.showHelm) &&
      (item.slot !== EquipSlot.Back || visibility.showCloak),
  );

export type CharacterPreparationInput = Readonly<{
  identity: CharacterPreparationIdentity;
  orderedTraits: readonly number[];
  artGroups: readonly TraitChoiceGroup[];
  partLocations: Readonly<
    Record<string, { name: string; locations: readonly number[] }>
  >;
  figurePartVariants: Readonly<Record<string, number>>;
  appliedFigureDyes: Readonly<Record<string, PartDyes>>;
  equipment: readonly CharacterPreparationSlot[];
  visibility: CharacterPreparationVisibility;
  heraldry?: CharacterPreparationHeraldry | null;
  appearance: WartoolAppearanceSnapshot;
  dyes: WartoolDyeSnapshot;
  strings: Readonly<Record<string, string>>;
  figures: FiguresIndex;
  npcIndex?: Record<string, { skeleton: string; set: number }>;
  heldItems: readonly HeldItem[];
  heldMotionRows: readonly MiscHeldMotionRow[];
  weaponScale: number;
  motion: string | null;
  speed: number;
  rotate: boolean;
}>;

export type PreparedCharacterRender = Readonly<{
  identity: CharacterPreparationIdentity;
  orderedTraits: readonly number[];
  look: TraitLook;
  equipment: readonly CharacterPreparationSlot[];
  visibility: Readonly<{
    slots: readonly Readonly<{ slot: EquipSlot; visible: boolean }>[];
    showHelm: boolean;
    showCloak: boolean;
    showCloakHeraldry: boolean;
  }>;
  attachments: Readonly<{
    trophies: readonly CharacterPreparationSlot[];
    heraldry: CharacterPreparationHeraldry | null;
  }>;
  appliedFigureDyes: Readonly<Record<string, PartDyes>>;
  appearance: WartoolAppearanceSnapshot;
  dyes: WartoolDyeSnapshot;
  strings: Readonly<Record<string, string>>;
  figures: FiguresIndex;
  npcIndex?: Record<string, { skeleton: string; set: number }>;
  renderer: Readonly<{
    creatureModelId?: number;
    playerBaseBody?: string;
    playerBaseAnimationSet?: number;
    careerId: string;
    heldItems: readonly HeldItem[];
    heldMotionRows: readonly MiscHeldMotionRow[];
    wornModels: readonly WornItem[];
    look: TraitLook;
    weaponScale: number;
    motion: string | null;
    speed: number;
    rotate: boolean;
    appearance: WartoolAppearanceSnapshot;
    dyes: WartoolDyeSnapshot;
    strings: Readonly<Record<string, string>>;
    figuresIndex: FiguresIndex;
    npcIndex?: Record<string, { skeleton: string; set: number }>;
  }>;
}>;

const armorSlots = new Set([
  EquipSlot.Back,
  EquipSlot.Belt,
  EquipSlot.Body,
  EquipSlot.Boots,
  EquipSlot.Gloves,
  EquipSlot.Helm,
  EquipSlot.Shoulder,
]);
const heldSlots = new Set([
  EquipSlot.MainHand,
  EquipSlot.OffHand,
  EquipSlot.RangedWeapon,
]);
const neutralDyes: PartDyes = {
  diffuse: [0, 0, 0, 0, 0, 0, 0, 0],
  specular: [0, 0, 0, 0, 0, 0, 0, 0],
};
export type CharacterEquipmentAppearanceInput = Readonly<{
  identity: CharacterPreparationIdentity;
  equipment: readonly (CharacterPreparationSlot &
    Readonly<{
      dyeable: boolean;
      primaryDyeId?: number | null;
      secondaryDyeId?: number | null;
      basePrimaryDyeId?: number | null;
      baseSecondaryDyeId?: number | null;
      manualPrimaryDyeId?: number | null;
      manualSecondaryDyeId?: number | null;
    }>)[];
  appearance: WartoolAppearanceSnapshot;
  dyes: WartoolDyeSnapshot;
  dyeCatalog: ReadonlyMap<number, DyeColour>;
  figures: FiguresIndex;
  dyeDataReady: boolean;
}>;

export type CharacterEquipmentAppearance = Readonly<{
  dyeableSlots: ReadonlySet<EquipSlot>;
  dyesBySlot: Readonly<Partial<Record<EquipSlot, PartDyes>>>;
}>;

/** Resolve profile and manual dye channels using the same source FigureParts for every viewer. */
export const prepareEquipmentAppearance = (
  input: CharacterEquipmentAppearanceInput,
): CharacterEquipmentAppearance => {
  const dyeableSlots = new Set<EquipSlot>();
  const dyesBySlot: Partial<Record<EquipSlot, PartDyes>> = {};
  if (input.dyeDataReady) {
    const switches = new Map(
      Object.entries(input.appearance.switches).map(([id, value]) => [
        Number(id),
        value,
      ]),
    );
    const tintSetKeys = new Set(
      input.dyes.tintSets.map(
        ({ maskSourceIndex, colorSourceIndex, tintSourceIndex }) =>
          `${maskSourceIndex},${colorSourceIndex},${tintSourceIndex}`,
      ),
    );
    const bodyRow = input.figures.bodies[input.identity.body];
    const body: FigureBody = {
      name: input.identity.body,
      race: bodyRow?.race ?? input.identity.race,
      gender: bodyRow?.gender ?? input.identity.sex,
    };
    const skeleton = bodyRow?.skeleton ?? `${input.identity.body}_skeleton`;
    for (const item of input.equipment) {
      if (!armorSlots.has(item.slot) || item.itemId === '0' || !item.dyeable)
        continue;
      const modelId = item.alternateAppearanceModelId ?? item.modelId;
      if (modelId == null) continue;
      const selectedPart =
        wornPart(input.figures, modelId, skeleton, input.identity.careerId) ??
        paintedPart(input.figures, modelId, skeleton, input.identity.careerId);
      const part =
        selectedPart && input.appearance.parts[`${selectedPart.part}.figpart`];
      if (
        part == null ||
        !hasFigurePartDyeLayer(part.decals, switches, body, tintSetKeys)
      )
        continue;
      dyeableSlots.add(item.slot);
      const dyes = prepareEquipmentDyes(
        true,
        [
          input.dyeCatalog.get(item.manualPrimaryDyeId ?? NaN),
          input.dyeCatalog.get(item.primaryDyeId ?? NaN),
          input.dyeCatalog.get(item.basePrimaryDyeId ?? NaN),
        ],
        [
          input.dyeCatalog.get(item.manualSecondaryDyeId ?? NaN),
          input.dyeCatalog.get(item.secondaryDyeId ?? NaN),
          input.dyeCatalog.get(item.baseSecondaryDyeId ?? NaN),
        ],
      );
      if (dyes) dyesBySlot[item.slot] = dyes;
    }
  }
  return Object.freeze({
    dyeableSlots: Object.freeze(dyeableSlots),
    dyesBySlot: Object.freeze(dyesBySlot),
  });
};
const partNameFor = (
  groups: readonly TraitChoiceGroup[],
  values: readonly number[],
) => [
  ...new Set(
    groups.flatMap(
      (group) =>
        group.options.find(
          (option) => option.value === (values[group.index] ?? 0),
        )?.parts ?? [],
    ),
  ),
];

const visibleFigureParts = (
  worn: readonly (WornItem & { equipSlot: EquipSlot })[],
  figures: FiguresIndex,
  body: string,
  careerId: string,
): VisibleFigurePart[] => {
  const parts = new Map<string, { body: string; equipSlot: EquipSlot }>();
  for (const item of worn) {
    if (!armorSlots.has(item.equipSlot)) continue;
    const entry = figures.items[item.modelId];
    const part = entry?.careers?.[careerId] ?? entry?.part;
    if (!part) continue;
    if (figures.parts[part]?.includes(body)) {
      parts.set(part, { body, equipSlot: item.equipSlot });
      continue;
    }
    const pants = part.endsWith('_body') ? `${part.slice(0, -5)}_pants` : '';
    if (pants && figures.parts[pants]?.includes(body))
      parts.set(pants, { body, equipSlot: item.equipSlot });
  }
  return [...parts].map(([part, details]) => [part, details]);
};

/** Resolve traits, source parts, visibility, variants and worn render inputs once for any normalized character. */
export const prepareCharacterRender = (
  input: CharacterPreparationInput,
): PreparedCharacterRender => {
  const bodyRow = input.figures.bodies[input.identity.body];
  const body: FigureBody = {
    name: input.identity.body,
    race: bodyRow?.race ?? input.identity.race,
    gender: bodyRow?.gender ?? input.identity.sex,
  };
  const traits = Object.freeze(
    Array.from({ length: 15 }, (_, i) => input.orderedTraits[i] ?? 0),
  );
  const locations = Object.fromEntries(
    Object.values(input.partLocations).map((x) => [
      x.name.replace(/\.figpart$/i, ''),
      [...x.locations],
    ]),
  );
  const selectedParts = partNameFor(input.artGroups, traits);
  const hairParts = selectedParts.filter((part) => /(?:^|_)hair_/.test(part));
  const hairLocations = [
    ...new Set(
      input.artGroups.flatMap((group) =>
        group.options
          .flatMap((option) => option.parts)
          .filter((part) => /(?:^|_)hair_/.test(part))
          .flatMap((part) => locations[part] ?? []),
      ),
    ),
  ];
  const trait = resolveTraitComposition(
    [...input.artGroups],
    Object.fromEntries(input.artGroups.map((g) => [g.index, traits[g.index]])),
    locations,
  );
  const equipment = Object.freeze(
    input.equipment.map((item) =>
      Object.freeze({
        ...item,
        dyes: item.dyes
          ? Object.freeze({
              diffuse: [...item.dyes.diffuse],
              specular: [...item.dyes.specular],
            })
          : undefined,
      }),
    ),
  );
  const isVisible = (item: CharacterPreparationSlot) =>
    isEquipmentVisible(item.slot, item.itemId, input.visibility, item.visible);
  const worn = input.equipment
    .filter(
      (item) =>
        isVisible(item) &&
        (armorSlots.has(item.slot) || heldSlots.has(item.slot)),
    )
    .flatMap((item) => {
      const modelId = item.alternateAppearanceModelId ?? item.modelId;
      const slot = appearanceSlotByEquipSlot[item.slot];
      return modelId == null || slot == null
        ? []
        : [{ modelId, slot, dyes: item.dyes, equipSlot: item.slot }];
    });
  const visibleParts = visibleFigureParts(
    worn,
    input.figures,
    input.identity.body,
    input.identity.careerId,
  );
  const requested = (part: string) =>
    input.appearance.parts[`${part}.figpart`]?.requestedVariants ??
    input.figurePartVariants[`${part}.figpart`] ??
    0;
  const hairState = resolveGearPreviewHairState(visibleParts, requested);
  const hair = resolveGearPreviewHairGeometry(
    hairParts,
    hairState,
    input.identity.body,
    input.figures.parts,
    input.figures.variants,
  );
  const underwear = resolveUnderwearVariantRequest(
    worn.map((item) => item.slot ?? 99),
  );
  const variantRequests = [
    ...new Set(
      [
        ...selectedParts.map(requested),
        ...hair.parts.map(requested),
        ...resolveVisibleFigureStateRequests(visibleParts, requested),
        underwear,
      ]
        .map((n) => n >>> 0)
        .filter(Boolean),
    ),
  ];
  const parts = trait.parts.flatMap(({ part, locations: owned }) => {
    const resolved = hair.partOverrides[part];
    if (hair.suppressHair && /(?:^|_)hair_/.test(part) && !resolved) return [];
    const remaining =
      hair.suppressHair && /(?:^|_)head_/.test(part)
        ? owned.filter((location) => !hairLocations.includes(location))
        : owned;
    return [{ part: resolved ?? part, locations: remaining }];
  });
  const decided = hair.suppressHair
    ? [...new Set([...trait.decided, ...hairLocations])]
    : trait.decided;
  const figure = [
    ...new Set([
      'base_body_01',
      ...(input.identity.sex === 2 ? ['cloth_underwear_01'] : []),
      ...selectedParts.filter(
        (part) =>
          !(
            hair.suppressHair &&
            hairParts.includes(part) &&
            !hair.partOverrides[part]
          ),
      ),
    ]),
  ].flatMap((part) => {
    const source = input.appearance.parts[`${part}.figpart`];
    return source
      ? [
          {
            figurePart: source.id,
            dyes: input.appliedFigureDyes[part] ?? neutralDyes,
          },
        ]
      : [];
  });
  const decalOnly = trait.parts.flatMap(({ part }) => {
    if (
      hair.suppressHair &&
      hairParts.includes(part) &&
      !hair.partOverrides[part]
    )
      return [];
    const source = input.appearance.parts[`${part}.figpart`];
    return source?.decals.length &&
      !input.figures.parts[part]?.length &&
      figure.some((use) => use.figurePart === source.id)
      ? [part]
      : [];
  });
  const look = Object.freeze({
    decided: [...decided],
    parts,
    figure,
    body,
    variantRequests,
    decalOnlyParts: decalOnly,
  }) as TraitLook;
  const wornModels = worn
    .filter((item) => !heldSlots.has(item.equipSlot))
    .map((item) => ({
      modelId: item.modelId,
      slot: item.slot,
      dyes: item.dyes,
    }));
  const renderer = Object.freeze({
    creatureModelId: input.identity.modelId,
    playerBaseBody: input.identity.playerBaseBody,
    playerBaseAnimationSet: input.identity.playerBaseAnimationSet,
    careerId: input.identity.careerId,
    heldItems: Object.freeze(
      input.heldItems.map((item) => Object.freeze({ ...item })),
    ),
    heldMotionRows: Object.freeze(
      input.heldMotionRows.map((row) => Object.freeze({ ...row })),
    ),
    wornModels: Object.freeze(wornModels),
    look,
    weaponScale: input.weaponScale,
    motion: input.motion,
    speed: input.speed,
    rotate: input.rotate,
    appearance: input.appearance,
    dyes: input.dyes,
    strings: input.strings,
    figuresIndex: input.figures,
    npcIndex: input.npcIndex,
  });
  const appliedFigureDyes = Object.freeze(
    Object.fromEntries(
      Object.entries(input.appliedFigureDyes).map(([part, dyes]) => [
        part,
        Object.freeze({
          diffuse: Object.freeze([...dyes.diffuse]),
          specular: Object.freeze([...dyes.specular]),
        }),
      ]),
    ),
  );
  return Object.freeze({
    identity: Object.freeze({ ...input.identity }),
    orderedTraits: traits,
    look,
    equipment,
    visibility: Object.freeze({
      slots: Object.freeze(
        equipment.map((item) =>
          Object.freeze({ slot: item.slot, visible: item.visible }),
        ),
      ),
      ...input.visibility,
    }),
    attachments: Object.freeze({
      trophies: Object.freeze(
        trophiesForPreparation(equipment, input.visibility),
      ),
      heraldry:
        input.heraldry?.enabled &&
        input.visibility.showCloak &&
        input.visibility.showCloakHeraldry
          ? input.heraldry
          : null,
    }),
    appliedFigureDyes,
    appearance: input.appearance,
    dyes: input.dyes,
    strings: input.strings,
    figures: input.figures,
    npcIndex: input.npcIndex,
    renderer,
  });
};
