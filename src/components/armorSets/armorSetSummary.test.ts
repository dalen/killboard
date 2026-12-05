import { describe, expect, it } from 'vitest';
import { Career, EquipSlot, ItemRarity, Stat } from '@/__generated__/graphql';
import {
  type ArmorSetCatalogueRow,
  type ArmorSetPiece,
  armorSetTableColumnWidths,
  armorSetTableLayout,
  catalogueItemIds,
  missingSetMemberIds,
  summarizeArmorSets,
} from './armorSetSummary';

const warCrest = { id: '208470', name: 'War Crest', iconUrl: 'crest.png' };

const setInfo = (
  id: string,
  name: string,
  memberIds: string[],
  career: Career = Career.SwordMaster,
  level = 10,
): ArmorSetPiece['itemSet'] => ({
  id,
  name,
  level,
  items: memberIds.map((memberId) => ({
    id: memberId,
    careerRestriction: [career],
  })),
  bonuses: [
    {
      itemsRequired: 3,
      bonus: {
        __typename: 'Ability',
        description: 'On Hit: something happens.',
      },
    },
    {
      itemsRequired: 2,
      bonus: {
        __typename: 'ItemStat',
        stat: Stat.Toughness,
        value: 47,
        percentage: false,
      },
    },
  ],
});

const piece = (overrides: Partial<ArmorSetPiece>): ArmorSetPiece => ({
  id: '1',
  name: 'Piece',
  iconUrl: 'icon.png',
  slot: EquipSlot.Body,
  rarity: ItemRarity.VeryRare,
  armor: 100,
  levelRequirement: 10,
  renownRankRequirement: 0,
  careerRestriction: [Career.SwordMaster],
  stats: [],
  soldByVendors: { nodes: [] },
  itemSet: null,
  ...overrides,
});

const catalogue: ArmorSetCatalogueRow[] = [
  {
    id: 1,
    tier: 3,
    itemIdsByCareer: {
      [Career.SwordMaster]: ['10', '11', '0'],
      [Career.WhiteLion]: ['20'],
    },
  },
  {
    id: 2,
    tier: 1,
    itemIdsByCareer: { [Career.SwordMaster]: ['30', '11'] },
  },
];

describe('catalogueItemIds', () => {
  it('returns unique ids for the career without placeholders', () => {
    expect(catalogueItemIds(catalogue, Career.SwordMaster)).toEqual([
      '10',
      '11',
      '30',
    ]);
    expect(catalogueItemIds(catalogue, Career.Chosen)).toEqual([]);
  });
});

describe('missingSetMemberIds', () => {
  it('lists usable set members that were not loaded', () => {
    const itemSet = setInfo('500', 'Kit', ['10', '11', '12']);
    itemSet!.items = [
      ...itemSet!.items,
      { id: '13', careerRestriction: [Career.WhiteLion] },
      { id: '14', careerRestriction: [] },
    ];
    expect(
      missingSetMemberIds(
        [piece({ id: '10', itemSet }), piece({ id: '11', itemSet })],
        Career.SwordMaster,
      ),
    ).toEqual(['12', '14']);
  });
});

