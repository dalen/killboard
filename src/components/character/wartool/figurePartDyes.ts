import type {
  ArtSwitch,
  FigString,
  FigurePart,
  FigurePartDecal,
} from './types';
import { useQuery } from '@tanstack/react-query';
import {
  type WartoolRecordProvider,
  type WartoolTintSet,
  useWartoolDataProvider,
} from './sourceData';
import { clientAssetsUrl } from './npcAssets';
import type { DyeBytes, PartDyes } from './dyes';
import {
  dyePalette,
  dyePixels,
  hasStrength,
  overDecalDyes,
  packedBytes,
  paintOver,
} from './dyes';
import {
  figurePartAllowsVariants,
  resolveFigureVariantMask,
} from './figurePartVariants';
import {
  type FigureBody,
  resolveSource,
  switchValue,
} from './figurePartDecalSources';
export type { FigureBody } from './figurePartDecalSources';

/** A decal's own dye: its colour switch's for the body, else its value (-1 when unset, as in figleaf.db) */
const decalDye = (
  value: number | null | undefined,
  artSwitch: number | null | undefined,
  switches: Map<number, ArtSwitch>,
  body: FigureBody,
) =>
  packedBytes(
    artSwitch == null
      ? (value ?? -1)
      : (switchValue(switches.get(artSwitch)?.colors, body) ?? -1),
  );

/**
 * The variants the figure's parts ask for, a nibble a group: each group's first, or the highest
 * the last part asking for it requests (a helm asks for the hair's "helm")
 */
type ResolvedDecal = {
  figurePartSourceIndex?: number;
  figurePartName?: string;
  atlas: number;
  mask: number | null;
  diffuse: number | null;
  specular: number | null;
  diffuseTint: number | null;
  specularTint: number | null;
  diffuseDyes: number[];
  specularDyes: number[];
};

const resolveDecal = (
  decal: FigurePartDecal,
  switches: Map<number, ArtSwitch>,
  body: FigureBody,
  dyes: PartDyes,
): ResolvedDecal => ({
  atlas: decal.textureAtlasId,
  mask: resolveSource(
    decal.maskMale,
    decal.maskFemale,
    decal.maskArtSwitch,
    switches,
    body,
  ),
  diffuse: resolveSource(
    decal.diffuseMale,
    decal.diffuseFemale,
    decal.diffuseArtSwitch,
    switches,
    body,
  ),
  specular: resolveSource(
    decal.specularMale,
    decal.specularFemale,
    decal.specularArtSwitch,
    switches,
    body,
  ),
  diffuseTint: resolveSource(
    decal.diffuseTintMale,
    decal.diffuseTintFemale,
    decal.diffuseTintArtSwitch,
    switches,
    body,
  ),
  specularTint: resolveSource(
    decal.specularTintMale,
    decal.specularTintFemale,
    decal.specularTintSwitch,
    switches,
    body,
  ),
  diffuseDyes: overDecalDyes(
    [
      ...decalDye(
        decal.diffuseDyeA,
        decal.diffuseDyeAArtSwitch,
        switches,
        body,
      ),
      ...decalDye(
        decal.diffuseDyeB,
        decal.diffuseDyeBArtSwitch,
        switches,
        body,
      ),
    ],
    dyes.diffuse,
  ),
  specularDyes: overDecalDyes(
    [
      ...decalDye(
        decal.specularDyeA,
        decal.specularDyeAArtSwitch,
        switches,
        body,
      ),
      ...decalDye(
        decal.specularDyeB,
        decal.specularDyeBArtSwitch,
        switches,
        body,
      ),
    ],
    dyes.specular,
  ),
});

/** A decal layer's file: its mask's folder, the layer, the image's name (all without ".png") */
const decalUrl = (
  mask: string,
  layer: 'diffuse' | 'specular' | 'tint',
  image: string,
) => `${clientAssetsUrl}/art/figures/decals/${mask}/${layer}/${image}.png`;

type Pixels = { data: Uint8ClampedArray; width: number; height: number };

