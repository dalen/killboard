import { describe, expect, it } from 'vitest';
import armourIndex from '../../../public/gear-preview/old-world-armour-index.v1.json';
import { armourSetDisplayLabel } from './gearPreviewArmourSetLabel';

describe('armour set display names across all careers', () => {
  it('normalizes every shared original-client set name consistently', () => {
    const names = [
      ...new Set(
        Object.values(armourIndex.careers).flatMap((career) =>
          career.sets.map((set) => set.name),
        ),
      ),
    ];

    expect(Object.keys(armourIndex.careers)).toHaveLength(24);
    expect(names).toHaveLength(38);
    expect(
      new Set(names.map((name) => armourSetDisplayLabel([name]))).size,
    ).toBe(38);
    expect(armourSetDisplayLabel(["Decimator's"])).toBe('Decimator');
    expect(armourSetDisplayLabel(['Braggart'])).toBe('Braggart');
  });

  it('keeps every DEV-03 armor family visible across the 24-career index', () => {
    const requiredFamilies = [
      'Ruin',
      'Annihilator',
      'Conqueror',
      'Vanquisher',
      'Invader',
      'Warlord',
      'Sovereign',
    ];

    for (const [careerName, career] of Object.entries(armourIndex.careers)) {
      const labels = new Set(
        career.sets.map((set) => armourSetDisplayLabel([set.name])),
      );
      expect([...labels], careerName).toEqual(
        expect.arrayContaining(requiredFamilies),
      );
    }
  });

  it.each([
    ["Annihilator High Mage's Robes", 'Annihilator'],
    ["Warlord's Guardian Kit", 'Warlord'],
    ["Guardian's Kit of the Beastlord", 'Beastlord'],
    ["High Mage's Robes of Carnage", 'Carnage'],
    ["Braggart's Guardian Kit", 'Braggart'],
    ["Decimator Guardian's Kit", 'Decimator'],
    ['Set of the Savior', 'Savior'],
    ["King's Ransom War Kit", 'Sovereign'],
    ["Annihilator Guardian's Kit", 'Annihilator'],
    ["Guardian's Kit of Ruin", 'Ruin'],
    ["Conqueror's Guardian Kit", 'Conqueror'],
    ['Vanquisher Guardian Kit', 'Vanquisher'],
    ["Invader's Guardian Kit", 'Invader'],
    ["Warlord's Guardian Kit", 'Warlord'],
    ["King's Ransom Guardian's Kit", 'Sovereign'],
    ['War Kit of the Beastlord', 'Beastlord'],
    ['Devastator Battle Kit', 'Devastator'],
  ])('normalizes the API alias %s to %s', (sourceName, expected) => {
    expect(armourSetDisplayLabel([sourceName])).toBe(expected);
  });
});
