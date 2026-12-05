import { describe, expect, it } from 'vitest';
import { Career, EquipSlot, Gender, Race } from '@/__generated__/graphql';
import { prepareArmoryCharacterRender } from './armoryCharacterRenderPreparation';
import type { ArmoryRenderSources } from './armoryCharacterRenderPreparation';
import type { GetCharacterArmoryQuery } from '@/__generated__/graphql';

const sources: ArmoryRenderSources = {
  appearance: {
    parts: {
      'base_body_01.figpart': { id: 1, requestedVariants: 0, decals: [] },
      'base_head_a_01.figpart': { id: 2, requestedVariants: 0, decals: [] },
      'base_head_b_01.figpart': { id: 3, requestedVariants: 0, decals: [] },
      'base_hair_a_01.figpart': { id: 4, requestedVariants: 0, decals: [] },
      'base_hair_b_01.figpart': { id: 5, requestedVariants: 0, decals: [] },
      'cloth_underwear_01.figpart': {
        id: 6,
        requestedVariants: 0,
        decals: [],
      },
    },
    switches: {},
  },
  dyes: { tintSets: [] },
  strings: {},
  figures: {
    bodies: { emm: { race: 2, gender: 1, skeleton: 'emm_skeleton' } },
    parts: {
      base_body_01: ['emm'],
      base_head_a_01: ['emm'],
      base_head_b_01: ['emm'],
      base_hair_a_01: ['emm'],
      base_hair_b_01: ['emm'],
    },
    variants: {},
    items: {},
  },
  npcIndex: { '30': { skeleton: 'emm_skeleton', set: 5 } },
  heldModels: {},
  weaponScaleIndex: { default: 1, weaponScaleByCreatureModel: {} },
  animationSet: {
    set: 5,
    skeletons: ['emm_skeleton'],
    lists: { un: { COR_READY: 'em_un_idle.glb' } },
  },
  animMatrix: new Map(),
  heldMotionRows: [],
  artCatalog: {
    arts: [
      {
        career: Career.KnightOfTheBlazingSun,
        body: 'emm',
        artId: 7,
        race: 2,
        gender: 1,
        groups: [
          {
            index: 0,
            options: [
              { value: 0, parts: ['base_head_a_01'] },
              { value: 1, parts: ['base_head_b_01'] },
            ],
          },
          {
            index: 1,
            options: [
              { value: 0, parts: ['base_hair_a_01'] },
              { value: 1, parts: ['base_hair_b_01'] },
            ],
          },
        ],
        colors: [],
      },
    ],
  },
  creatorFeatures: {
    careers: {
      [Career.KnightOfTheBlazingSun]: {
        genders: {
          '1': [
            { index: 0, label: 'Face' },
            { index: 1, label: 'Hair' },
            { index: 2, label: 'Hair colour' },
            { index: 3, label: 'Skin colour' },
            { index: 4, label: 'Eye colour' },
          ],
        },
      },
    },
  },
  paletteCatalog: {
    arts: {
      '7': {
        hairPaletteIndex: 2,
        beardPaletteIndex: 2,
        skinPaletteIndex: 3,
        palettes: [
          {
            index: 2,
            options: [
              { value: 0, color: '#110000' },
              { value: 1, color: '#d04020' },
            ],
          },
          {
            index: 3,
            options: [
              { value: 0, color: '#201010' },
              { value: 1, color: '#c08060' },
            ],
          },
          {
            index: 4,
            options: [
              { value: 0, color: '#201010' },
              { value: 1, color: '#40a0e0' },
            ],
          },
        ],
      },
    },
  },
  partLocations: {
    headA: { name: 'base_head_a_01.figpart', locations: [20] },
    headB: { name: 'base_head_b_01.figpart', locations: [20] },
    hairA: { name: 'base_hair_a_01.figpart', locations: [21] },
    hairB: { name: 'base_hair_b_01.figpart', locations: [21] },
  },
  figurePartVariants: {},
};