type PixelCacheEntry = {
  promise: Promise<Pixels | undefined>;
  ready: boolean;
  byteLength: number;
};
const pixelCache = new Map<string, PixelCacheEntry>();
let cachedPixelBytes = 0;
const maximumCachedPixelBytes = 32 * 1024 * 1024;
const maximumCachedPixelImages = 48;

const trimPixelCache = () => {
  while (
    cachedPixelBytes > maximumCachedPixelBytes ||
    pixelCache.size > maximumCachedPixelImages
  ) {
    const oldest = [...pixelCache].find(([, entry]) => entry.ready);
    if (!oldest) return;
    const [url, entry] = oldest;
    pixelCache.delete(url);
    cachedPixelBytes -= entry.byteLength;
  }
};

/** An image's raw RGBA pixels; callers receive a copy because dye composition mutates it. */
const fetchPixels = async (url: string): Promise<Pixels | undefined> => {
  const response = await fetch(url);
  if (!response.ok) {
    return undefined;
  }
  const bitmap = await createImageBitmap(await response.blob(), {
    premultiplyAlpha: 'none',
    colorSpaceConversion: 'none',
  });
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  const context = canvas.getContext('2d');
  if (context == null) {
    return undefined;
  }
  context.drawImage(bitmap, 0, 0);
  bitmap.close();
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  return { data, width: canvas.width, height: canvas.height };
};

/** Cache decoded source pixels and coalesce concurrent atlas requests across appearance updates. */
export const loadPixels = async (url: string): Promise<Pixels | undefined> => {
  let entry = pixelCache.get(url);
  if (entry) {
    pixelCache.delete(url);
    pixelCache.set(url, entry);
  } else {
    entry = { promise: fetchPixels(url), ready: false, byteLength: 0 };
    pixelCache.set(url, entry);
    void entry.promise.then(
      (pixels) => {
        if (pixelCache.get(url) !== entry) return;
        entry!.ready = true;
        entry!.byteLength = pixels?.data.byteLength ?? 0;
        cachedPixelBytes += entry!.byteLength;
        trimPixelCache();
      },
      () => {
        if (pixelCache.get(url) === entry) pixelCache.delete(url);
      },
    );
  }
  const pixels = await entry.promise;
  // oxlint-disable-next-line unicorn/prefer-spread -- spreading would turn the Uint8ClampedArray into number[]
  return pixels ? { ...pixels, data: pixels.data.slice() } : undefined;
};

type TextureFigurePart = Pick<FigurePart, 'requestedVariants' | 'decals'> &
  Partial<Pick<FigurePart, 'sourceIndex'>>;

/** A figure part's record, by its name (the figleaf source file without ".figpart") */
const loadFigurePart = async (
  dataProvider: WartoolRecordProvider,
  part: string,
) => {
  const { data: names } = await dataProvider.getList<
    FigString & { id: number }
  >('figleafstrings', {
    filter: { value: `${part}.figpart` },
    pagination: { page: 1, perPage: 1 },
    sort: { field: 'id', order: 'ASC' },
  });
  const [name] = names;
  if (name == null) {
    const resolved = dataProvider.getFigurePartByName?.(part);
    if (
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).has(
        'gpInspectWartoolMaterials',
      )
    ) {
      const target = window as Window & {
        __gearPreviewFigurePartLookups?: Record<string, unknown>;
      };
      target.__gearPreviewFigurePartLookups ??= {};
      target.__gearPreviewFigurePartLookups[part] = {
        nameMatched: false,
        fallbackResolved: resolved != null,
        decalCount: resolved?.decals.length ?? 0,
      };
    }
    return resolved;
  }
  const { data: parts } = await dataProvider.getList<
    FigurePart & { id: number }
  >('figleaffigureparts', {
    filter: { sourceIndex: name.id },
    pagination: { page: 1, perPage: 1 },
    sort: { field: 'id', order: 'ASC' },
  });
  const [figurePart] = parts;
  const resolved = figurePart ?? dataProvider.getFigurePartByName?.(part);
  if (
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).has('gpInspectWartoolMaterials')
  ) {
    const target = window as Window & {
      __gearPreviewFigurePartLookups?: Record<string, unknown>;
    };
    target.__gearPreviewFigurePartLookups ??= {};
    target.__gearPreviewFigurePartLookups[part] = {
      nameMatched: true,
      sourceId: name.id,
      rowResolved: figurePart != null,
      fallbackResolved: figurePart == null && resolved != null,
      decalCount: resolved?.decals.length ?? 0,
    };
  }
  return resolved;
};

