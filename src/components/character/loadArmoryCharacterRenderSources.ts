import type { ArmoryRenderSources } from './armoryCharacterRenderPreparation';
import { parseAnimMatrix } from './wartool/npcAssets';
import type { AnimSet } from './wartool/npcAssets';
import type { MiscHeldMotionRow } from './gearPreviewHeldMotion';
import {
  type WartoolTintSet,
  mergeFigurePartSnapshots,
} from './wartool/sourceData';

const GAME_ASSET_ROOT = 'https://assets.warol.net/live';

const fetchJson = async <T>(url: string, signal: AbortSignal): Promise<T> => {
  const response = await fetch(url, { signal });
  if (!response.ok)
    throw new Error(`Renderer source returned HTTP ${response.status}`);
  return (await response.json()) as T;
};

const fetchText = async (url: string, signal: AbortSignal): Promise<string> => {
  const response = await fetch(url, { signal });
  if (!response.ok)
    throw new Error(`Renderer source returned HTTP ${response.status}`);
  return response.text();
};

type CompactTintSets = { fields: string[]; rows: number[][] };

/** Load the same published Gear Preview source snapshots for the shared renderer adapter. */
export const loadArmoryCharacterRenderSources = async (
  signal: AbortSignal,
  characterModelId: number,
): Promise<ArmoryRenderSources> => {
  const [
    appearance,
    dyes,
    switchStrings,
    itemAppearance,
    itemSwitches,
    itemTintSets,
    itemStrings,
    figures,
    npcIndex,
    heldModels,
    weaponScaleIndex,
    artCatalog,
    creatorFeatures,
    paletteCatalog,
    partLocations,
    figurePartVariants,
    animMatrixText,
    heldMotionIndex,
  ] = await Promise.all([
    fetchJson<ArmoryRenderSources['appearance']>(
      '/gear-preview/figleaf-appearance.json',
      signal,
    ),
    fetchJson<ArmoryRenderSources['dyes']>(
      '/gear-preview/figleaf-dye-data.json',
      signal,
    ),
    fetchJson<Record<string, string>>(
      '/gear-preview/figleaf-switch-strings.json',
      signal,
    ),
    fetchJson<{ parts: ArmoryRenderSources['appearance']['parts'] }>(
      '/gear-preview/figleaf-item-appearance.json',
      signal,
    ),
    fetchJson<{ switches: ArmoryRenderSources['appearance']['switches'] }>(
      '/gear-preview/figleaf-item-switches.json',
      signal,
    ),
    fetchJson<CompactTintSets>(
      '/gear-preview/figleaf-item-tint-sets.json',
      signal,
    ),
    fetchJson<{ strings: Record<string, string> }>(
      '/gear-preview/figleaf-item-source-strings.json',
      signal,
    ),
    fetchJson<ArmoryRenderSources['figures']>(
      `${GAME_ASSET_ROOT}/art/figures/index.json`,
      signal,
    ),
    fetchJson<ArmoryRenderSources['npcIndex']>(
      `${GAME_ASSET_ROOT}/npcs/index.json`,
      signal,
    ),
    fetchJson<{ models: ArmoryRenderSources['heldModels'] }>(
      '/gear-preview/held-models.json',
      signal,
    ),
    fetchJson<ArmoryRenderSources['weaponScaleIndex']>(
      '/gear-preview/weapon-scales.v1.json',
      signal,
    ),
    fetchJson<ArmoryRenderSources['artCatalog']>(
      '/gear-preview/looks.json',
      signal,
    ),
    fetchJson<ArmoryRenderSources['creatorFeatures']>(
      '/gear-preview/character-features.v1.json',
      signal,
    ),
    fetchJson<ArmoryRenderSources['paletteCatalog']>(
      '/gear-preview/appearance-palettes.json',
      signal,
    ),
    fetchJson<{ parts: ArmoryRenderSources['partLocations'] }>(
      '/gear-preview/figure-part-locations.v1.json',
      signal,
    ),
    fetchJson<{ parts: ArmoryRenderSources['figurePartVariants'] }>(
      '/gear-preview/figure-part-variants.v1.json',
      signal,
    ),
    fetchText(`${GAME_ASSET_ROOT}/data/gamedata/anim_matrix.csv`, signal),
    fetchJson<{ schema: string; rows: MiscHeldMotionRow[] }>(
      '/gear-preview/held-motion-events.v1.json',
      signal,
    ),
  ]);
  const characterModel = npcIndex[String(characterModelId)];
  const basePlayerModel = Object.entries(npcIndex).find(
    ([id, npc]) =>
      /^10(?:0[1-9]|1[0-3])$/.test(id) &&
      npc.skeleton === characterModel?.skeleton,
  )?.[1];
  // Gear Preview uses the original CMM player animation set and the matching base player
  // model's set for other rigs. Keep Armory on that same player animation source.
  const animationSetId =
    characterModel?.skeleton === 'cmm_skeleton'
      ? 11
      : (basePlayerModel?.set ?? characterModel?.set);
  const animationSet =
    animationSetId == null
      ? null
      : await fetchJson<AnimSet>(
          `${GAME_ASSET_ROOT}/animsets/${animationSetId}.json`,
          signal,
        ).then((set) => ({ ...set, set: animationSetId }));

  const itemTintRows = itemTintSets.rows.map((values) =>
    Object.fromEntries(
      itemTintSets.fields.map((field, index) => [field, values[index]]),
    ),
  ) as unknown as WartoolTintSet[];
  const tintSetsBySource = new Map(
    [...dyes.tintSets, ...itemTintRows].map((entry) => [
      `${entry.maskSourceIndex},${entry.colorSourceIndex},${entry.tintSourceIndex}`,
      entry,
    ]),
  );

  return {
    appearance: {
      ...appearance,
      parts: mergeFigurePartSnapshots(appearance.parts, itemAppearance.parts),
      switches: { ...appearance.switches, ...itemSwitches.switches },
    },
    dyes: { tintSets: [...tintSetsBySource.values()] },
    strings: {
      ...switchStrings,
      ...appearance.strings,
      ...itemStrings.strings,
    },
    figures,
    npcIndex,
    heldModels: heldModels.models,
    weaponScaleIndex,
    animationSet,
    animMatrix: parseAnimMatrix(animMatrixText),
    heldMotionRows:
      heldMotionIndex.schema === 'emissaryx/gear-preview/held-motion-events/1'
        ? heldMotionIndex.rows
        : [],
    artCatalog,
    creatorFeatures,
    paletteCatalog,
    partLocations: partLocations.parts,
    figurePartVariants: figurePartVariants.parts,
  };
};
