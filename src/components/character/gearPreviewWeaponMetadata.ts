import type { EquipSlot } from '@/__generated__/graphql';

export type HeldItemMetadata = [
  careerMask: number,
  skillFlags: number,
  typeId: number,
  slotId: number,
  twoHanded: boolean,
];

export const getDefinedWeaponStance = (
  csv: string | undefined,
  mainKind: number,
  offKind: number,
  stanceById: Record<number, string>,
): string | undefined => {
  if (!csv) return undefined;
  const row = csv
    .split(/\r?\n/)
    .find((line) => Number(line.split(',')[1]) === mainKind);
  if (!row) return undefined;
  const rawWieldId = row.split(',')[2 + offKind];
  if (rawWieldId == null || rawWieldId.trim() === '') return undefined;
  const wieldId = Number(rawWieldId);
  if (!Number.isInteger(wieldId)) return undefined;
  const stance = stanceById[wieldId];
  return stance && stance !== 'un' ? stance : undefined;
};

const slotIdByEquipSlot: Partial<Record<EquipSlot, number>> = {
  MAIN_HAND: 10,
  OFF_HAND: 11,
  RANGED_WEAPON: 12,
  EITHER_HAND: 13,
};

export const heldItemMatchesWeaponKind = (
  metadata: HeldItemMetadata | undefined,
  careerLineId: number,
  itemSlot: EquipSlot,
  allowedSlots: readonly EquipSlot[],
  expectedTwoHanded?: boolean,
): boolean => {
  if (!metadata || !allowedSlots.includes(itemSlot)) return false;
  const [careerMask, , , slotId, twoHanded] = metadata;
  const careerBit = careerLineId > 0 ? 1 << (careerLineId - 1) : 0;
  return (
    (careerMask === 0 || (careerBit !== 0 && (careerMask & careerBit) !== 0)) &&
    slotIdByEquipSlot[itemSlot] === slotId &&
    (expectedTwoHanded == null || twoHanded === expectedTwoHanded)
  );
};