/** Each figure decal mask's size (width, height): the atlas its layers were made for */
type DecalSizes = Partial<Record<string, readonly number[]>>;

export type PublishedDecalLayer = {
  image: string;
  tint?: string;
  reference?: {
    c1?: readonly (readonly number[])[];
    c2?: readonly (readonly number[])[];
  };
};
export type PublishedDecalEntry = {
  location: number;
  diffuse?: PublishedDecalLayer;
  specular?: PublishedDecalLayer;
};
type PublishedDecalIndex = {
  pieces?: Record<string, Record<string, PublishedDecalEntry[]>>;
};

const publishedDecalsCache: { index?: Promise<PublishedDecalIndex> } = {};

/** Published decal references complement Figleaf TintSets for parts such as player skin. */
const loadPublishedDecals = (): Promise<PublishedDecalIndex> =>
  (publishedDecalsCache.index ??= fetch(
    `${clientAssetsUrl}/art/figures/decals.json`,
  )
    .then(async (response): Promise<PublishedDecalIndex> =>
      response.ok ? await response.json() : {},
    )
    .catch(() => ({})));

const assetStem = (path: string | undefined) =>
  path
    ?.split('/')
    .at(-1)
    ?.replace(/\.png$/i, '')
    .toLowerCase();

const decalMaskName = (path: string | undefined) =>
  /\/decals\/([^/]+)\/(?:diffuse|specular|tint)\//i.exec(path ?? '')?.[1];

/** A known part/body export can omit Figleaf layers that the web renderer cannot use. */
export const isUnpublishedDecalImage = (
  entries: readonly PublishedDecalEntry[] | undefined,
  location: number,
  kind: 'diffuse' | 'specular',
  image: string,
) =>
  entries != null &&
  !entries.some(
    (entry) =>
      entry.location === location && assetStem(entry[kind]?.image) === image,
  );

/** Match an ordered atlas layer by its source image/tint, never by location alone. */
export const findPublishedDecalEntry = (
  entries: readonly PublishedDecalEntry[],
  location: number,
  image: string | undefined,
  tint: string | undefined,
) => {
  const matches = entries.filter((entry) => {
    if (entry.location !== location || entry.diffuse == null) return false;
    return (
      (image == null || assetStem(entry.diffuse.image) === assetStem(image)) &&
      (tint == null || assetStem(entry.diffuse.tint) === assetStem(tint))
    );
  });
  return matches.length === 1 ? matches[0] : undefined;
};

/** Use a published decal's reference colours only when it identifies this exact source layer. */
export const publishedDecalDyeReferences = (
  layer: PublishedDecalLayer | undefined,
  image: string | undefined,
  tint: string | undefined,
) => {
  if (
    layer == null ||
    assetStem(layer.image) !== assetStem(image) ||
    assetStem(layer.tint) !== assetStem(tint) ||
    layer.reference?.c1?.length !== 2 ||
    layer.reference.c2?.length !== 2
  )
    return undefined;
  return {
    average: layer.reference.c1.flat(),
    maximum: layer.reference.c2.flat(),
  };
};

const isDecalSizes = (value: unknown): value is DecalSizes =>
  typeof value === 'object' && value != null && !Array.isArray(value);

/** decal-sizes.json, which older client asset exports do not have */
const fetchDecalSizes = async (): Promise<DecalSizes> => {
  try {
    const response = await fetch(
      `${clientAssetsUrl}/art/figures/decal-sizes.json`,
    );
    const sizes: unknown = response.ok ? await response.json() : {};
    return isDecalSizes(sizes) ? sizes : {};
  } catch {
    return {};
  }
};

const decalSizesCache: { sizes?: Promise<DecalSizes> } = {};

/** The masks' sizes, fetched once */
const loadDecalSizes = () => (decalSizesCache.sizes ??= fetchDecalSizes());

