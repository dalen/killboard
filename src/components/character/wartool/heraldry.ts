import { useQuery } from '@tanstack/react-query';
import type { CharacterPreparationHeraldry } from './characterPreparation';
import { dyePalette, dyePixels, paintOver } from './dyes';
import { type DyedTextures, loadPixels } from './figurePartDyes';
import { clientAssetsUrl } from './npcAssets';

type HeraldryRow = {
  decals: {
    location: number;
    size: readonly [number, number];
    diffuse: {
      image: string;
      tint?: string;
      reference?: { c1: number[][]; c2: number[][] };
    };
  }[];
};

type HeraldryIndex = {
  format: 1;
  cloak: string;
  patterns: Record<string, HeraldryRow>;
  emblems: Record<string, HeraldryRow>;
  colors: Record<string, { diffuse: number[] }>;
};

const fetchIndex = async ({
  signal,
}: {
  signal: AbortSignal;
}): Promise<HeraldryIndex> => {
  const response = await fetch(`${clientAssetsUrl}/art/figures/heraldry.json`, {
    signal,
  });
  if (!response.ok)
    throw new Error(`Heraldry asset index: HTTP ${response.status}`);
  const index = (await response.json()) as HeraldryIndex;
  if (index.format !== 1) throw new Error('Unsupported heraldry asset index');
  return index;
};

export const heraldryAtlas = async (
  index: HeraldryIndex,
  heraldry: CharacterPreparationHeraldry,
): Promise<DyedTextures | null> => {
  // WarLib publishes guild cloak decals for texture location 2.
  const pattern = index.patterns[heraldry.patternId]?.decals.find(
    (row) => row.location === 2,
  );
  const emblem = index.emblems[heraldry.emblemId]?.decals.find(
    (row) => row.location === 2,
  );
  const [primary, secondary] = heraldry.colourIds.map(
    (id) => index.colors[id]?.diffuse,
  );
  if (pattern == null || emblem == null || primary == null || secondary == null)
    return null;
  const { tint, reference } = pattern.diffuse;
  if (tint == null || reference == null) return null;

  const [base, mask, overlay] = await Promise.all(
    [pattern.diffuse.image, tint, emblem.diffuse.image].map((path) =>
      loadPixels(`${clientAssetsUrl}/${path}`),
    ),
  );
  if (base == null || mask == null || overlay == null) return null;

  const [width, height] = pattern.size;
  if (
    base.width !== mask.width ||
    base.height !== mask.height ||
    [base, overlay].some(
      (pixels) => pixels.width > width || pixels.height > height,
    )
  )
    return null;

  const palette = dyePalette(
    [...primary, ...secondary],
    reference.c1.flat(),
    reference.c2.flat(),
  );
  if (palette != null)
    dyePixels(base.data, base.width, mask.data, mask.width, palette);
  const pixels = new Uint8ClampedArray(width * height * 4);
  paintOver(pixels, width, base.data, base.width);
  paintOver(pixels, width, overlay.data, overlay.width);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (context == null) return null;
  context.putImageData(new ImageData(pixels, width, height), 0, 0);
  return Object.assign(new Map([[2, { diffuse: canvas }]]), {
    incompleteAtlases: new Set<number>(),
  });
};

export const useHeraldryCloak = (
  heraldry: CharacterPreparationHeraldry | null,
  hasCloak: boolean,
) => {
  const { data: index } = useQuery({
    queryKey: ['client-assets', 'heraldry-index'],
    queryFn: fetchIndex,
    enabled: heraldry != null && hasCloak,
  });
  const { data: atlas } = useQuery({
    queryKey: [
      'client-assets',
      'heraldry-atlas',
      heraldry?.patternId,
      heraldry?.emblemId,
      heraldry?.colourIds,
    ],
    queryFn: () => (index && heraldry ? heraldryAtlas(index, heraldry) : null),
    enabled: index != null && heraldry != null && hasCloak,
  });
  return heraldry != null && hasCloak && index != null && atlas != null
    ? { part: index.cloak, atlas }
    : null;
};
