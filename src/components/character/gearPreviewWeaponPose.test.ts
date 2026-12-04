import { describe, expect, it } from 'vitest';
import { weaponStancesForEquipment } from './gearPreviewWeaponPose';

const lookup = (main: number, off: number) =>
  new Map([
    ['2:3', 'hws'],
    ['4:0', 'ar'],
    ['8:0', 'ga'],
  ]).get(`${main}:${off}`);

describe('weapon stance choices for equipped weapon kinds', () => {
  const available = ['un', 'core', 'hw', 'hws', 'ar', 'ga', 'gs', 'fly'];

  it('keeps only the current melee and ranged matrix stances', () => {
    expect(weaponStancesForEquipment(2, 3, 4, available, lookup)).toEqual([
      'hws',
      'ar',
    ]);
  });

  it('does not offer unrelated, core, or flight stances with a weapon equipped', () => {
    expect(weaponStancesForEquipment(8, 0, 0, available, lookup)).toEqual([
      'ga',
    ]);
    expect(weaponStancesForEquipment(2, 3, 0, available, lookup)).toEqual([
      'hws',
    ]);
  });

  it('keeps only unarmed when the character has no equipped weapon', () => {
    expect(weaponStancesForEquipment(0, 0, 0, available, lookup)).toEqual([
      'un',
    ]);
  });
});
