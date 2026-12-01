import type { CharacterArt, CharacterArtData } from './types';
import type { PartDyes } from './dyes';
import { packedBytes } from './dyes';
import type { FigureBody } from './figurePartDyes';

/** A figure part of an art: its name (the figleaf source file without ".figpart") and locations */
export type ArtPart = { name: string; locations: number[] };

/** A character art with what its parts are called and where they are drawn */
export type CreatureArt = { art: CharacterArt; parts: Map<number, ArtPart> };

/** Words in part names, and what a group of such parts is */
const groupKinds: [RegExp, string][] = [
  [/_body_/, 'Body'],
  [/_head_/, 'Head'],
  [/_hair_/, 'Hair'],
  [/_beard_/, 'Beard'],
  [/_hacc_/, 'Head accessory'],
  [/_bacc_/, 'Body accessory'],
  [/_ears?_/, 'Ears'],
  [/_tusks?_/, 'Tusks'],
  [/_earrings?_/, 'Earrings'],
  [/_(?:jewelry|jewellery)_/, 'Jewellery'],
  [/_(?:paint|warpaint|tattoo)_/, 'Paint'],
  [/_horns?_/, 'Horns'],
  [/_eyes?_/, 'Eyes'],
  [/_brows?_/, 'Brows'],
  [/_(?:mustache|moustache)_/, 'Moustache'],
];

const kindOf = (name: string) =>
  groupKinds.find(([pattern]) => pattern.test(`_${name}_`))?.[1];

/** The most common kind among `names`, if any has one */
const commonKind = (names: string[]) => {
  const counts = new Map<string, number>();
  for (const name of names) {
    const kind = kindOf(name);
    if (kind != null) {
      counts.set(kind, (counts.get(kind) ?? 0) + 1);
    }
  }
  return [...counts.entries()].toSorted((a, b) => b[1] - a[1])[0]?.[0];
};

export type TraitOption = {
  value: number;
  part?: string;
  availableAtCreation: boolean;
};
export type TraitChoice = {
  /** The trait byte the choice is */
  index: number;
  label: string;
  /** A part choice group's options, the figure parts it can draw */
  options?: TraitOption[];
  /** A colour choice's options, each a CSS colour */
  colours?: { value: number; colour: string; availableAtCreation: boolean }[];
};

/** Bytes R, G, B and strength from the low byte up, as a CSS colour */
export const packedRgb = (packed: number) =>
  `#${[0, 8, 16].map((shift) => ((packed >>> shift) & 0xff).toString(16).padStart(2, '0')).join('')}`;

/**
 * The trait bytes of an art and what each chooses: byte g picks the option of part choice group g,
 * and the bytes after the groups the colour choices'. Only the first 15 bytes are sent.
 */
export const traitChoices = ({ art, parts }: CreatureArt): TraitChoice[] => {
  const choices: TraitChoice[] = art.partChoices.map((group, index) => {
    const options: TraitOption[] = Array.from(
      { length: group.optionCount },
      (_, value) => {
        const data = art.figureParts.find(
          (part) => part.choiceGroup === index && part.choiceOption === value,
        );
        return {
          value,
          part:
            data == null ? undefined : parts.get(data.figurePartIndex)?.name,
          availableAtCreation: data?.availableAtCreation ?? false,
        };
      },
    );
    const kind = commonKind(
      options.flatMap((option) => (option.part == null ? [] : [option.part])),
    );
    return { index, label: kind ?? `Group ${index}`, options };
  });
  art.colorChoices.forEach((choice, j) => {
    // A colour choice is named after the parts it dyes
    const users = art.figureParts.filter(
      (part) => part.colorChoiceA === j || part.colorChoiceB === j,
    );
    const kinds = users.map((part) =>
      kindOf(parts.get(part.figurePartIndex)?.name ?? ''),
    );
    const firstKind = kinds.find((kind) => kind != null);
    let label = `Colour ${j + 1}`;
    if (kinds.some((kind) => kind === 'Hair' || kind === 'Beard')) {
      label = 'Hair colour';
    } else if (kinds.includes('Body')) {
      label = 'Skin colour';
    } else if (firstKind != null) {
      // Not the skin: a head's second dye (the eyes on the player arts), an accessory's...
      const dyeB = users.every((part) => part.colorChoiceA !== j);
      label = `${firstKind} colour${dyeB ? ' (dye B)' : ''}`;
    }
    choices.push({
      index: art.partChoices.length + j,
      label,
      colours: art.colorEntries
        .slice(choice.firstEntry, choice.firstEntry + choice.entryCount)
        .map((entry, value) => ({
          value,
          colour: packedRgb(entry.diffuse),
          availableAtCreation: entry.availableAtCreation,
        })),
    });
  });
  return choices.filter((choice) => choice.index < 15);
};

/** A part drawn for a look: its name and the body locations it supplies */
export type LookPart = { part: string; locations: number[] };

/** A figure part (figleaf figure part id) the art draws, with the dyes the look gives it */
export type FigureUse = { figurePart: number; dyes: PartDyes };

/**
 * The parts the art's choice groups draw with these traits, and the body locations they decide.
 * Every location an option of a group can supply is the look's: each goes to the drawn part with
 * the fewest locations, as a hair or beard is drawn over the head's own scalp and chin; a location
 * no drawn part has is left empty. `figure` is every part the art draws, in order, dyed by the
 * colour choices, on the art's race and gender (`body`).
 */