const character = {
  id: '645193',
  name: 'Emissary',
  career: Career.KnightOfTheBlazingSun,
  race: Race.Empire,
  gender: Gender.Male,
  modelId: 30,
  appearanceTraits: [1, 1, 1, 1, 1],
  showHelm: false,
  showCloak: true,
  showCloakHeraldry: false,
  items: [],
} as unknown as NonNullable<GetCharacterArmoryQuery['character']>;

describe('Armory profile preparation from the existing API record', () => {
  it('sets initial weapon placement from the same stance as the idle motion', () => {
    const sword = {
      equipSlot: EquipSlot.MainHand,
      item: { id: '1', modelId: 110 },
    };
    const ranged = {
      equipSlot: EquipSlot.RangedWeapon,
      item: { id: '2', modelId: 220 },
    };
    const weaponSources: ArmoryRenderSources = {
      ...sources,
      heldModels: {
        '110': {
          nifName: 'sword',
          animMatrixId: 1,
          shield: false,
          skeletonHeld: 1,
          skeletonStowed: 7,
        },
        '220': {
          nifName: 'rifle',
          animMatrixId: 14,
          shield: false,
          skeletonHeld: 1,
          skeletonStowed: 8,
        },
      },
      animMatrix: new Map([
        [1, [2]],
        [14, [7]],
      ]),
      animationSet: {
        ...sources.animationSet!,
        lists: {
          hw: { COR_READY: 'melee_idle' },
          ri: { COR_READY: 'rifle_idle' },
        },
      },
    };
    const prepare = (items: unknown) =>
      prepareArmoryCharacterRender(
        { ...character, items: items as typeof character.items },
        weaponSources,
      )?.renderer;

    const melee = prepare([sword, ranged]);
    expect(melee?.motion).toBe('melee_idle');
    expect(melee?.heldItems).toMatchObject([
      { model: 'sword', bone: 'Attach_Mainhand', initiallyStowed: false },
      { model: 'rifle', stowBone: 'Stow_BackR', initiallyStowed: true },
    ]);

    const rifleOnly = prepare([ranged]);
    expect(rifleOnly?.motion).toBe('rifle_idle');
    expect(rifleOnly?.heldItems).toMatchObject([
      { model: 'rifle', bone: 'Attach_Mainhand', initiallyStowed: false },
    ]);
  });

  it('uses recorded identity, ordered traits, palettes, visibility and shared renderer preparation', () => {
    const result = prepareArmoryCharacterRender(character, sources);

    expect(result?.identity).toMatchObject({
      characterId: 645193,
      career: Career.KnightOfTheBlazingSun,
      careerId: '10',
      race: 2,
      sex: 1,
      body: 'emm',
      playerBaseBody: 'emm',
      playerBaseAnimationSet: 5,
    });
    expect(result?.orderedTraits).toEqual([
      1,
      1,
      1,
      1,
      1,
      ...Array(10).fill(0),
    ]);
    expect(
      result?.renderer.look.figure.map(({ figurePart }) => figurePart),
    ).toEqual([1, 3, 5]);
    expect(result?.visibility).toMatchObject({
      showHelm: false,
      showCloak: true,
      showCloakHeraldry: false,
    });
    expect(result?.renderer.motion).toBe('em_un_idle.glb');
    expect(result?.renderer.speed).toBe(1);
    expect(result?.renderer.rotate).toBe(false);
  });

  it('returns no renderer snapshot when the character career/body art is unavailable', () => {
    const unavailable = {
      ...character,
      career: 'NOT_A_SUPPORTED_CAREER',
    } as unknown as NonNullable<GetCharacterArmoryQuery['character']>;

    expect(prepareArmoryCharacterRender(unavailable, sources)).toBeNull();
  });

  it('applies viewer-only helm and cloak overrides without changing saved character settings', () => {
    const result = prepareArmoryCharacterRender(character, sources, {
      showHelm: true,
      showCloak: false,
    });

    expect(result?.visibility).toMatchObject({
      showHelm: true,
      showCloak: false,
    });
    expect(character.showHelm).toBe(false);
    expect(character.showCloak).toBe(true);
  });
});
