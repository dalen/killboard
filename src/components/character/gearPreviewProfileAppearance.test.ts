import { describe, expect, it } from 'vitest';
import {
  mapImportedAppearanceTraits,
  profileGenderIndex,
  profileRaceIndex,
} from './gearPreviewProfileAppearance';
import { Gender, Race } from '@/__generated__/graphql';

describe('imported profile appearance mapping', () => {
  it('maps raw ordered trait bytes by source feature index and label', () => {
    const traits = [0, 13, 8, 4, 7, 3, 8, 0];
    const mapped = mapImportedAppearanceTraits(
      [
        { index: 0, label: 'Face' },
        { index: 1, label: 'Tattoo' },
        { index: 2, label: 'Hair' },
        { index: 3, label: 'Beard' },
        { index: 4, label: 'Hair colour' },
        { index: 5, label: 'Skin colour' },
        { index: 6, label: 'Eye colour' },
        { index: 7, label: 'Tattoo colour' },
      ],
      traits,
    );

    expect(mapped).toEqual({
      traitOptions: { 0: 0, 1: 13, 2: 8, 3: 4 },
      creatorColors: { 7: 0 },
      hairColor: 7,
      skinColor: 3,
      eyeColor: 8,
    });
    expect(traits).toEqual([0, 13, 8, 4, 7, 3, 8, 0]);
  });

  it('keeps partial arrays short and skips creator fields past their length', () => {
    expect(
      mapImportedAppearanceTraits(
        [
          { index: 0, label: 'Face' },
          { index: 1, label: 'Hair' },
          { index: 2, label: 'Skin colour' },
        ],
        [2],
      ),
    ).toEqual({ traitOptions: { 0: 2 }, creatorColors: {} });
  });

  it('maps API race and gender enums to the client appearance indexes', () => {
    expect(
      [
        Race.Dwarf,
        Race.Empire,
        Race.Chaos,
        Race.HighElf,
        Race.DarkElf,
        Race.Orc,
        Race.Goblin,
      ].map(profileRaceIndex),
    ).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(profileGenderIndex(Gender.Male)).toBe(1);
    expect(profileGenderIndex(Gender.Female)).toBe(2);
  });
});