/**
 * The size of the atlas a decal was made for: its mask's. Its layers are published cut to what
 * they paint, so without the mask's size it is the power of two they fit in, and at least 512, as
 * every mask of the client is
 */
const nominalSize = (sizes: DecalSizes, mask: string, images: Pixels[]) => {
  const largest = Math.max(
    ...images.flatMap((image) => [image.width, image.height]),
  );
  return sizes[mask]?.[0] ?? Math.max(512, 2 ** Math.ceil(Math.log2(largest)));
};

type Layer = {
  atlas: number;
  /** The size of the atlas the decal was made for */
  nominal: number;
  pixels: Pixels;
};
type DecalLayerResult = { layer?: Layer; incomplete: boolean };

type DyeReferences = { average: readonly number[]; maximum: readonly number[] };

const tintSetReferences = (set: WartoolTintSet): DyeReferences => ({
  average: [
    set.dye1Red,
    set.dye1Green,
    set.dye1Blue,
    set.dye2Red,
    set.dye2Green,
    set.dye2Blue,
  ],
  maximum: [
    set.maxDye1Red,
    set.maxDye1Green,
    set.maxDye1Blue,
    set.maxDye2Red,
    set.maxDye2Green,
    set.maxDye2Blue,
  ],
});

export const sharedSkinReferences = (
  layer: DyeReferences,
  body: DyeReferences,
): DyeReferences => ({
  average: [...body.average.slice(0, 3), ...layer.average.slice(3)],
  maximum: [...body.maximum.slice(0, 3), ...layer.maximum.slice(3)],
});

/** One layer of a decal, dyed by its tint when it has dyes with strength and a tint set */
const decalLayer = async (
  kind: 'diffuse' | 'specular',
  decal: ResolvedDecal,
  names: Map<number, string>,
  tintSets: WartoolTintSet[],
  sizes: DecalSizes,
  bodyName: string | undefined,
  publishedDecal?: PublishedDecalLayer,
  skinReferences?: DyeReferences,
): Promise<DecalLayerResult> => {
  const source = kind === 'diffuse' ? decal.diffuse : decal.specular;
  const mask = decal.mask == null ? undefined : names.get(decal.mask);
  const image = source == null ? undefined : names.get(source);
  if (decal.atlas < 0 || source == null || decal.mask == null)
    return { incomplete: false };
  if (mask == null || image == null) return { incomplete: true };
  const tintSource =
    kind === 'diffuse' ? decal.diffuseTint : decal.specularTint;
  const tintName = tintSource == null ? undefined : names.get(tintSource);
  const dyes: DyeBytes =
    kind === 'diffuse' ? decal.diffuseDyes : decal.specularDyes;
  const [pixels, tint] = await Promise.all([
    loadPixels(decalUrl(mask, kind, image)),
    tintName == null ? undefined : loadPixels(decalUrl(mask, 'tint', tintName)),
  ]);
  if (pixels == null) {
    if (decal.figurePartName == null || bodyName == null)
      return { incomplete: true };
    const published = await loadPublishedDecals();
    const entries = published.pieces?.[decal.figurePartName]?.[bodyName];
    return {
      incomplete: !isUnpublishedDecalImage(entries, decal.atlas, kind, image),
    };
  }
  // The diffuse's tint set has the diffuse as its mask and colour, the specular's the specular as
  // its colour; the first of the table where several match
  const set = tintSets.find(
    (candidate) =>
      candidate.maskSourceIndex === decal.diffuse &&
      candidate.colorSourceIndex === source &&
      candidate.tintSourceIndex === tintSource,
  );
  const publishedReferences = publishedDecalDyeReferences(
    publishedDecal,
    image,
    tintName,
  );
  const layerReferences = set ? tintSetReferences(set) : publishedReferences;
  const references =
    layerReferences && skinReferences
      ? sharedSkinReferences(layerReferences, skinReferences)
      : layerReferences;
  const palette = references
    ? dyePalette(dyes, references.average, references.maximum)
    : null;
  const incomplete =
    hasStrength(dyes) && (tintName == null || tint == null || palette == null);
  if (palette != null && tint != null) {
    dyePixels(pixels.data, pixels.width, tint.data, tint.width, palette);
  }
  return {
    layer: {
      atlas: decal.atlas,
      nominal: nominalSize(
        sizes,
        mask,
        tint == null ? [pixels] : [pixels, tint],
      ),
      pixels,
    },
    incomplete,
  };
};

