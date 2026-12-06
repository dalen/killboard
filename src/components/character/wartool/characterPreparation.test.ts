import { describe, expect, it } from 'vitest';
import { EquipSlot } from '@/__generated__/graphql';
import type { PartDyes } from './dyes';
import type {
  CharacterEquipmentAppearanceInput,
  CharacterPreparationInput,
} from './characterPreparation';
import {
  careerAssetIdForPreparation,
  heldItemsForPreparation,
  prepareCharacterRender,
  prepareEquipmentAppearance,
} from './characterPreparation';

const dyes: PartDyes = {
  diffuse: [1, 2, 3, 255, 4, 5, 6, 255],
  specular: [0, 0, 0, 0, 0, 0, 0, 0],
};

const fixture = (): CharacterPreparationInput => ({
  identity: {
    characterId: 42,
    characterName: 'Armory fixture',
    career: 'KNIGHT_OF_THE_BLAZING_SUN',
    careerId: '10',
    artId: 170,
    race: 2,
    sex: 2,
    body: 'emf',
    modelId: 31,
  },
  orderedTraits: [0, 0],
  artGroups: [
    { index: 0, options: [{ value: 0, parts: ['base_head_a_01'] }] },
    { index: 1, options: [{ value: 0, parts: ['base_hair_b_01'] }] },
  ],
  partLocations: {
    head: { name: 'base_head_a_01.figpart', locations: [20, 21] },
    hair: { name: 'base_hair_b_01.figpart', locations: [22, 23] },
  },
  figurePartVariants: {},
  appliedFigureDyes: {
    base_body_01: dyes,
    base_head_a_01: dyes,
    base_hair_b_01: dyes,
  },
  equipment: [
    { slot: EquipSlot.Boots, itemId: '101', modelId: 10, dyes, visible: true },
    { slot: EquipSlot.Body, itemId: '202', modelId: 20, visible: true },
    {
      slot: EquipSlot.Helm,
      itemId: '303',
      modelId: 30,
      visible: false,
      trophyLocation: null,
    },
  ],
  visibility: { showHelm: false, showCloak: true, showCloakHeraldry: false },
  appearance: {
    parts: {
      'base_body_01.figpart': { id: 1, requestedVariants: 0, decals: [] },
      'cloth_underwear_01.figpart': { id: 2, requestedVariants: 0, decals: [] },
      'base_head_a_01.figpart': { id: 3, requestedVariants: 0, decals: [] },
      'base_hair_b_01.figpart': { id: 4, requestedVariants: 0, decals: [] },
      'base_hair_b_01__helm.figpart': {
        id: 5,
        requestedVariants: 0,
        decals: [],
      },
      'em_helm_kn_05_bh.figpart': { id: 8, requestedVariants: 4, decals: [] },
    },
    switches: {},
  },
  dyes: { tintSets: [] },
  strings: { fixture: 'source' },
  figures: {
    bodies: { emf: { race: 2, gender: 2, skeleton: 'emf_skeleton' } },
    parts: {
      base_head_a_01: ['emf'],
      base_hair_b_01__helm: ['emf'],
      armor_hvy_04_b_boots: ['emf'],
      em_armor_kn_04_al_body: ['emf'],
      em_helm_kn_05_bh: ['emf'],
    },
    variants: { base_hair_b_01: { helm: ['emf'] } },
    items: {
      '10': { part: 'armor_hvy_04_b_boots' },
      '20': {
        part: 'generic_body',
        careers: { '10': 'em_armor_kn_04_al_body' },
      },
      '30': { part: 'generic_helm', careers: { '10': 'em_helm_kn_05_bh' } },
    },
  },
  heldItems: [],
  heldMotionRows: [],
  weaponScale: 1,
  motion: null,
  speed: 0,
  rotate: false,
});

