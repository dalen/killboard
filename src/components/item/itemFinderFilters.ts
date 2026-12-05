import { EquipSlot, Stat } from '@/__generated__/graphql';
import type {
  ItemFilterInput,
  ItemRarity,
  ItemType,
} from '@/__generated__/graphql';

export const EQUIPMENT_SLOT_PRESETS = {
  armor: [
    EquipSlot.Back,
    EquipSlot.Belt,
    EquipSlot.Body,
    EquipSlot.Boots,
    EquipSlot.Gloves,
    EquipSlot.Helm,
    EquipSlot.Shoulder,
  ],
  weapons: [
    EquipSlot.MainHand,
    EquipSlot.OffHand,
    EquipSlot.EitherHand,
    EquipSlot.RangedWeapon,
    EquipSlot.Standard,
  ],
  accessories: [
    EquipSlot.Jewellery1,
    EquipSlot.Jewellery2,
    EquipSlot.Jewellery3,
    EquipSlot.Jewellery4,
    EquipSlot.Pocket1,
    EquipSlot.Pocket2,
    EquipSlot.Trophy1,
    EquipSlot.Trophy2,
    EquipSlot.Trophy3,
    EquipSlot.Trophy4,
    EquipSlot.Trophy5,
  ],
} as const;

const validValues = <T extends string>(
  values: readonly T[],
  raw: string | null,
) => [
  ...new Set(
    (raw ?? '')
      .split(',')
      .filter((value): value is T => values.includes(value as T)),
  ),
];

export const itemFinderStats = (search: URLSearchParams): Stat[] =>
  validValues(Object.values(Stat), search.get('stat'));

export const itemFinderSlots = (search: URLSearchParams): EquipSlot[] => {
  const preset = search.get('slotPreset');
  if (preset === 'armor') return [...EQUIPMENT_SLOT_PRESETS.armor];
  if (preset === 'weapons') return [...EQUIPMENT_SLOT_PRESETS.weapons];
  if (preset === 'accessories') return [...EQUIPMENT_SLOT_PRESETS.accessories];
  return validValues(Object.values(EquipSlot), search.get('slot'));
};

export const itemFinderFilters = (
  search: URLSearchParams,
  matchingSetItemIds?: readonly string[],
): ItemFilterInput => {
  const text = search.get('query')?.trim();
  const idOrName: ItemFilterInput | undefined = text
    ? /^\d+$/.test(text)
      ? {
          or: [{ id: { eq: text } }, { name: { contains: text } }],
        }
      : { name: { contains: text } }
    : undefined;
  const type = search.get('type');
  const rarity = search.get('rarity');
  const unique = search.get('unique');
  const slots = itemFinderSlots(search);
  const levelRange = numericRange(search, 'levelMin', 'levelMax');
  const renownRange = numericRange(search, 'renownMin', 'renownMax');
  const itemLevelRange = numericRange(search, 'itemLevelMin', 'itemLevelMax');
  const result: ItemFilterInput = {
    ...idOrName,
    ...(type && type !== 'all' ? { type: { eq: type as ItemType } } : {}),
    ...(slots.length === 1
      ? { slot: { eq: slots[0] } }
      : slots.length > 1
        ? { slot: { in: slots } }
        : {}),
    ...(rarity && rarity !== 'all'
      ? { rarity: { eq: rarity as ItemRarity } }
      : {}),
    ...(unique === 'yes' ? { uniqueEquipped: { eq: true } } : {}),
    ...(Object.keys(levelRange).length ? { levelRequirement: levelRange } : {}),
    ...(Object.keys(renownRange).length
      ? { renownRankRequirement: renownRange }
      : {}),
    ...(Object.keys(itemLevelRange).length
      ? { itemLevel: itemLevelRange }
      : {}),
    ...(matchingSetItemIds == null
      ? {}
      : { id: { in: [...matchingSetItemIds] } }),
  };
  return result;
};

const numericRange = (
  search: URLSearchParams,
  minKey: string,
  maxKey: string,
) => {
  const minRaw = search.get(minKey);
  const maxRaw = search.get(maxKey);
  const min = Number(minRaw);
  const max = Number(maxRaw);
  return {
    ...(minRaw && Number.isFinite(min) ? { gte: min } : {}),
    ...(maxRaw && Number.isFinite(max) ? { lte: max } : {}),
  };
};
