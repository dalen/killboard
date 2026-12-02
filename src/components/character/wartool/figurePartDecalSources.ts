import type { ArtSwitch, FigurePartDecal } from './types';

/** The race and gender indexes used by Figleaf art switches. */
export type FigureBody = { race: number; gender: number; name?: string };

/** An art switch's values in the order of race × 3 + gender (0 other, 1 male, 2 female). */
const switchSlots = [
  'other',
  'male',
  'female',
  ...[
    'dwarf',
    'human',
    'chaosHuman',
    'elf',
    'darkElf',
    'orc',
    'goblin',
    'beastman',
    'skaven',
    'ogre',
    'chaosWarrior',
  ].flatMap((race) => [`${race}Other`, `${race}Male`, `${race}Female`]),
] as const;

export const switchValue = (
  values: Partial<Record<string, number | null>> | null | undefined,
  body: FigureBody,
) => values?.[switchSlots[body.race * 3 + body.gender] ?? ''] ?? null;

type DecalSwitches = ReadonlyMap<number, Pick<ArtSwitch, 'decalValues'>>;

export const resolveSource = (
  male: number | null | undefined,
  female: number | null | undefined,
  artSwitch: number | null | undefined,
  switches: DecalSwitches,
  body: FigureBody,
) => {
  if (artSwitch != null) {
    return switchValue(switches.get(artSwitch)?.decalValues, body);
  }
  return (body.gender === 2 ? female : male) ?? null;
};

/** A mask alone cannot accept dyes; the body also needs a tint layer and its matching TintSet. */
export const hasFigurePartDyeLayer = (
  decals: readonly FigurePartDecal[],
  switches: DecalSwitches,
  body: FigureBody,
  tintSetKeys: ReadonlySet<string>,
) =>
  decals.some((decal) => {
    const mask = resolveSource(
      decal.maskMale,
      decal.maskFemale,
      decal.maskArtSwitch,
      switches,
      body,
    );
    const diffuse = resolveSource(
      decal.diffuseMale,
      decal.diffuseFemale,
      decal.diffuseArtSwitch,
      switches,
      body,
    );
    if (mask == null || diffuse == null || decal.textureAtlasId < 0)
      return false;
    const diffuseTint = resolveSource(
      decal.diffuseTintMale,
      decal.diffuseTintFemale,
      decal.diffuseTintArtSwitch,
      switches,
      body,
    );
    if (
      diffuseTint != null &&
      tintSetKeys.has(`${diffuse},${diffuse},${diffuseTint}`)
    )
      return true;
    const specular = resolveSource(
      decal.specularMale,
      decal.specularFemale,
      decal.specularArtSwitch,
      switches,
      body,
    );
    const specularTint = resolveSource(
      decal.specularTintMale,
      decal.specularTintFemale,
      decal.specularTintSwitch,
      switches,
      body,
    );
    return (
      specular != null &&
      specularTint != null &&
      tintSetKeys.has(`${diffuse},${specular},${specularTint}`)
    );
  });
