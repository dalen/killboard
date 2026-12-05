import { EquipSlot } from '@/__generated__/graphql';
import type { Career, GetCharacterArmoryQuery } from '@/__generated__/graphql';
import {
  appearanceColorDyes,
  resolveFigurePartAppearanceDyes,
  solidAppearanceDyes,
} from './gearPreviewDyes';
import {
  mapImportedAppearanceTraits,
  profileGenderIndex,
  profileRaceIndex,
} from './gearPreviewProfileAppearance';
import { armoryEquipmentForPreparation } from './armoryPreparation';
import {
  type CharacterHeldModel,
  careerAssetIdForPreparation,
  heldItemsForPreparation,
  prepareCharacterRender,
} from './wartool/characterPreparation';
import type {
  CharacterPreparationInput,
  PreparedCharacterRender,
} from './wartool/characterPreparation';
import { prepareHeraldry } from './wartool/heraldryProfile';
import { figureBody } from './wartool/npcAssets';
import type { AnimSet, FiguresIndex } from './wartool/npcAssets';
import { wieldStance } from './wartool/npcAssets';
import { defaultReadyMotion, resolveWeaponPose } from './gearPreviewWeaponPose';
import type {
  WartoolAppearanceSnapshot,
  WartoolDyeSnapshot,
} from './wartool/sourceData';

type ArmoryCharacter = NonNullable<GetCharacterArmoryQuery['character']>;
type ArmoryArtGroup = CharacterPreparationInput['artGroups'][number] & {
  count?: number;
};
type ArmoryPaletteOption = {
  value: number;
  color?: string;
  diffuse?: number[];
  specular?: number[];
};
type ArmoryPalette = { index: number; options: ArmoryPaletteOption[] };
type ArmoryPaletteMapping = {
  hairPaletteIndex: number | null;
  beardPaletteIndex: number | null;
  skinPaletteIndex: number | null;
  palettes: ArmoryPalette[];
  partPalettes?: Record<
    string,
    {
      primary: number | null;
      secondary: number | null;
      defaultDiffuse?: number[];
      defaultSpecular?: number[];
    }
  >;
};
export type ArmoryRenderSources = {
  appearance: WartoolAppearanceSnapshot;
  dyes: WartoolDyeSnapshot;
  strings: Record<string, string>;
  figures: FiguresIndex;
  npcIndex: Record<string, { skeleton: string; set: number }>;
  heldModels: Record<string, CharacterHeldModel>;
  weaponScaleIndex: {
    default: number;
    weaponScaleByCreatureModel: Record<string, number>;
  };
  animationSet: AnimSet | null;
  animMatrix: Map<number, number[]>;
  heldMotionRows: CharacterPreparationInput['heldMotionRows'];
  artCatalog: {
    arts: Array<{
      career: Career;
      body: string;
      artId: number;
      race: number;
      gender: number;
      groups: ArmoryArtGroup[];
      colors: ArmoryPalette[];
    }>;
  };
  creatorFeatures: {
    careers: Record<
      string,
      { genders: Record<string, Array<{ index: number; label: string }>> }
    >;
  };
  paletteCatalog: { arts: Record<string, ArmoryPaletteMapping> };
  partLocations: CharacterPreparationInput['partLocations'];
  figurePartVariants: Record<string, number>;
};

type PaletteChannel = 'primary' | 'secondary';

const colorPaletteDyes = (
  palette: ArmoryPalette | undefined,
  value: number,
) => {
  const option =
    palette?.options.find((candidate) => candidate.value === value) ??
    palette?.options[0];
  if (option?.diffuse && option.specular)
    return appearanceColorDyes(option.diffuse, option.specular);
  return option?.color ? solidAppearanceDyes(option.color) : undefined;
};

const partPalette = (
  palettes: readonly ArmoryPalette[],
  mapping: ArmoryPaletteMapping | undefined,
  part: string | undefined,
  fallbackIndex: number | null | undefined,
  channel: PaletteChannel = 'primary',
): ArmoryPalette | undefined => {
  const index =
    (part ? mapping?.partPalettes?.[part]?.[channel] : undefined) ??
    fallbackIndex;
  return index == null
    ? undefined
    : palettes.find((palette) => palette.index === index);
};

const selectedPart = (
  group: ArmoryArtGroup | undefined,
  value: number | undefined,
  kind: 'head' | 'hair' | 'beard',
): string | undefined =>
  group?.options
    .find((option) => option.value === (value ?? 0))
    ?.parts.find((part) => new RegExp(`_${kind}_`).test(`_${part}_`));

