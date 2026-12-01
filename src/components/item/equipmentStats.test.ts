import { describe, expect, it } from 'vitest';
import { Stat } from '@/__generated__/graphql';
import { aggregateEquipmentStats } from './equipmentStats';
import type { EquipmentStatsItem } from './equipmentStats';

const statBonus = (itemsRequired: number, stat: Stat, value: number) => ({
  bonus: { __typename: 'ItemStat', percentage: false, stat, value },
  itemsRequired,
});

describe('aggregateEquipmentStats', () => {
  it('sums item and talisman stats, keeping flat and percent apart', () => {
    const items: EquipmentStatsItem[] = [
      {
        stats: [
          { percentage: false, stat: Stat.Strength, value: 20 },
          { percentage: true, stat: Stat.Block, value: 2 },
        ],
        talismans: [
          { stats: [{ percentage: false, stat: Stat.Strength, value: 5 }] },
        ],
      },
      {
        stats: [
          { percentage: false, stat: Stat.Strength, value: 10 },
          { percentage: true, stat: Stat.Block, value: 3 },
        ],
      },
    ];

    const totals = aggregateEquipmentStats(items);

    expect(totals.get(Stat.Strength)).toEqual({ flat: 35, percent: 0 });
    expect(totals.get(Stat.Block)).toEqual({ flat: 0, percent: 5 });
  });

  it('only applies set bonuses once enough pieces are equipped', () => {
    const itemSet = {
      bonuses: [
        statBonus(2, Stat.Wounds, 50),
        statBonus(3, Stat.Toughness, 70),
      ],
      id: 'set-1',
    };
    const items: EquipmentStatsItem[] = [
      { itemSet, stats: [] },
      { itemSet, stats: [] },
    ];

    const totals = aggregateEquipmentStats(items);

    expect(totals.get(Stat.Wounds)).toEqual({ flat: 50, percent: 0 });
    expect(totals.has(Stat.Toughness)).toBe(false);
  });

  it('counts each set separately and applies each bonus once', () => {
    const setA = { bonuses: [statBonus(2, Stat.Wounds, 50)], id: 'a' };
    const setB = { bonuses: [statBonus(2, Stat.Wounds, 30)], id: 'b' };
    const items: EquipmentStatsItem[] = [
      { itemSet: setA, stats: [] },
      { itemSet: setA, stats: [] },
      { itemSet: setA, stats: [] },
      { itemSet: setB, stats: [] },
    ];

    expect(aggregateEquipmentStats(items).get(Stat.Wounds)).toEqual({
      flat: 50,
      percent: 0,
    });
  });

  it('ignores set bonuses that are not numeric stats', () => {
    const itemSet = {
      bonuses: [
        { bonus: { __typename: 'Ability' }, itemsRequired: 1 },
        {
          bonus: {
            __typename: 'ItemStat',
            percentage: true,
            stat: Stat.Block,
            value: 1,
          },
          itemsRequired: 1,
        },
      ],
      id: 'set-1',
    };

    const totals = aggregateEquipmentStats([{ itemSet, stats: [] }]);

    expect([...totals.keys()]).toEqual([Stat.Block]);
    expect(totals.get(Stat.Block)).toEqual({ flat: 0, percent: 1 });
  });
});