/** The layers painted in order onto one canvas per atlas, as large as the largest decal's */
const compositeLayers = (layers: Layer[], opaque: boolean) => {
  const sizes = new Map<number, number>();
  for (const layer of layers) {
    sizes.set(
      layer.atlas,
      Math.max(sizes.get(layer.atlas) ?? 0, layer.nominal),
    );
  }
  const atlases = new Map<number, HTMLCanvasElement>();
  for (const [atlas, size] of sizes) {
    const pixels = new Uint8ClampedArray(size * size * 4);
    // The specular is black and opaque where no layer is painted: no shine
    if (opaque) {
      for (let alpha = 3; alpha < pixels.length; alpha += 4) {
        pixels[alpha] = 255;
      }
    }
    for (const layer of layers) {
      if (layer.atlas === atlas) {
        paintOver(
          pixels,
          size,
          layer.pixels.data,
          layer.pixels.width,
          size / layer.nominal,
        );
      }
    }
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    canvas
      .getContext('2d')
      ?.putImageData(new ImageData(pixels, size, size), 0, 0);
    atlases.set(atlas, canvas);
  }
  return atlases;
};

/** A figure part's textures dyed: per texture location (0 body, 1 head...), its diffuse and specular */
export type DyedTextures = Map<
  number,
  {
    diffuse?: HTMLCanvasElement;
    specular?: HTMLCanvasElement;
    /** Transparent specular decal overlay for composition over the body's own specular atlas. */
    specularOverlay?: HTMLCanvasElement;
  }
> & { incompleteAtlases: ReadonlySet<number> };

const emptyDyedTextures = (): DyedTextures =>
  Object.assign(new Map(), { incompleteAtlases: new Set<number>() });

/** A missing specular layer keeps the host's specular map without dropping diffuse dyes. */
export const composeDecalAtlases = (
  decals: readonly { atlas: number }[],
  diffuseLayers: readonly DecalLayerResult[],
  specularLayers: readonly DecalLayerResult[],
): DyedTextures => {
  const incompleteLocations = (results: readonly DecalLayerResult[]) =>
    new Set(
      decals.flatMap(({ atlas }, index) =>
        results[index]?.incomplete ? [atlas] : [],
      ),
    );
  const incompleteAtlases = incompleteLocations(diffuseLayers);
  const incompleteSpecular = incompleteLocations(specularLayers);
  const completeSpecularLayers = specularLayers.flatMap(({ layer }) =>
    layer && !incompleteSpecular.has(layer.atlas) ? [layer] : [],
  );
  const diffuse = compositeLayers(
    diffuseLayers.flatMap(({ layer }) => (layer ? [layer] : [])),
    false,
  );
  const specular = compositeLayers(completeSpecularLayers, true);
  const specularOverlay = compositeLayers(completeSpecularLayers, false);
  const textures: DyedTextures = Object.assign(new Map(), {
    incompleteAtlases,
  });
  for (const atlas of new Set([...diffuse.keys(), ...specular.keys()])) {
    textures.set(atlas, {
      diffuse: diffuse.get(atlas),
      specular: specular.get(atlas),
      specularOverlay: specularOverlay.get(atlas),
    });
  }
  return textures;
};

/** A figure part drawn with the figure's dyes of it (an item's, a look's colours, the art part's own) */
type PartUse = { part: TextureFigurePart; partName?: string; dyes: PartDyes };

