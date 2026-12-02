import { describe, expect, it } from 'vitest';
import { armourSetDisplayLabel } from './gearPreviewArmourSetLabel';

describe('armourSetDisplayLabel', () => {
  it.each([
    ["Decimator's", 'Braggart / Decimator'],
    ['Set of Carnage', 'Carnage'],
    ['Challenger', 'Challenger'],
    ["Tracker's", 'Tracker'],
    ["Devastator's", 'Devastator / Duelist'],
    ["Stalker's", 'Stalker'],
    ['Dominator', 'Conqueror / Dominator'],
    ['Redeye', 'Redeye'],
    ['Bloodlord', 'Bloodlord'],
    ['Onslaught', 'Onslaught'],
    ['Oppressor', 'Vanquisher / Oppressor'],
    ["Sentinel's", 'Sentinel'],
    ["Invader's", 'Invader'],
    ['Darkpromise', 'Darkpromise'],
    ['Victorious', 'Triumphant / Victorious'],
    ["Warlord's", 'Warlord'],
  ])('displays %s as %s', (sourceName, label) => {
    expect(armourSetDisplayLabel([sourceName])).toBe(label);
  });

  it('coalesces labels when visually identical sets have multiple source names', () => {
    expect(
      armourSetDisplayLabel(['Devastator’s', 'Duelist / Devastator']),
    ).toBe('Devastator / Duelist');
  });

  it('coalesces the source guardian-kit names into the requested family labels', () => {
    expect(
      armourSetDisplayLabel([
        "Braggart's Guardian Kit",
        'Braggart',
        "Decimator's",
      ]),
    ).toBe('Braggart / Decimator');
    expect(
      armourSetDisplayLabel(['Guardian’s Kit of Carnage', 'Set of Carnage']),
    ).toBe('Carnage');
  });

  it('keeps the existing display labels for other armour families', () => {
    expect(armourSetDisplayLabel(['Set of the Savior', 'Keeper'])).toBe(
      'Savior / Keeper',
    );
  });
});
