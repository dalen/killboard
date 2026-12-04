import { describe, expect, it } from 'vitest';
import { weaponSetDisplayLabel } from './gearPreviewWeaponSetLabel';

describe('weapon set display names', () => {
  it.each([
    [
      'one-handed',
      'Dwarven Axe',
      'Dwarf Beer Shield',
      'One-handed · Dwarven Axe + Dwarf Beer Shield',
    ],
    ['two-handed', 'Lucky Pickaxe', undefined, 'Two-handed · Lucky Pickaxe'],
    [
      'ranged',
      "Me Ancestor's Ol' Rifle",
      undefined,
      "Ranged · Me Ancestor's Ol' Rifle",
    ],
    ['melee', 'Sword', undefined, 'Melee · Sword'],
  ] as const)(
    'formats %s loadouts with consistent kind labels',
    (kind, main, off, expected) => {
      expect(weaponSetDisplayLabel(kind, main, off)).toBe(expected);
    },
  );
});