describe('summarizeArmorSets', () => {
  const devastator = setInfo('500', "Devastator Defender's Kit", [
    '10',
    '11',
    '12',
  ]);
  const items = [
    piece({
      id: '10',
      name: 'Devastator Platecoat',
      slot: EquipSlot.Body,
      armor: 571,
      levelRequirement: 29,
      renownRankRequirement: 29,
      stats: [
        { stat: Stat.Toughness, value: 26, percentage: false },
        { stat: Stat.Block, value: 1, percentage: false },
      ],
      soldByVendors: {
        nodes: [{ price: 0, requiredItems: [{ count: 61, item: warCrest }] }],
      },
      itemSet: devastator,
    }),
    piece({
      id: '11',
      name: 'Devastator Taen',
      slot: EquipSlot.Helm,
      armor: 488,
      levelRequirement: 28,
      renownRankRequirement: 28,
      stats: [
        { stat: Stat.Toughness, value: 25, percentage: false },
        { stat: Stat.Wounds, value: 13, percentage: false },
        { stat: Stat.Block, value: 2, percentage: false },
      ],
      soldByVendors: {
        nodes: [{ price: 500, requiredItems: [{ count: 50, item: warCrest }] }],
      },
      itemSet: devastator,
    }),
    // A loaded piece from another set the career cannot use is ignored.
    piece({
      id: '20',
      careerRestriction: [Career.WhiteLion],
      itemSet: setInfo('600', 'Lion Kit', ['20'], Career.WhiteLion),
    }),
    // An extra live set member outside the catalogue joins its set.
    piece({
      id: '12',
      name: 'Devastator Girdment',
      slot: EquipSlot.Belt,
      armor: 0,
      levelRequirement: 27,
      itemSet: devastator,
    }),
    piece({
      id: '30',
      name: 'Braggart Platecoat',
      levelRequirement: 8,
      itemSet: setInfo('700', "Braggart's Defender Kit", ['30']),
    }),
  ];

  const tiers = summarizeArmorSets(catalogue, items, Career.SwordMaster);

  it('groups sets by catalogue tier in ascending order', () => {
    expect(
      tiers.map(({ tier, sets }) => [tier, sets.map((set) => set.id)]),
    ).toEqual([
      [1, ['700']],
      [3, ['500']],
    ]);
  });

  it('orders pieces by paper-doll slot and summarises the set', () => {
    const set = tiers[1].sets[0];
    expect(set.pieces.map((entry) => entry.id)).toEqual(['11', '10', '12']);
    expect(set.levelRequirement).toBe(29);
    expect(set.renownRankRequirement).toBe(29);
    expect(set.memberCount).toBe(3);
    expect(set.bonuses.map((bonus) => bonus.itemsRequired)).toEqual([2, 3]);
  });

  it('totals stat columns, other stats, armor and costs', () => {
    const set = tiers[1].sets[0];
    expect(set.statColumns).toEqual([Stat.Toughness, Stat.Wounds]);
    expect(set.totals.armor).toBe(1059);
    expect(Object.fromEntries(set.totals.stats)).toEqual({
      [Stat.Toughness]: 51,
      [Stat.Wounds]: 13,
    });
    expect(set.totals.otherStats).toEqual([
      { stat: Stat.Block, value: 3, percentage: true },
    ]);
    expect(set.totals.price).toBe(500);
    expect(set.totals.currencies).toEqual([{ ...warCrest, count: 111 }]);
    expect(set.totals.costIncomplete).toBe(true);
  });

  it('skips sets the catalogue does not list', () => {
    const unlisted = summarizeArmorSets(
      catalogue,
      [piece({ id: '99', itemSet: setInfo('800', 'Other Kit', ['99']) })],
      Career.SwordMaster,
    );
    expect(unlisted).toEqual([]);
  });

  it('shares one column layout across all sets', () => {
    const layout = armorSetTableLayout(tiers.flatMap(({ sets }) => sets));
    expect(layout).toEqual({
      statColumns: [Stat.Toughness, Stat.Wounds],
      showRenown: true,
      showArmor: true,
      showOther: true,
      showCost: true,
    });
  });

  it('fits the shared columns into the available table width', () => {
    const layout = armorSetTableLayout(tiers.flatMap(({ sets }) => sets));
    const widths = armorSetTableColumnWidths(layout);
    const numberColumns =
      1 + Number(layout.showRenown) + layout.statColumns.length;
    expect(
      widths.piece +
        widths.armor +
        widths.other +
        widths.cost +
        widths.number * numberColumns,
    ).toBeCloseTo(100);
    expect(widths.piece).toBeGreaterThan(0);
    expect(widths.number).toBeGreaterThan(0);
  });
});

describe('summarizeArmorSets ordering', () => {
  it('orders lower renown requirements before higher requirements', () => {
    const tierCatalogue: ArmorSetCatalogueRow[] = [
      {
        id: 1,
        tier: 4,
        itemIdsByCareer: { [Career.SwordMaster]: ['1', '2'] },
      },
    ];
    const sets = summarizeArmorSets(
      tierCatalogue,
      [
        piece({
          id: '1',
          levelRequirement: 40,
          renownRankRequirement: 73,
          itemSet: setInfo('a', 'Warlord', ['1'], Career.SwordMaster, 80),
        }),
        piece({
          id: '2',
          levelRequirement: 40,
          renownRankRequirement: 78,
          itemSet: setInfo('b', 'Sovereign', ['2'], Career.SwordMaster, 70),
        }),
      ],
      Career.SwordMaster,
    );
    expect(
      sets[0].sets.map((set) => [
        set.name,
        set.level,
        set.renownRankRequirement,
      ]),
    ).toEqual([
      ['Warlord', 80, 73],
      ['Sovereign', 70, 78],
    ]);
  });

  it('preserves item set level ordering when renown requirements tie', () => {
    const tierCatalogue: ArmorSetCatalogueRow[] = [
      {
        id: 1,
        tier: 4,
        itemIdsByCareer: { [Career.SwordMaster]: ['1', '2', '3'] },
      },
    ];
    const sets = summarizeArmorSets(
      tierCatalogue,
      [
        piece({
          id: '1',
          renownRankRequirement: 78,
          itemSet: setInfo('a', 'Sovereign', ['1'], Career.SwordMaster, 70),
        }),
        piece({
          id: '2',
          renownRankRequirement: 78,
          itemSet: setInfo('b', 'Conqueror', ['2'], Career.SwordMaster, 50),
        }),
        piece({
          id: '3',
          renownRankRequirement: 78,
          itemSet: setInfo('c', 'Ruin', ['3'], Career.SwordMaster, 55),
        }),
      ],
      Career.SwordMaster,
    );
    expect(sets[0].sets.map((set) => set.name)).toEqual([
      'Conqueror',
      'Ruin',
      'Sovereign',
    ]);
  });
});
