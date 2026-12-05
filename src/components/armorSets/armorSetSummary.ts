import {
  type Career,
  EquipSlot,
  type ItemRarity,
  Stat,
} from '@/__generated__/graphql';
import { isPercentage } from '@/utils';
import { playerAccessibleItemOffers } from '@/utils/publicItemCosts';

export type ArmorSetCatalogueRow = {
  id: number;
  tier: number;
  itemIdsByCareer: Partial<Record<Career, string[]>>;
};

export type ArmorSetStatLine = {
  stat: Stat;
  value: number;
  percentage: boolean;
};

export type ArmorSetBonus = {
  itemsRequired: number;
  bonus:
    | { __typename: 'ItemStat'; stat: Stat; value: number; percentage: boolean }
    | { __typename: 'Ability'; description?: string | null };
};

export type ArmorSetCost = {
  price: number;
  requiredItems: readonly {
    count: number;
    item: { id: string; name: string; iconUrl: string };
  }[];
};

export type ArmorSetPiece = {
  id: string;
  name: string;
  iconUrl: string;
  slot: EquipSlot;
  rarity: ItemRarity;
  armor: number;
  levelRequirement: number;
  renownRankRequirement: number;
  careerRestriction: readonly Career[];
  stats: readonly ArmorSetStatLine[];
  soldByVendors?: {
    nodes?: readonly ArmorSetCost[] | null;
  } | null;
  itemSet?: {
    id: string;
    name: string;
    level: number;
    items: readonly { id: string; careerRestriction: readonly Career[] }[];
    bonuses: readonly ArmorSetBonus[];
  } | null;
};

export type ArmorSetTotals = {
  armor: number;
  stats: Map<Stat, number>;
  otherStats: ArmorSetStatLine[];
  price: number;
  currencies: { id: string; name: string; iconUrl: string; count: number }[];
  /** True when at least one piece has no known vendor cost. */
  costIncomplete: boolean;
};

export type ArmorSetSummary = {
  id: string;
  name: string;
  /** The item set's own level, used to order sets within a tier. */
  level: number;
  tier: number;
  levelRequirement: number;
  renownRankRequirement: number;
  pieces: ArmorSetPiece[];
  /** Total number of pieces in the set usable by the career, including pieces not loaded. */
  memberCount: number;
  bonuses: readonly ArmorSetBonus[];
  /** Flat attribute columns shown for this set, in display order. */
  statColumns: Stat[];
  totals: ArmorSetTotals;
};

export type ArmorSetTier = {
  tier: number;
  sets: ArmorSetSummary[];
};

/** Flat stats that get their own column, in the order they are shown. */
export const ARMOR_SET_STAT_COLUMNS: readonly Stat[] = [
  Stat.Strength,
  Stat.BallisticSkill,
  Stat.Intelligence,
  Stat.Willpower,
  Stat.Toughness,
  Stat.Wounds,
  Stat.Initiative,
  Stat.WeaponSkill,
  Stat.SpiritResistance,
  Stat.ElementalResistance,
  Stat.CorporealResistance,
];

const SLOT_ORDER: readonly EquipSlot[] = [
  EquipSlot.Helm,
  EquipSlot.Shoulder,
  EquipSlot.Back,
  EquipSlot.Body,
  EquipSlot.Gloves,
  EquipSlot.Belt,
  EquipSlot.Boots,
  EquipSlot.Jewellery1,
  EquipSlot.Jewellery2,
  EquipSlot.Jewellery3,
  EquipSlot.Jewellery4,
  EquipSlot.MainHand,
  EquipSlot.OffHand,
  EquipSlot.EitherHand,
  EquipSlot.RangedWeapon,
];

const slotRank = (slot: EquipSlot): number => {
  const index = SLOT_ORDER.indexOf(slot);
  return index === -1 ? SLOT_ORDER.length : index;
};