export const prepareArmoryCharacterRender = (
  character: ArmoryCharacter,
  sources: ArmoryRenderSources,
  visibilityOverrides: Partial<{
    showHelm: boolean;
    showCloak: boolean;
  }> = {},
): PreparedCharacterRender | null => {
  const careerId = careerAssetIdForPreparation(character.career);
  const race = profileRaceIndex(character.race);
  const sex = profileGenderIndex(character.gender);
  if (careerId == null || race == null || sex == null) return null;

  const npcIndex = sources.npcIndex;
  const characterModel = npcIndex[String(character.modelId)];
  if (!characterModel) return null;
  const body = figureBody(sources.figures, characterModel.skeleton);
  if (!body) return null;

  const art = sources.artCatalog.arts.find(
    (candidate) =>
      candidate.career === character.career &&
      candidate.body.toLowerCase() === body.toLowerCase() &&
      (candidate.gender === 0 || candidate.gender === sex),
  );
  if (!art) return null;
  const careerFeatures =
    sources.creatorFeatures.careers[character.career]?.genders[String(sex)];
  if (!careerFeatures) return null;
  const mappedTraits = mapImportedAppearanceTraits(
    careerFeatures,
    character.appearanceTraits,
  );
  const groups = art.groups;
  const selectedHead = selectedPart(
    groups.find(
      (group) =>
        group.index ===
        careerFeatures.find((feature) => feature.label.toLowerCase() === 'face')
          ?.index,
    ),
    mappedTraits.traitOptions[
      careerFeatures.find((feature) => feature.label.toLowerCase() === 'face')
        ?.index ?? -1
    ],
    'head',
  );
  const hairFeature = careerFeatures.find(
    (feature) => feature.label.toLowerCase() === 'hair',
  );
  const beardFeature = careerFeatures.find(
    (feature) => feature.label.toLowerCase() === 'beard',
  );
  const selectedHair = selectedPart(
    groups.find((group) => group.index === hairFeature?.index),
    mappedTraits.traitOptions[hairFeature?.index ?? -1],
    'hair',
  );
  const selectedBeard = selectedPart(
    groups.find((group) => group.index === beardFeature?.index),
    mappedTraits.traitOptions[beardFeature?.index ?? -1],
    'beard',
  );
  const paletteMapping = sources.paletteCatalog.arts[String(art.artId)];
  const palettes = paletteMapping?.palettes ?? art.colors;
  const findFeaturePalette = (label: string) => {
    const feature = careerFeatures.find(
      (candidate) => candidate.label.toLowerCase() === label.toLowerCase(),
    );
    return {
      feature,
      palette:
        feature == null
          ? undefined
          : palettes.find((palette) => palette.index === feature.index),
    };
  };
  const hairFeaturePalette = findFeaturePalette('Hair colour');
  const skinFeaturePalette = findFeaturePalette('Skin colour');
  const eyeFeaturePalette = findFeaturePalette('Eye colour');
  const hairPalette =
    hairFeaturePalette.palette ??
    partPalette(
      palettes,
      paletteMapping,
      selectedHair,
      paletteMapping?.hairPaletteIndex,
    );
  const skinPalette =
    skinFeaturePalette.palette ??
    partPalette(
      palettes,
      paletteMapping,
      'base_body_01',
      paletteMapping?.skinPaletteIndex,
    );
  const eyePalette =
    eyeFeaturePalette.palette ??
    partPalette(palettes, paletteMapping, selectedHead, null, 'secondary');
  const hairDye = colorPaletteDyes(hairPalette, mappedTraits.hairColor ?? 0);
  const beardPalette =
    partPalette(
      palettes,
      paletteMapping,
      selectedBeard,
      paletteMapping?.beardPaletteIndex,
    ) ?? hairPalette;
  const beardDye = colorPaletteDyes(
    beardPalette,
    mappedTraits.beardColor ?? mappedTraits.hairColor ?? 0,
  );
  const skinDye = colorPaletteDyes(skinPalette, mappedTraits.skinColor ?? 0);
  const eyeDye = colorPaletteDyes(eyePalette, mappedTraits.eyeColor ?? 0);
  const creatorColors = careerFeatures
    .filter((feature) => /colou?r/i.test(feature.label))
    .flatMap((feature) => {
      const palette = palettes.find((entry) => entry.index === feature.index);
      if (!palette) return [];
      const label = feature.label.toLowerCase();
      const value =
        label === 'hair colour'
          ? (mappedTraits.hairColor ?? 0)
          : label === 'skin colour'
            ? (mappedTraits.skinColor ?? 0)
            : label === 'eye colour'
              ? (mappedTraits.eyeColor ?? 0)
              : label === 'beard colour'
                ? (mappedTraits.beardColor ?? mappedTraits.hairColor ?? 0)
                : (mappedTraits.creatorColors[feature.index] ?? 0);
      const dyes = colorPaletteDyes(palette, value);
      return dyes ? [{ index: feature.index, dyes }] : [];
    });
  const appliedFigureDyes = Object.fromEntries(
    Object.entries(paletteMapping?.partPalettes ?? {}).map(
      ([part, binding]) =>
        [
          part,
          resolveFigurePartAppearanceDyes(binding, creatorColors),
        ] as const,
    ),
  );
  if (skinDye) {
    appliedFigureDyes.base_body_01 = skinDye;
    if (selectedHead) {
      appliedFigureDyes[selectedHead] = eyeDye
        ? {
            diffuse: [
              ...skinDye.diffuse.slice(0, 4),
              ...eyeDye.diffuse.slice(0, 4),
            ],
            specular: [
              ...skinDye.specular.slice(0, 4),
              ...eyeDye.specular.slice(0, 4),
            ],
          }
        : skinDye;
    }
  }
  if (selectedHair && hairDye) appliedFigureDyes[selectedHair] = hairDye;
  if (selectedBeard && beardDye) appliedFigureDyes[selectedBeard] = beardDye;

  const visibility = {
    showHelm: visibilityOverrides.showHelm ?? character.showHelm,
    showCloak: visibilityOverrides.showCloak ?? character.showCloak,
    showCloakHeraldry: character.showCloakHeraldry,
  };
  const equipment = armoryEquipmentForPreparation(character.items, visibility);
  const weaponKind = (slot: EquipSlot): number => {
    const item = equipment.find(
      (record) => record.slot === slot && record.visible,
    );
    const modelId = item?.modelId;
    return modelId == null
      ? 0
      : (sources.heldModels[String(modelId)]?.animMatrixId ?? 0);
  };
  const weaponPose = resolveWeaponPose(
    weaponKind(EquipSlot.MainHand),
    weaponKind(EquipSlot.OffHand),
    weaponKind(EquipSlot.RangedWeapon),
    '',
    Object.keys(sources.animationSet?.lists ?? {}),
    (main, off) => wieldStance(sources.animMatrix, main, off),
  );
  const motion = defaultReadyMotion(
    sources.animationSet?.lists,
    weaponPose.stance,
  );
  if (motion == null) return null;
  const usesBodyPalette = skinPalette != null;
  const playerBaseBody =
    sources.figures.parts.base_body_01?.includes(body) &&
    (body === 'cmm' || body === 'cwm' || usesBodyPalette)
      ? body
      : undefined;
  const appearance: ArmoryArtGroup[] = groups;
  const input: CharacterPreparationInput = {
    identity: {
      characterId: Number(character.id),
      characterName: character.name,
      career: character.career,
      careerId,
      artId: art.artId,
      race,
      sex,
      body,
      modelId: character.modelId,
      playerBaseBody,
      playerBaseAnimationSet: sources.animationSet?.set ?? characterModel.set,
    },
    orderedTraits: character.appearanceTraits,
    artGroups: appearance.map((group) => ({
      index: group.index,
      options: group.options.map((option) => ({
        value: option.value,
        parts: option.parts,
      })),
    })),
    partLocations: sources.partLocations,
    figurePartVariants: sources.figurePartVariants,
    appliedFigureDyes,
    equipment,
    heraldry: prepareHeraldry(character.guildMembership?.guild.heraldry),
    visibility,
    appearance: sources.appearance,
    dyes: sources.dyes,
    strings: sources.strings,
    figures: sources.figures,
    npcIndex: sources.npcIndex,
    heldItems: heldItemsForPreparation(
      equipment,
      sources.heldModels,
      weaponPose.rangedDrawn,
    ),
    heldMotionRows: sources.heldMotionRows,
    weaponScale:
      sources.weaponScaleIndex.weaponScaleByCreatureModel[
        String(character.modelId)
      ] ?? sources.weaponScaleIndex.default,
    motion,
    speed: 1,
    rotate: false,
  };
  return prepareCharacterRender(input);
};
