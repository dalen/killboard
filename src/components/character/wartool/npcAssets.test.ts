import { expect, it } from 'vitest';
import { EquipSlot } from '@/__generated__/graphql';
import { appearanceSlotByEquipSlot, wornRank } from './npcAssets';

it('maps all existing Gear Preview model slots to their WAR packet IDs', () => {
  expect(appearanceSlotByEquipSlot).toEqual({
    [EquipSlot.MainHand]: 10,
    [EquipSlot.OffHand]: 11,
    [EquipSlot.RangedWeapon]: 12,
    [EquipSlot.Body]: 20,
    [EquipSlot.Gloves]: 21,
    [EquipSlot.Boots]: 22,
    [EquipSlot.Helm]: 23,
    [EquipSlot.Shoulder]: 24,
    [EquipSlot.Back]: 27,
    [EquipSlot.Belt]: 28,
  });
});

it('paints worn armor in the native appearance slot order', () => {
  const slots = [
    EquipSlot.Helm,
    EquipSlot.Shoulder,
    EquipSlot.Body,
    EquipSlot.Gloves,
    EquipSlot.Belt,
    EquipSlot.Boots,
    EquipSlot.Back,
  ];
  const paintOrder = slots.toSorted(
    (a, b) =>
      wornRank(appearanceSlotByEquipSlot[a]) -
      wornRank(appearanceSlotByEquipSlot[b]),
  );
  expect(paintOrder).toEqual([
    EquipSlot.Back,
    EquipSlot.Body,
    EquipSlot.Boots,
    EquipSlot.Gloves,
    EquipSlot.Shoulder,
    EquipSlot.Belt,
    EquipSlot.Helm,
  ]);
});