/** The figure's textures: its parts' decals in order, in the variants the parts ask for */
const loadFigureTextures = async (
  dataProvider: WartoolRecordProvider,
  uses: PartUse[],
  body: FigureBody,
  variantRequests: readonly number[] = [],
): Promise<DyedTextures> => {
  const variants = resolveFigureVariantMask([
    ...uses.map((use) => use.part.requestedVariants),
    ...variantRequests,
  ]);
  const decals = uses.flatMap((use) =>
    use.part.decals
      .filter((decal) => figurePartAllowsVariants(decal.variants, variants))
      .map((decal) => ({
        decal: {
          ...decal,
          figurePartSourceIndex: use.part.sourceIndex,
          figurePartName: use.partName,
        },
        dyes: use.dyes,
      })),
  );
  const switchIds = [
    ...new Set(
      decals.flatMap(({ decal }) =>
        [
          decal.maskArtSwitch,
          decal.diffuseArtSwitch,
          decal.specularArtSwitch,
          decal.diffuseTintArtSwitch,
          decal.specularTintSwitch,
          decal.diffuseDyeAArtSwitch,
          decal.diffuseDyeBArtSwitch,
          decal.specularDyeAArtSwitch,
          decal.specularDyeBArtSwitch,
        ].filter((id) => id != null),
      ),
    ),
  ];
  const { data: switchRows } =
    switchIds.length === 0
      ? { data: [] }
      : await dataProvider.getMany<ArtSwitch & { id: number }>(
          'figleafartswitches',
          {
            ids: switchIds,
          },
        );
  const switches = new Map(switchRows.map((row) => [row.id, row]));
  const resolved = decals.map(({ decal, dyes }) => ({
    ...resolveDecal(decal, switches, body, dyes),
    figurePartSourceIndex: decal.figurePartSourceIndex,
    figurePartName: decal.figurePartName,
  }));
  const nameIds = [
    ...new Set(
      resolved.flatMap((decal) =>
        [
          decal.figurePartSourceIndex,
          decal.mask,
          decal.diffuse,
          decal.specular,
          decal.diffuseTint,
          decal.specularTint,
        ].filter((id) => id != null),
      ),
    ),
  ];
  const { data: nameRows } =
    nameIds.length === 0
      ? { data: [] }
      : await dataProvider.getMany<FigString & { id: number }>(
          'figleafstrings',
          { ids: nameIds },
        );
  const names = new Map(
    nameRows.map((row) => [
      row.id,
      row.value.toLowerCase().replace(/\.png$/, ''),
    ]),
  );
  const resolvedWithPartNames = resolved.map((decal) => ({
    ...decal,
    figurePartName:
      decal.figurePartName ??
      (decal.figurePartSourceIndex == null
        ? undefined
        : names.get(decal.figurePartSourceIndex)?.replace(/\.figpart$/i, '')),
  }));
  for (const decal of resolved) {
    if (
      decal.figurePartSourceIndex == null ||
      nameRows
        .find((row) => row.id === decal.figurePartSourceIndex)
        ?.value.toLowerCase() !== 'cloth_underwear_01.figpart' ||
      !body.name
    )
      continue;
    const stem = `${body.name}_cloth_underwear_01`;
    if (decal.mask != null) names.set(decal.mask, stem);
    if (decal.diffuse != null) names.set(decal.diffuse, stem);
    if (decal.specular != null) names.set(decal.specular, `${stem}_spec_01`);
    if (decal.diffuseTint != null)
      names.set(decal.diffuseTint, `${stem}_tint_01`);
    if (decal.specularTint != null)
      names.set(decal.specularTint, `${stem}_tint_01`);
  }
  const dyedMasks = [
    ...new Set(
      resolved.flatMap((decal) =>
        decal.diffuse != null &&
        (hasStrength(decal.diffuseDyes) || hasStrength(decal.specularDyes))
          ? [decal.diffuse]
          : [],
      ),
    ),
  ];
  const { data: tintSets } =
    dyedMasks.length === 0
      ? { data: [] }
      : await dataProvider.getList<WartoolTintSet>('figleaftintsets', {
          filter: {
            '@raw': dyedMasks.map((id) => `maskSourceIndex=${id}`).join('|'),
          },
          pagination: { page: 1, perPage: 1000 },
          sort: { field: 'id', order: 'ASC' },
        });
  const publishedDecalsNeeded = resolvedWithPartNames.some((decal) => {
    if (decal.figurePartName == null || body.name == null) return false;
    const missingSourceName = [
      decal.mask,
      decal.diffuse,
      decal.diffuseTint,
    ].some((id) => id != null && !names.has(id));
    const missingTintSet =
      decal.diffuse != null &&
      hasStrength(decal.diffuseDyes) &&
      !tintSets.some(
        (set) =>
          set.maskSourceIndex === decal.diffuse &&
          set.colorSourceIndex === decal.diffuse &&
          set.tintSourceIndex === decal.diffuseTint,
      );
    return missingSourceName || missingTintSet;
  });
  const publishedDecals: PublishedDecalIndex = publishedDecalsNeeded
    ? await loadPublishedDecals()
    : {};
  const publishedEntries = new Map(
    resolvedWithPartNames.map((decal) => {
      const entries =
        decal.figurePartName == null || body.name == null
          ? []
          : (publishedDecals.pieces?.[decal.figurePartName]?.[body.name] ?? []);
      return [
        decal,
        findPublishedDecalEntry(
          entries,
          decal.atlas,
          decal.diffuse == null ? undefined : names.get(decal.diffuse),
          decal.diffuseTint == null ? undefined : names.get(decal.diffuseTint),
        ),
      ] as const;
    }),
  );
  if (publishedDecalsNeeded) {
    for (const decal of resolvedWithPartNames) {
      if (decal.figurePartName == null || body.name == null) continue;
      const published = publishedEntries.get(decal);
      const diffuse = published?.diffuse;
      const specular = published?.specular;
      if (decal.mask != null && !names.has(decal.mask)) {
        const mask = decalMaskName(diffuse?.image ?? specular?.image);
        if (mask) names.set(decal.mask, mask);
      }
      if (decal.diffuse != null && !names.has(decal.diffuse)) {
        const image = assetStem(diffuse?.image);
        if (image) names.set(decal.diffuse, image);
      }
      if (decal.diffuseTint != null && !names.has(decal.diffuseTint)) {
        const tint = assetStem(diffuse?.tint);
        if (tint) names.set(decal.diffuseTint, tint);
      }
      if (decal.specular != null && !names.has(decal.specular)) {
        const image = assetStem(specular?.image);
        if (image) names.set(decal.specular, image);
      }
      if (decal.specularTint != null && !names.has(decal.specularTint)) {
        const tint = assetStem(specular?.tint);
        if (tint) names.set(decal.specularTint, tint);
      }
    }
  }
  const sizes = await loadDecalSizes();
  // A skin selection spans two UV atlases. Applying two reference curves to
  // the same dye separates otherwise matching texels at the neck. Keep the
  // body's authored curve for primary skin and the head's own eye references.
  const bodySkin = resolvedWithPartNames.find(
    (decal) =>
      decal.figurePartName === 'base_body_01' &&
      decal.atlas === 0 &&
      (decal.diffuseDyes[3] ?? 0) > 0,
  );
  const bodySkinSet =
    bodySkin &&
    tintSets.find(
      (set) =>
        set.maskSourceIndex === bodySkin.diffuse &&
        set.colorSourceIndex === bodySkin.diffuse &&
        set.tintSourceIndex === bodySkin.diffuseTint,
    );
  const bodySkinReferences = bodySkinSet
    ? tintSetReferences(bodySkinSet)
    : bodySkin &&
      publishedDecalDyeReferences(
        publishedEntries.get(bodySkin)?.diffuse,
        bodySkin.diffuse == null ? undefined : names.get(bodySkin.diffuse),
        bodySkin.diffuseTint == null
          ? undefined
          : names.get(bodySkin.diffuseTint),
      );
  const layers = async (kind: 'diffuse' | 'specular') =>
    Promise.all(
      resolvedWithPartNames.map((decal) =>
        decalLayer(
          kind,
          decal,
          names,
          tintSets,
          sizes,
          body.name,
          publishedEntries.get(decal)?.[kind],
          kind === 'diffuse' &&
            decal.atlas === 1 &&
            decal.figurePartName?.startsWith('base_head_') &&
            decal.diffuseDyes
              .slice(0, 4)
              .every((value, index) => value === bodySkin?.diffuseDyes[index])
            ? bodySkinReferences
            : undefined,
        ),
      ),
    );
  const [diffuseLayers, specularLayers] = await Promise.all([
    layers('diffuse'),
    layers('specular'),
  ]);
  return composeDecalAtlases(
    resolvedWithPartNames,
    diffuseLayers,
    specularLayers,
  );
};

