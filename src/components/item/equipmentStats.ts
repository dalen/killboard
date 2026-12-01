import type { Stat } from '@/__generated__/graphql';

export type EquipmentStatLine = {
  stat: Stat;
  value: number;
  percentage: boolean;
};

type EquipmentSetBonus = {
  itemsRequired: number;
  bonus: {
    __typename?: string;
    stat?: Stat;
    value?: number;
    percentage?: boolean;
  };
};

export type EquipmentStatsItem = {
  stats: readonly EquipmentStatLine[];
  talismans?: readonly { stats: readonly EquipmentStatLine[] }[];
  itemSet?: {
    id: string;
    bonuses: readonly EquipmentSetBonus[];
  } | null;
};

export type EquipmentStatTotal = { flat: number; percent: number };

/** Matches the Armory calculation: item and talisman stats plus earned numeric set bonuses. */
export const aggregateEquipmentStats = (
  items: readonly EquipmentStatsItem[],
): Map<Stat, EquipmentStatTotal> => {
  const totals = new Map<Stat, EquipmentStatTotal>();
  const addStat = (stat: Stat, value: number, percentage: boolean): void => {
    const total = totals.get(stat) ?? { flat: 0, percent: 0 };
    if (percentage) total.percent += value;
    else total.flat += value;
    totals.set(stat, total);
  };

  for (const item of items) {
    for (const stat of item.stats)
      addStat(stat.stat, stat.value, stat.percentage);
    for (const talisman of item.talismans ?? []) {
      for (const stat of talisman.stats) {
        addStat(stat.stat, stat.value, stat.percentage);
      }
    }
  }

  const sets = new Map<
    string,
    { count: number; bonuses: readonly EquipmentSetBonus[] }
  >();
  for (const item of items) {
    if (!item.itemSet) continue;
    const existing = sets.get(item.itemSet.id);
    sets.set(item.itemSet.id, {
      count: (existing?.count ?? 0) + 1,
      bonuses: item.itemSet.bonuses,
    });
  }
  for (const set of sets.values()) {
    for (const { itemsRequired, bonus } of set.bonuses) {
      if (
        bonus.__typename === 'ItemStat' &&
        bonus.stat &&
        bonus.value != null &&
        bonus.percentage != null &&
        set.count >= itemsRequired
      ) {
        addStat(bonus.stat, bonus.value, bonus.percentage);
      }
    }
  }

  return totals;
};