export const usableByCareer = (
  restrictions: readonly Career[],
  career: Career,
): boolean => restrictions.length === 0 || restrictions.includes(career);

/** Displays a stat as a percentage when the API flags it or the stat is always a percentage. */
export const isPercentStat = (line: {
  stat: Stat;
  percentage: boolean;
}): boolean => line.percentage || isPercentage(line.stat) === '%';

/** Unique catalogue item ids for a career, without the catalogue's "0" placeholders. */
export const catalogueItemIds = (
  catalogue: readonly ArmorSetCatalogueRow[],
  career: Career,
): string[] => [
  ...new Set(
    catalogue
      .flatMap((row) => row.itemIdsByCareer[career] ?? [])
      .filter((id) => id !== '0'),
  ),
];

/** Set members usable by the career that are not among the loaded items. */
export const missingSetMemberIds = (
  items: readonly ArmorSetPiece[],
  career: Career,
): string[] => {
  const loaded = new Set(items.map((item) => item.id));
  return [
    ...new Set(
      items.flatMap(
        (item) =>
          item.itemSet?.items
            .filter((member) =>
              usableByCareer(member.careerRestriction, career),
            )
            .map((member) => member.id)
            .filter((id) => !loaded.has(id)) ?? [],
      ),
    ),
  ];
};

const sumTotals = (
  pieces: readonly ArmorSetPiece[],
  statColumns: readonly Stat[],
): ArmorSetTotals => {
  const stats = new Map<Stat, number>();
  const other = new Map<string, ArmorSetStatLine>();
  const currencies = new Map<
    string,
    { id: string; name: string; iconUrl: string; count: number }
  >();
  let armor = 0;
  let price = 0;
  let costIncomplete = false;

  for (const piece of pieces) {
    armor += piece.armor;
    for (const line of piece.stats) {
      if (statColumns.includes(line.stat) && !isPercentStat(line)) {
        stats.set(line.stat, (stats.get(line.stat) ?? 0) + line.value);
      } else {
        const key = `${line.stat}:${isPercentStat(line)}`;
        const existing = other.get(key);
        other.set(key, {
          stat: line.stat,
          percentage: isPercentStat(line),
          value: (existing?.value ?? 0) + line.value,
        });
      }
    }
    const cost = playerAccessibleItemOffers(piece.soldByVendors?.nodes)[0];
    if (!cost) {
      costIncomplete = true;
      continue;
    }
    price += cost.price;
    for (const required of cost.requiredItems) {
      const existing = currencies.get(required.item.id);
      currencies.set(required.item.id, {
        ...required.item,
        count: (existing?.count ?? 0) + required.count,
      });
    }
  }

  return {
    armor,
    stats,
    otherStats: [...other.values()],
    price,
    currencies: [...currencies.values()],
    costIncomplete,
  };
};

/**
 * Groups a career's set pieces into sets, ordered by tier and then by item
 * set level (ascending). Set membership comes from the item's own set; the
 * catalogue only provides the tier.
 */
