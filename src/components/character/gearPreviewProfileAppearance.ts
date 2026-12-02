import { Gender, Race } from '@/__generated__/graphql';

export type ProfileAppearanceFeature = {
  index: number;
  label: string;
};

export type ImportedAppearanceTraits = {
  traitOptions: Record<number, number>;
  creatorColors: Record<number, number>;
  hairColor?: number;
  skinColor?: number;
  eyeColor?: number;
  beardColor?: number;
};

/** Map the API's original ordered trait bytes through the client creator labels. */
export const mapImportedAppearanceTraits = (
  features: readonly ProfileAppearanceFeature[],
  traits: readonly number[],
): ImportedAppearanceTraits => {
  const mapped: ImportedAppearanceTraits = {
    traitOptions: {},
    creatorColors: {},
  };
  for (const feature of features) {
    if (
      !Number.isInteger(feature.index) ||
      feature.index < 0 ||
      feature.index >= traits.length
    )
      continue;
    const value = traits[feature.index];
    if (!Number.isInteger(value) || value < 0 || value > 0xff) continue;
    const label = feature.label.trim().toLowerCase().replace('colour', 'color');
    if (label === 'hair color') mapped.hairColor = value;
    else if (label === 'skin color') mapped.skinColor = value;
    else if (label === 'eye color') mapped.eyeColor = value;
    else if (label === 'beard color') mapped.beardColor = value;
    else if (label.includes('color'))
      mapped.creatorColors[feature.index] = value;
    else mapped.traitOptions[feature.index] = value;
  }
  return mapped;
};

/** Numeric appearance indexes for the source race and gender enums. */
export const profileRaceIndex = (race: Race): number => {
  switch (race) {
    case Race.Dwarf:
      return 1;
    case Race.Empire:
      return 2;
    case Race.Chaos:
      return 3;
    case Race.HighElf:
      return 4;
    case Race.DarkElf:
      return 5;
    case Race.Orc:
      return 6;
    case Race.Goblin:
      return 7;
  }
};

export const profileGenderIndex = (
  gender: Gender | null | undefined,
): number | undefined => {
  switch (gender) {
    case Gender.Male:
      return 1;
    case Gender.Female:
      return 2;
  }
};
