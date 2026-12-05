import { describe, expect, it } from 'vitest';
import { Career, EquipSlot, Gender } from '@/__generated__/graphql';
import { armorSetGearPreviewUrl } from './armorSetPreview';
import type { ArmorSetSummary } from './armorSetSummary';

const set = {
  pieces: [
    { id: '1', slot: EquipSlot.Helm },
    { id: '2', slot: EquipSlot.Body },
    { id: '3', slot: EquipSlot.EitherHand },
    { id: '4', slot: EquipSlot.Trophy1 },
    { id: '5', slot: EquipSlot.Trophy2 },
  ],
} as ArmorSetSummary;

describe('armor set Gear Preview links', () => {
  it('opens the selected career with the set pieces as URL-backed preview overrides', () => {
    const url = armorSetGearPreviewUrl(
      '2340355',
      Career.IronBreaker,
      Gender.Male,
      set,
    );
    expect(url).toContain('/character/2340355/gear-preview#gearpreview=');
    const parameters = new URLSearchParams(url.split('#gearpreview=')[1]);
    expect(parameters.get('career')).toBe(Career.IronBreaker);
    expect(parameters.get('gender')).toBe('1');
    expect(parameters.get('identity')).toBe('custom');
    expect(parameters.get('backdrop')).toBe('dark');
    expect(parameters.get(`item_${EquipSlot.Helm}`)).toBe('1');
    expect(parameters.get(`item_${EquipSlot.Body}`)).toBe('2');
    expect(parameters.get(`item_${EquipSlot.MainHand}`)).toBe('3');
    expect(parameters.get(`item_${EquipSlot.Trophy1}`)).toBe('4');
    expect(parameters.get(`item_${EquipSlot.Trophy2}`)).toBe('5');
  });
});