/**
 * A figure part's textures on a body, dyed as the client dyes them: undefined while they load,
 * and when the dyes have no strength (the part's published textures have its own dyes)
 */
export const useDyedTextures = (
  part: string,
  body: FigureBody | undefined,
  dyes: PartDyes | undefined,
  variantRequests: readonly number[] = [],
) => {
  const dataProvider = useWartoolDataProvider();
  const enabled =
    body != null &&
    dyes != null &&
    (hasStrength(dyes.diffuse) || hasStrength(dyes.specular));
  const { data } = useQuery({
    queryKey: ['figurePartDyes', part, body, dyes, variantRequests],
    queryFn: async () => {
      const figurePart = await loadFigurePart(dataProvider, part);
      return figurePart == null
        ? emptyDyedTextures()
        : loadFigureTextures(
            dataProvider,
            [{ part: figurePart, partName: part, dyes: dyes! }],
            body!,
            variantRequests,
          );
    },
    enabled,
    // Keep the previous appearance texture while the next colour/figure-part texture is
    // composed. The old atlas remains valid for this same body until its replacement arrives.
    placeholderData: (previousData, previousQuery) =>
      previousQuery?.queryKey[2] === body ? previousData : undefined,
    staleTime: Infinity,
  });
  return enabled ? data : undefined;
};

