import { EquipSlot, Gender } from '@/__generated__/graphql';
import type { Career } from '@/__generated__/graphql';
import type { ArmorSetSummary } from './armorSetSummary';

const previewSlots = new Set<EquipSlot>([
  EquipSlot.Event,
  EquipSlot.Back,
  EquipSlot.Belt,
  EquipSlot.Body,
  EquipSlot.Boots,
  EquipSlot.Gloves,
  EquipSlot.Helm,
  EquipSlot.Jewellery1,
  EquipSlot.Jewellery2,
  EquipSlot.Jewellery3,
  EquipSlot.Jewellery4,
  EquipSlot.MainHand,
  EquipSlot.OffHand,
  EquipSlot.RangedWeapon,
  EquipSlot.Shoulder,
  EquipSlot.Standard,
  EquipSlot.Trophy1,
  EquipSlot.Trophy2,
  EquipSlot.Trophy3,
  EquipSlot.Trophy4,
  EquipSlot.Trophy5,
  EquipSlot.Pocket1,
  EquipSlot.Pocket2,
]);

const previewSlot = (slot: EquipSlot): EquipSlot | undefined => {
  if (slot === EquipSlot.EitherHand) return EquipSlot.MainHand;
  return previewSlots.has(slot) ? slot : undefined;
};

/** Create a Gear Preview deep link that hydrates the selected set as local overrides. */
export const armorSetGearPreviewUrl = (
  characterId: string,
  career: Career,
  gender: Gender,
  set: Pick<ArmorSetSummary, 'pieces'>,
): string => {
  const hash = new URLSearchParams({
    career,
    gender: gender === Gender.Female ? '2' : '1',
    identity: 'custom',
    backdrop: 'dark',
  });
  const seen = new Set<EquipSlot>();
  for (const piece of set.pieces) {
    const slot = previewSlot(piece.slot);
    if (!slot || seen.has(slot)) continue;
    hash.set(`item_${slot}`, piece.id);
    seen.add(slot);
  }
  return `/character/${encodeURIComponent(characterId)}/gear-preview#gearpreview=${hash.toString()}`;
};