export type TraitLook = {
  decided: number[];
  parts: LookPart[];
  figure: FigureUse[];
  body: FigureBody;
  /** All visible equipment state requests, ordered so the last nonzero nibble wins. */
  variantRequests?: number[];
  /** Restored per-atlas material tint for skin-only player base textures. */
  skinPaletteTints?: Record<
    string,
    readonly [number, number, number] | undefined
  >;
  /** Selected source parts that contribute atlas decals but have no published GLB on any body. */
  decalOnlyParts?: string[];
};

/** WAR's Mersenne Twister (MT19937): the 32-bit numbers it draws from `seed` */
const mt19937 = (seed: number) => {
  const state = new Uint32Array(624);
  state[0] = seed >>> 0;
  for (let i = 1; i < 624; i++) {
    const previous = state[i - 1]!;
    state[i] = Math.imul(1_812_433_253, previous ^ (previous >>> 30)) + i;
  }
  let index = 624;
  return () => {
    if (index >= 624) {
      for (let i = 0; i < 624; i++) {
        const y =
          (state[i]! & 0x80_00_00_00) | (state[(i + 1) % 624]! & 0x7f_ff_ff_ff);
        state[i] =
          state[(i + 397) % 624]! ^ (y >>> 1) ^ (y & 1 ? 0x99_08_b0_df : 0);
      }
      index = 0;
    }
    let y = state[index++]!;
    y ^= y >>> 11;
    y ^= (y << 7) & 0x9d_2c_56_80;
    y ^= (y << 15) & 0xef_c6_00_00;
    y ^= y >>> 18;
    return y >>> 0;
  };
};

/**
 * The trait bytes that show the look a creature draws for itself when it is not sent its traits,
 * as WAR.exe draws it (Entity__InitializeAnimationVariation): a Mersenne Twister seeded from the
 * low nibbles of the first eight traits (all 0 for the published models) picks each part choice
 * group's option, then each colour choice's, 255 for a choice without options
 */
export const drawnTraits = (art: CharacterArt, traits: number[] = []) => {
  let seed = 0;
  for (let i = 0; i < 8; i++) {
    seed += ((traits[i] ?? 0) & 0xf) << (4 * i);
  }
  const next = mt19937(seed);
  const counts = [
    ...art.partChoices
      .filter((choice) => choice.sharedRowGroup < 0)
      .map((c) => c.optionCount),
    ...art.colorChoices.map((choice) => choice.entryCount),
  ];
  return counts
    .map((count) => (count === 0 ? 0xff : next() % count))
    .slice(0, 15);
};

/**
 * A drawn part's dyes: each dye's colour choice's entry picked by its trait byte (the bytes after
 * the groups'; an option past the choice's entries picks its first, 255 none), else the part's own
 */
const lookDyes = (
  art: CharacterArt,
  data: CharacterArtData,
  traits: number[],
): PartDyes => {
  const dye = (choice: number, ownDiffuse: number, ownSpecular: number) => {
    const colorChoice = art.colorChoices[choice];
    const index = art.partChoices.length + choice;
    const option = index < 15 ? (traits[index] ?? 0) : 0;
    const entry =
      choice < 0 || colorChoice == null || option === 0xff
        ? undefined
        : art.colorEntries[
            colorChoice.firstEntry +
              (option < colorChoice.entryCount ? option : 0)
          ];
    return {
      diffuse: packedBytes(entry?.diffuse ?? ownDiffuse),
      specular: packedBytes(entry?.specular ?? ownSpecular),
    };
  };
  const a = dye(data.colorChoiceA, data.diffuseA, data.specularA);
  const b = dye(data.colorChoiceB, data.diffuseB, data.specularB);
  return {
    diffuse: [...a.diffuse, ...b.diffuse],
    specular: [...a.specular, ...b.specular],
  };
};

export const traitLook = (
  { art, parts }: CreatureArt,
  traits: number[],
): TraitLook => {
  const decided = new Set<number>();
  for (const data of art.figureParts) {
    if (data.choiceGroup >= 0) {
      for (const location of parts.get(data.figurePartIndex)?.locations ?? []) {
        decided.add(location);
      }
    }
  }
  const drawn = art.figureParts.filter(
    (data) =>
      data.figurePartIndex >= 0 &&
      (data.choiceGroup < 0 ||
        data.choiceOption === (traits[data.choiceGroup] ?? 0)),
  );
  const owners = new Map<number, { part: string; size: number }>();
  for (const data of drawn) {
    const part = parts.get(data.figurePartIndex);
    for (const location of part?.locations ?? []) {
      const owner = owners.get(location);
      if (
        decided.has(location) &&
        part != null &&
        (owner == null || part.locations.length <= owner.size)
      ) {
        owners.set(location, { part: part.name, size: part.locations.length });
      }
    }
  }
  const byPart = new Map<string, number[]>();
  for (const [location, owner] of owners) {
    byPart.set(owner.part, [...(byPart.get(owner.part) ?? []), location]);
  }
  return {
    decided: [...decided].toSorted((a, b) => a - b),
    parts: [...byPart].map(([part, locations]) => ({
      part,
      locations: locations.toSorted((a, b) => a - b),
    })) satisfies LookPart[],
    figure: drawn.map((data) => ({
      figurePart: data.figurePartIndex,
      dyes: lookDyes(art, data, traits),
    })),
    body: { race: art.race, gender: art.gender },
  };
};