/** No dyes: each decal keeps its own */
const ownDyes: PartDyes = {
  diffuse: [0, 0, 0, 0, 0, 0, 0, 0],
  specular: [0, 0, 0, 0, 0, 0, 0, 0],
};

/**
 * The textures the figure parts named in `uses` (their figleaf names, in the order the client
 * paints them) make on a body, each with its dyes: undefined while they load
 */
export const usePartTextures = (
  uses: { part: string; dyes?: PartDyes }[] | undefined,
  body: FigureBody | undefined,
  variantRequests: readonly number[] = [],
) => {
  const dataProvider = useWartoolDataProvider();
  const enabled = uses != null && body != null && uses.length > 0;
  const { data } = useQuery({
    queryKey: ['partTextures', uses, body, variantRequests],
    queryFn: async () => {
      const parts = await Promise.all(
        uses!.map((use) => loadFigurePart(dataProvider, use.part)),
      );
      return loadFigureTextures(
        dataProvider,
        uses!.flatMap((use, i) => {
          const part = parts[i];
          return part == null
            ? []
            : [{ part, partName: use.part, dyes: use.dyes ?? ownDyes }];
        }),
        body!,
        variantRequests,
      );
    },
    enabled,
    placeholderData: (previousData, previousQuery) =>
      previousQuery?.queryKey[2] === body ? previousData : undefined,
    staleTime: Infinity,
  });
  return enabled ? data : undefined;
};

/**
 * The textures of a whole figure on a body (`uses` its figleaf figure part ids, in order, with
 * their dyes), as the client composites a character's skin: undefined while they load
 */
export const useFigureTextures = (
  uses: { figurePart: number; dyes: PartDyes }[] | undefined,
  body: FigureBody | undefined,
  variantRequests: readonly number[] = [],
) => {
  const dataProvider = useWartoolDataProvider();
  const enabled = uses != null && body != null && uses.length > 0;
  const { data } = useQuery({
    queryKey: ['figureTextures', uses, body, variantRequests],
    queryFn: async () => {
      const { data: parts } = await dataProvider.getMany<
        FigurePart & { id: number }
      >('figleaffigureparts', {
        ids: [...new Set(uses!.map((use) => use.figurePart))],
      });
      const byId = new Map(parts.map((part) => [part.id, part]));
      return loadFigureTextures(
        dataProvider,
        uses!.flatMap((use) => {
          const part = byId.get(use.figurePart);
          return part == null ? [] : [{ part, dyes: use.dyes }];
        }),
        body!,
        variantRequests,
      );
    },
    enabled,
    placeholderData: (previousData, previousQuery) =>
      previousQuery?.queryKey[2] === body ? previousData : undefined,
    staleTime: Infinity,
  });
  return enabled ? data : undefined;
};