describe('shared character preparation', () => {
  it('resolves the source CareerLine id from the API career enum', () => {
    expect(careerAssetIdForPreparation('KNIGHT_OF_THE_BLAZING_SUN')).toBe('10');
    expect(careerAssetIdForPreparation('NOT_A_CAREER')).toBeUndefined();
  });

  it('keeps stable held bones and separate stow nodes for visible items', () => {
    const items = heldItemsForPreparation(
      [
        {
          slot: EquipSlot.MainHand,
          itemId: '101',
          modelId: 200,
          alternateAppearanceModelId: 201,
          visible: true,
        },
        {
          slot: EquipSlot.OffHand,
          itemId: '102',
          modelId: 202,
          visible: false,
        },
        {
          slot: EquipSlot.RangedWeapon,
          itemId: '103',
          modelId: 203,
          visible: true,
        },
      ],
      {
        '201': {
          nifName: 'SWORD.NIF',
          animMatrixId: 1,
          shield: false,
          skeletonHeld: 1,
          skeletonStowed: 7,
        },
        '202': {
          nifName: 'HIDDEN.NIF',
          animMatrixId: 0,
          shield: false,
          skeletonHeld: 1,
          skeletonStowed: 4,
        },
        '203': {
          nifName: 'BOW.NIF',
          animMatrixId: 4,
          shield: false,
          skeletonHeld: 1,
          skeletonStowed: 8,
        },
      },
      false,
    );

    expect(items).toEqual([
      {
        model: 'SWORD.NIF',
        bone: 'Attach_Mainhand',
        stowBone: 'Stow_BackL',
        slot: 0,
        initiallyStowed: false,
      },
      {
        model: 'BOW.NIF',
        bone: 'Attach_Mainhand',
        stowBone: 'Stow_BackR',
        slot: 2,
        initiallyStowed: true,
      },
    ]);
  });

  it('resolves selected traits, the body-specific identity, underwear and visible equipment', () => {
    const result = prepareCharacterRender(fixture());

    expect(result.renderer.look.body).toEqual({
      name: 'emf',
      race: 2,
      gender: 2,
    });
    expect(
      result.renderer.look.figure.map(({ figurePart }) => figurePart),
    ).toEqual([1, 2, 3, 4]);
    expect(result.renderer.look.figure[0]?.dyes).toEqual(dyes);
    expect(result.renderer.look.variantRequests).toContain(0x80);
    expect(result.renderer.wornModels).toEqual([
      { modelId: 10, slot: 22, dyes },
      { modelId: 20, slot: 20, dyes: undefined },
    ]);
    expect(
      result.visibility.slots.find(({ slot }) => slot === EquipSlot.Helm)
        ?.visible,
    ).toBe(false);
    expect(
      result.equipment.find(({ slot }) => slot === EquipSlot.Body)?.itemId,
    ).toBe('202');
    expect(Object.isFrozen(result)).toBe(true);
  });

  it('resolves career-specific FigureParts and helmet hair variants from normalized source records', () => {
    const base = fixture();
    const input: CharacterPreparationInput = {
      ...base,
      equipment: [
        ...base.equipment,
        { slot: EquipSlot.Helm, itemId: '303', modelId: 30, visible: true },
      ],
      appearance: {
        ...base.appearance,
        parts: {
          ...base.appearance.parts,
          'base_hair_b_01.figpart': { id: 4, requestedVariants: 4, decals: [] },
        },
      },
      visibility: { ...base.visibility, showHelm: true },
    };
    const result = prepareCharacterRender(input);

    expect(result.renderer.wornModels.map(({ modelId }) => modelId)).toEqual([
      10, 20, 30,
    ]);
    expect(result.renderer.look.parts.map(({ part }) => part)).toContain(
      'base_hair_b_01__helm',
    );
    expect(
      result.renderer.look.figure.map(({ figurePart }) => figurePart),
    ).toContain(4);
    expect(result.renderer.look.variantRequests).toContain(4);
  });

  it.each([
    { mask: 2, statePart: 'base_hair_b_01__hat' },
    { mask: 4, statePart: 'base_hair_b_01__helm' },
    { mask: 8, statePart: undefined },
  ])(
    'restores selected hair and keeps facial traits after helmet mask $mask',
    ({ mask, statePart }) => {
      const base = fixture();
      const input: CharacterPreparationInput = {
        ...base,
        orderedTraits: [...base.orderedTraits, 0],
        artGroups: [
          ...base.artGroups,
          { index: 2, options: [{ value: 0, parts: ['base_beard_g_01'] }] },
        ],
        partLocations: {
          ...base.partLocations,
          beard: { name: 'base_beard_g_01.figpart', locations: [24] },
        },
        equipment: base.equipment.map((item) => ({ ...item, visible: true })),
        visibility: { ...base.visibility, showHelm: true },
        appearance: {
          ...base.appearance,
          parts: {
            ...base.appearance.parts,
            'base_beard_g_01.figpart': {
              id: 64,
              requestedVariants: 0,
              decals: [],
            },
            'em_helm_kn_05_bh.figpart': {
              id: 8,
              requestedVariants: mask,
              decals: [],
            },
          },
        },
        figures: {
          ...base.figures,
          parts: { ...base.figures.parts, base_hair_b_01__hat: ['emf'] },
          variants: {
            base_hair_b_01: { hat: ['emf'], helm: ['emf'], none: ['emf'] },
          },
        },
      };

      const shown = prepareCharacterRender(input).renderer.look;
      const hidden = prepareCharacterRender({
        ...input,
        visibility: { ...input.visibility, showHelm: false },
      }).renderer.look;
      const removed = prepareCharacterRender({
        ...input,
        equipment: input.equipment.filter(
          (item) => item.slot !== EquipSlot.Helm,
        ),
      }).renderer.look;
      const facialParts = (look: typeof shown) =>
        look.parts.filter(({ part }) => !part.startsWith('base_hair_'));
      const hairParts = (look: typeof shown) =>
        look.parts.flatMap(({ part }) =>
          part.startsWith('base_hair_') ? [part] : [],
        );

      expect(shown.variantRequests).toContain(mask);
      expect(hairParts(shown)).toEqual(statePart ? [statePart] : []);
      expect(
        shown.figure.find(({ figurePart }) => figurePart === 4)?.dyes,
      ).toEqual(statePart ? dyes : undefined);
      expect(facialParts(shown)).toEqual(facialParts(hidden));
      expect(shown.figure.some(({ figurePart }) => figurePart === 64)).toBe(
        true,
      );
      expect(hairParts(hidden)).toEqual(['base_hair_b_01']);
      expect(
        hidden.figure.find(({ figurePart }) => figurePart === 4)?.dyes,
      ).toEqual(dyes);
      expect(hidden).toEqual(removed);
    },
  );

  it('applies helm, cloak and heraldry visibility flags to the prepared output', () => {
    const input = fixture();
    const result = prepareCharacterRender({
      ...input,
      equipment: [
        ...input.equipment.map((item) =>
          item.slot === EquipSlot.Helm
            ? { ...item, visible: true, trophyLocation: 2 }
            : item,
        ),
        { slot: EquipSlot.Back, itemId: '404', modelId: 40, visible: true },
      ],
      visibility: {
        showHelm: false,
        showCloak: false,
        showCloakHeraldry: true,
      },
      heraldry: {
        enabled: true,
        patternId: 1,
        emblemId: 2,
        colourIds: [3, 4],
      },
    });

    expect(result.renderer.wornModels.map(({ modelId }) => modelId)).toEqual([
      10, 20,
    ]);
    expect(result.attachments.trophies).toEqual([]);
    expect(result.attachments.heraldry).toBeNull();
  });

  it('retains alternate appearance identity and its prepared dye inputs', () => {
    const input = fixture();
    const result = prepareCharacterRender({
      ...input,
      equipment: [
        {
          slot: EquipSlot.Boots,
          itemId: '101',
          modelId: 10,
          alternateAppearanceId: '201',
          alternateAppearanceModelId: 20,
          dyes,
          visible: true,
          trophyLocation: 1,
          trophyLocationIndex: 0,
        },
      ],
    });
    expect(result.renderer.wornModels).toEqual([
      { modelId: 20, slot: 22, dyes },
    ]);
    expect(result.equipment[0]).toMatchObject({
      itemId: '101',
      modelId: 10,
      alternateAppearanceId: '201',
      alternateAppearanceModelId: 20,
      trophyLocation: 1,
    });
    expect(result.attachments.trophies).toHaveLength(1);
  });

  it('preserves the documented unplaced slot zero trophy input at the shared boundary', () => {
    const input = fixture();
    const result = prepareCharacterRender({
      ...input,
      equipment: [
        ...input.equipment,
        {
          slot: EquipSlot.Trophy1,
          itemId: '88922',
          modelId: 700,
          visible: true,
          trophyLocation: 0,
          trophyLocationIndex: 0,
        },
      ],
    });

    expect(result.attachments.trophies).toContainEqual(
      expect.objectContaining({
        slot: EquipSlot.Trophy1,
        itemId: '88922',
        trophyLocation: 0,
        trophyLocationIndex: 0,
      }),
    );
  });

  it('resolves equipped dye records through the career-specific appearance FigurePart', () => {
    const base = fixture();
    const input: CharacterEquipmentAppearanceInput = {
      identity: base.identity,
      figures: base.figures,
      dyeDataReady: true,
      appearance: {
        ...base.appearance,
        parts: {
          ...base.appearance.parts,
          'em_armor_kn_04_al_body.figpart': {
            id: 6,
            requestedVariants: 0,
            decals: [
              {
                textureAtlasId: 0,
                alphaBits: 0,
                maskMale: 1,
                maskFemale: 1,
                diffuseMale: 1,
                diffuseFemale: 1,
                diffuseTintMale: 2,
                diffuseTintFemale: 2,
                variants: 0xffff_ffff,
              },
            ],
          },
        },
      },
      dyes: {
        tintSets: [
          {
            maskSourceIndex: 1,
            colorSourceIndex: 1,
            tintSourceIndex: 2,
            dye1Red: 0,
            dye1Green: 0,
            dye1Blue: 0,
            dye2Red: 0,
            dye2Green: 0,
            dye2Blue: 0,
            maxDye1Red: 255,
            maxDye1Green: 255,
            maxDye1Blue: 255,
            maxDye2Red: 255,
            maxDye2Green: 255,
            maxDye2Blue: 255,
          },
        ],
      },
      dyeCatalog: new Map([
        [7, { diffuse: [10, 20, 30, 255], specular: [0, 0, 0, 0] }],
        [8, { diffuse: [40, 50, 60, 255], specular: [0, 0, 0, 0] }],
        [9, { diffuse: [70, 80, 90, 255], specular: [0, 0, 0, 0] }],
      ]),
      equipment: [
        {
          slot: EquipSlot.Boots,
          itemId: '101',
          modelId: 10,
          alternateAppearanceModelId: 20,
          dyeable: true,
          visible: true,
          primaryDyeId: 7,
          secondaryDyeId: 8,
          basePrimaryDyeId: 9,
        },
      ],
    };
    const result = prepareEquipmentAppearance(input);

    expect(result.dyeableSlots.has(EquipSlot.Boots)).toBe(true);
    expect(result.dyesBySlot[EquipSlot.Boots]).toEqual({
      diffuse: [10, 20, 30, 255, 40, 50, 60, 255],
      specular: [0, 0, 0, 0, 0, 0, 0, 0],
    });

    const [equipment] = input.equipment;
    const appliedPrimaryWithDefaultSecondary = prepareEquipmentAppearance({
      ...input,
      equipment: [
        {
          ...equipment,
          secondaryDyeId: null,
          baseSecondaryDyeId: 8,
        },
      ],
    });
    expect(
      appliedPrimaryWithDefaultSecondary.dyesBySlot[EquipSlot.Boots],
    ).toEqual({
      diffuse: [10, 20, 30, 255, 40, 50, 60, 255],
      specular: [0, 0, 0, 0, 0, 0, 0, 0],
    });

    const defaultPrimaryWithAppliedSecondary = prepareEquipmentAppearance({
      ...input,
      equipment: [
        {
          ...equipment,
          primaryDyeId: null,
          basePrimaryDyeId: 9,
        },
      ],
    });
    expect(
      defaultPrimaryWithAppliedSecondary.dyesBySlot[EquipSlot.Boots],
    ).toEqual({
      diffuse: [70, 80, 90, 255, 40, 50, 60, 255],
      specular: [0, 0, 0, 0, 0, 0, 0, 0],
    });
  });
});