export const summarizeArmorSets = (
  catalogue: readonly ArmorSetCatalogueRow[],
  items: readonly ArmorSetPiece[],
  career: Career,
): ArmorSetTier[] => {
  const tierByItemId = new Map<string, number>();
  for (const row of catalogue) {
    for (const id of row.itemIdsByCareer[career] ?? []) {
      if (!tierByItemId.has(id)) tierByItemId.set(id, row.tier);
    }
  }

  const piecesBySet = new Map<string, Map<string, ArmorSetPiece>>();
  for (const item of items) {
    if (!item.itemSet || !usableByCareer(item.careerRestriction, career))
      continue;
    const pieces = piecesBySet.get(item.itemSet.id) ?? new Map();
    pieces.set(item.id, item);
    piecesBySet.set(item.itemSet.id, pieces);
  }

  const sets: ArmorSetSummary[] = [];
  for (const [id, pieceMap] of piecesBySet) {
    const pieces = [...pieceMap.values()].toSorted(
      (left, right) =>
        slotRank(left.slot) - slotRank(right.slot) ||
        left.name.localeCompare(right.name),
    );
    const tiers = pieces
      .map((piece) => tierByItemId.get(piece.id))
      .filter((tier): tier is number => tier !== undefined);
    // Only sets that the catalogue knows about are listed.
    if (tiers.length === 0) continue;

    const itemSet = pieces.find((piece) => piece.itemSet)!.itemSet!;
    const statColumns = ARMOR_SET_STAT_COLUMNS.filter((stat) =>
      pieces.some((piece) =>
        piece.stats.some((line) => line.stat === stat && !isPercentStat(line)),
      ),
    );
    const memberIds = new Set([
      ...pieces.map((piece) => piece.id),
      ...itemSet.items
        .filter((member) => usableByCareer(member.careerRestriction, career))
        .map((member) => member.id),
    ]);

    sets.push({
      id,
      name: itemSet.name,
      level: itemSet.level,
      tier: Math.min(...tiers),
      levelRequirement: Math.max(
        ...pieces.map((piece) => piece.levelRequirement),
      ),
      renownRankRequirement: Math.max(
        ...pieces.map((piece) => piece.renownRankRequirement),
      ),
      pieces,
      memberCount: memberIds.size,
      bonuses: itemSet.bonuses.toSorted(
        (left, right) => left.itemsRequired - right.itemsRequired,
      ),
      statColumns,
      totals: sumTotals(pieces, statColumns),
    });
  }

  const tiers = new Map<number, ArmorSetSummary[]>();
  for (const set of sets) {
    const tierSets = tiers.get(set.tier) ?? [];
    tierSets.push(set);
    tiers.set(set.tier, tierSets);
  }

  return [...tiers.entries()]
    .toSorted(([left], [right]) => left - right)
    .map(([tier, tierSets]) => ({
      tier,
      sets: tierSets.toSorted(
        (left, right) =>
          left.level - right.level ||
          left.levelRequirement - right.levelRequirement ||
          left.renownRankRequirement - right.renownRankRequirement ||
          left.name.localeCompare(right.name),
      ),
    }));
};

export type ArmorSetTableLayout = {
  statColumns: Stat[];
  showRenown: boolean;
  showArmor: boolean;
  showOther: boolean;
  showCost: boolean;
};

export type ArmorSetTableColumnWidths = {
  piece: number;
  number: number;
  armor: number;
  other: number;
  cost: number;
};

/** Percentages share the available table width without forcing desktop overflow. */
export const armorSetTableColumnWidths = (
  layout: ArmorSetTableLayout,
): ArmorSetTableColumnWidths => {
  const widths = {
    piece: 24,
    armor: layout.showArmor ? 6 : 0,
    other: layout.showOther ? 12 : 0,
    cost: layout.showCost ? 13 : 0,
  };
  const numberColumns =
    1 + Number(layout.showRenown) + layout.statColumns.length;
  const number =
    (100 - widths.piece - widths.armor - widths.other - widths.cost) /
    numberColumns;
  return { ...widths, number };
};

/** Columns shared by all set tables on a page, so the tables line up. */
export const armorSetTableLayout = (
  sets: readonly ArmorSetSummary[],
): ArmorSetTableLayout => ({
  statColumns: ARMOR_SET_STAT_COLUMNS.filter((stat) =>
    sets.some((set) => set.statColumns.includes(stat)),
  ),
  showRenown: sets.some((set) => set.renownRankRequirement > 0),
  showArmor: sets.some((set) => set.totals.armor > 0),
  showOther: sets.some((set) => set.totals.otherStats.length > 0),
  showCost: sets.some((set) =>
    set.pieces.some((piece) => (piece.soldByVendors?.nodes?.length ?? 0) > 0),
  ),
});
