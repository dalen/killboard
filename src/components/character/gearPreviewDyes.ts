/**
 * Dyeing a figure part's decals as the client does, ported from WarLib.Character.Skin's
 * Composite.cs (WAR.exe's TintingMaskData::Calculate and Texture__BlendTileData): each colour
 * channel gets a curve taking the tint set's reference colours to the dye, and a decal's tint
 * layer picks, per texel, how much of dye A and dye B it takes.
 */

/** R, G, B and strength of dye A, then of dye B, 0 to 255 each */
export type DyeBytes = readonly number[];

/** A diffuse and a specular colour: R, G, B and strength each, as a dye's or a colour entry's */
export type DyeColour = {
  diffuse: readonly number[];
  specular: readonly number[];
};

/** What a part is dyed with: the diffuse layers' dyes A and B, and the specular layers' */
export type PartDyes = { diffuse: DyeBytes; specular: DyeBytes };

/** A packed colour's bytes: R, G, B and strength from the low byte up */
export const packedBytes = (packed: number) =>
  [0, 8, 16, 24].map((shift) => (packed >>> shift) & 0xff);

/** A figure part's dyes from its two colours, either of which can be missing */
export const partDyes = (
  a: DyeColour | undefined,
  b: DyeColour | undefined,
): PartDyes => {
  const none = [0, 0, 0, 0];
  return {
    diffuse: [...(a?.diffuse ?? none), ...(b?.diffuse ?? none)],
    specular: [...(a?.specular ?? none), ...(b?.specular ?? none)],
  };
};

/** Whether either dye has strength, so the dyes change anything */
export const hasStrength = (dyes: DyeBytes) =>
  (dyes[3] ?? 0) !== 0 || (dyes[7] ?? 0) !== 0;

/**
 * The decal's own dyes, each replaced by the figure's where the figure's has strength (a dye
 * without strength leaves the decal's own)
 */
export const overDecalDyes = (own: DyeBytes, figure: DyeBytes) =>
  [0, 1].flatMap((dye) => {
    const from = (figure[dye * 4 + 3] ?? 0) === 0 ? own : figure;
    return from.slice(dye * 4, dye * 4 + 4);
  });

/** Weights of dye A and dye B of the mix codes 0 to 14, in quarters */
export const mixWeights: readonly (readonly [number, number])[] = [
  [0, 0],
  [0, 0.25],
  [0, 0.5],
  [0, 0.75],
  [0, 1],
  [0.25, 0],
  [0.25, 0.25],
  [0.25, 0.5],
  [0.25, 0.75],
  [0.5, 0],
  [0.5, 0.25],
  [0.5, 0.5],
  [0.75, 0],
  [0.75, 0.25],
  [1, 0],
];

/**
 * The fit of one channel: `p` the reference, `q` the second reference, `r` the dye, `s` its
 * strength, all 0 to 1. Gives c0, c1, c2 of y = c0 x² + c1 x + c2, and the x from which y is 1.
 */
export const fitDyeChannel = (p: number, q: number, r: number, s: number) => {
  // 256 / 255: never reached
  const above = 1.003922;
  if (!(s > 0)) {
    return [0, 1, 0, 1];
  }
  if (!(p > 0) || !(s < 2)) {
    return [0, 0, r, above];
  }
  // A weak dye moves the target toward the reference
  const target = s < 1 ? (1 - s) * p + r * s : r;
  const [c0, c1, c2, threshold] = fitCurve(p, q, target, above);
  // Strength above 1 blends the curve toward the flat target
  if (s > 1) {
    const k = 2 - s;
    return [c0 * k, c1 * k, (s - 1) * target + k * c2, threshold];
  }
  return [c0, c1, c2, threshold];
};

/** The curve through (0, 0) and (p, r) that keeps below 1 up to q, as fitDyeChannel picks it */
const fitCurve = (p: number, q: number, r: number, above: number) => {
  const p2 = p * p;
  if (!(p2 < r)) {
    // Through (0, 0) and (p, r)
    return [r / p2, 0, 0, above] as const;
  }
  if (!(p < r)) {
    // Through (0, 0), (p, r) and (1, 1)
    const c0 = (r - p) / ((p - 1) * p);
    return [c0, 1 - c0, 0, above] as const;
  }
  if (p >= q * r || p >= q) {
    return [0, r / p, 0, above] as const;
  }
  if ((q * 2 - p) * p > q * q * r) {
    const inverse = 1 / ((p - q) * p * q);
    return [(q * r - p) * inverse, (p2 - q * q * r) * inverse, 0, 1] as const;
  }
  // Rising to 1 at m and flat after it
  const t = ((1 + Math.sqrt(1 - r)) * p) / r;
  const m = Math.max(Math.min(t, q), p);
  const inverse = 1 / m;
  return [-(inverse * inverse), inverse * 2, 0, m] as const;
};

/** A channel's curve as WAR.exe packs it: y = ((a v + b) v + c) >> 16 below the threshold, else 255 */
export type DyeCurve = { a: number; b: number; c: number; threshold: number };

const packCurve = ([
  c0 = 0,
  c1 = 0,
  c2 = 0,
  threshold = 0,
]: number[]): DyeCurve => ({
  a: Math.trunc(c0 * 257.003922),
  b: Math.trunc(c1 * 65_536),
  c: 0x80_00 - Math.trunc(c2 * -16_711_680),
  threshold: Math.trunc(threshold * 255),
});

export const applyCurve = (curve: DyeCurve, value: number) => {
  if (value >= curve.threshold) {
    return 255;
  }
  return Math.min(
    255,
    Math.max(
      0,
      Math.floor(((curve.a * value + curve.b) * value + curve.c) / 65_536),
    ),
  );
};

const identity = packCurve([0, 1, 0, 1]);

/** R, G and B curves: those of dye A and dye B, and of each mix code */
export type DyePalette = {
  dyeA: DyeCurve[];
  dyeB: DyeCurve[];
  mixes: DyeCurve[][];
};

/**
 * The curves of a decal's dyes, each from the references (`c1` the tint set's average colours,
 * `c2` its brightest, dye A's R, G, B then dye B's) to the dye. A mix code's weights the
 * references and the dyes by its quarters, scaled to a sum of 1 above it. Null when no dye has
 * strength.
 */
export const dyePalette = (
  dyes: DyeBytes,
  c1: readonly number[],
  c2: readonly number[],
): DyePalette | null => {
  if (!hasStrength(dyes)) {
    return null;
  }
  const pure = (dye: number) => {
    const strength = (dyes[dye * 4 + 3] ?? 0) / 255;
    return [0, 1, 2].map((channel) =>
      strength === 0
        ? identity
        : packCurve(
            fitDyeChannel(
              (c1[dye * 3 + channel] ?? 0) / 255,
              (c2[dye * 3 + channel] ?? 0) / 255,
              (dyes[dye * 4 + channel] ?? 0) / 255,
              strength,
            ),
          ),
    );
  };
  const strengthA = (dyes[3] ?? 0) / 255;
  const strengthB = (dyes[7] ?? 0) / 255;
  const mixes = mixWeights.map(([weightA, weightB]) => {
    let a = strengthA * weightA;
    let b = strengthB * weightB;
    const sum = a + b;
    if (sum > 1) {
      a /= sum;
      b /= sum;
    }
    return [0, 1, 2].map((channel) => {
      const p = ((c1[channel] ?? 0) * a + (c1[3 + channel] ?? 0) * b) / 255;
      const q = ((c2[channel] ?? 0) * a + (c2[3 + channel] ?? 0) * b) / 255;
      const r = ((dyes[channel] ?? 0) * a + (dyes[4 + channel] ?? 0) * b) / 255;
      return packCurve(fitDyeChannel(p, q, r, sum));
    });
  });
  return { dyeA: pure(0), dyeB: pure(1), mixes };
};

/**
 * The curves of a tint texel, whose red is dye A's weight and green dye B's, in quarters: all of
 * one dye is a block of that dye (or the mix code of it alone, which is the same at full
 * strength), anything else a mix code. None for a texel no dye reaches.
 */
const texelCurves = (palette: DyePalette, red: number, green: number) => {
  const a = Math.round((red / 255) * 4) / 4;
  const b = Math.round((green / 255) * 4) / 4;
  if (a === 1 && b === 0) {
    return palette.dyeA;
  }
  if (a === 0 && b === 1) {
    return palette.dyeB;
  }
  const code = mixWeights.findIndex(
    ([weightA, weightB]) => weightA === a && weightB === b,
  );
  return code > 0 ? palette.mixes[code] : undefined;
};

/**
 * Dyes a layer's RGBA pixels in place by its tint's (both `width` wide, the tint at least as tall
 * and wide as the layer): each texel through its mix code's curves
 */
export const dyePixels = (
  pixels: Uint8ClampedArray,
  width: number,
  tint: Uint8ClampedArray,
  tintWidth: number,
  palette: DyePalette,
) => {
  const height = pixels.length / 4 / width;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const at = (y * width + x) * 4;
      const tintAt = (y * tintWidth + x) * 4;
      const curves = texelCurves(
        palette,
        tint[tintAt] ?? 0,
        tint[tintAt + 1] ?? 0,
      );
      if (curves != null && (pixels[at + 3] ?? 0) > 0) {
        for (let channel = 0; channel < 3; channel++) {
          pixels[at + channel] = applyCurve(
            curves[channel]!,
            pixels[at + channel] ?? 0,
          );
        }
      }
    }
  }
};

/**
 * Paints a layer over an atlas, both RGBA: opaque texels replace, others blend by their alpha; a
 * layer made for a smaller atlas is enlarged by `scale`
 */
export const paintOver = (
  atlas: Uint8ClampedArray,
  atlasWidth: number,
  layer: Uint8ClampedArray,
  layerWidth: number,
  scale = 1,
) => {
  const atlasHeight = atlas.length / 4 / atlasWidth;
  const layerHeight = layer.length / 4 / layerWidth;
  for (let y = 0; y < layerHeight; y++) {
    for (let x = 0; x < layerWidth; x++) {
      const from = (y * layerWidth + x) * 4;
      const alpha = layer[from + 3] ?? 0;
      if (alpha === 0) {
        continue;
      }
      for (let sy = 0; sy < scale && y * scale + sy < atlasHeight; sy++) {
        for (let sx = 0; sx < scale && x * scale + sx < atlasWidth; sx++) {
          const to = ((y * scale + sy) * atlasWidth + x * scale + sx) * 4;
          for (let channel = 0; channel < 3; channel++) {
            atlas[to + channel] =
              alpha === 255
                ? (layer[from + channel] ?? 0)
                : Math.floor(
                    ((layer[from + channel] ?? 0) * alpha +
                      (atlas[to + channel] ?? 0) * (255 - alpha) +
                      127) /
                      255,
                  );
          }
          atlas[to + 3] = Math.max(alpha, atlas[to + 3] ?? 0);
        }
      }
    }
  }
};

/** A resolved, already-selected client dye pair for one Figleaf color channel. */
export type WarDyePair = { dyeA?: DyeColour; dyeB?: DyeColour };

/** Convert two selected palette entries to Wartool's packed byte order. */
export const packDyePair = (
  { dyeA, dyeB }: WarDyePair,
  kind: 'diffuse' | 'specular',
): DyeBytes => {
  const none = [0, 0, 0, 0];
  return [...(dyeA?.[kind] ?? none), ...(dyeB?.[kind] ?? none)];
};

export type DyeImageLayer = {
  atlas: number;
  /** Source image whose pixels are color-mapped by this decal. */
  image: CanvasImageSource;
  /** Figleaf tint texture: red is dye A weight, green is dye B weight. */
  tint: CanvasImageSource;
  /** Average and maximum dye reference colors from this layer's TintSet. */
  average: readonly number[];
  maximum: readonly number[];
  dyes: DyeBytes;
  /** Original decal atlas scale. Published client layers can be smaller than the atlas. */
  scale?: number;
  /** Atlas size recorded for the decal mask, when known from decal-sizes.json. */
  nominalSize?: number;
};

const canvasPixels = (source: CanvasImageSource) => {
  const dimensions =
    source instanceof HTMLImageElement
      ? { width: source.naturalWidth, height: source.naturalHeight }
      : source instanceof HTMLVideoElement
        ? { width: source.videoWidth, height: source.videoHeight }
        : 'displayWidth' in source
          ? { width: source.displayWidth, height: source.displayHeight }
          : (source as { width: number; height: number });
  const { width, height } = dimensions;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context || width <= 0 || height <= 0) return undefined;
  context.drawImage(source, 0, 0);
  return {
    width,
    height,
    data: context.getImageData(0, 0, width, height).data,
  };
};

/** Compose selected dye channels for Figleaf layers, preserving per-pixel A/B tint masks. */
export const composeDyeAtlases = (layers: DyeImageLayer[], opaque = false) => {
  const sizes = new Map<number, number>();
  const decoded = layers.flatMap((layer) => {
    const image = canvasPixels(layer.image);
    const tint = canvasPixels(layer.tint);
    if (
      !image ||
      !tint ||
      image.width !== tint.width ||
      image.height !== tint.height
    )
      return [];
    const palette = dyePalette(layer.dyes, layer.average, layer.maximum);
    const data = new Uint8ClampedArray(image.data);
    if (palette)
      dyePixels(
        data,
        image.width,
        new Uint8ClampedArray(tint.data),
        tint.width,
        palette,
      );
    const nominalSize =
      layer.nominalSize ??
      Math.max(
        512,
        2 ** Math.ceil(Math.log2(Math.max(image.width, image.height))),
      ) * (layer.scale ?? 1);
    sizes.set(layer.atlas, Math.max(sizes.get(layer.atlas) ?? 0, nominalSize));
    return [
      {
        ...layer,
        image: { data, width: image.width, height: image.height },
        nominalSize,
      },
    ];
  });
  const result = new Map<number, HTMLCanvasElement>();
  for (const [atlas, size] of sizes) {
    const pixels = new Uint8ClampedArray(size * size * 4);
    if (opaque)
      for (let alpha = 3; alpha < pixels.length; alpha += 4)
        pixels[alpha] = 255;
    for (const layer of decoded) {
      if (layer.atlas !== atlas) continue;
      paintOver(
        pixels,
        size,
        layer.image.data,
        layer.image.width,
        size / layer.nominalSize,
      );
    }
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    canvas
      .getContext('2d')
      ?.putImageData(new ImageData(pixels, size, size), 0, 0);
    result.set(atlas, canvas);
  }
  return result;
};

export type FigleafBody = { race: number; gender: number };
export type FigleafArtSwitch = {
  decalValues?: Record<string, number | null> | null;
  colors?: Record<string, number | null> | null;
};
export type FigleafPartDecal = Record<string, number | null> & {
  textureAtlasId: number;
  alphaBits: number;
  variants: number;
};
export type FigleafDyeSnapshot = {
  decals: Array<{
    id: number;
    type: string;
    maskIndex: number;
    diffuseNormalGlowIndex: number;
    tintSpecularIndex: number;
  }>;
  strings: Record<string, string>;
  tintSets: Array<{
    maskSourceIndex: number;
    colorSourceIndex: number;
    tintSourceIndex: number;
    dye1Red: number;
    dye1Green: number;
    dye1Blue: number;
    dye2Red: number;
    dye2Green: number;
    dye2Blue: number;
    maxDye1Red: number;
    maxDye1Green: number;
    maxDye1Blue: number;
    maxDye2Red: number;
    maxDye2Green: number;
    maxDye2Blue: number;
  }>;
};
export type FigleafDyePart = {
  requestedVariants: number;
  decals: FigleafPartDecal[];
};
export type FigleafResolvedDyes = {
  diffuse: DyeBytes;
  specular: DyeBytes;
};
export type FigurePartPaletteBinding = {
  primary: number | null;
  secondary: number | null;
  defaultDiffuse?: readonly number[];
  defaultSpecular?: readonly number[];
};
export type IndexedAppearanceDyes = {
  index: number;
  dyes: FigleafResolvedDyes;
};

/**
 * Apply CharacterArt colour choices to both FigurePart dye channels independently.
 * Unmapped or unavailable choices retain the FigurePart's own diffuse/specular defaults,
 * matching Wartool characterArt.ts lookDyes().
 */
export const resolveFigurePartAppearanceDyes = (
  binding: FigurePartPaletteBinding,
  palettes: readonly IndexedAppearanceDyes[],
): FigleafResolvedDyes => {
  const diffuse = Array.from(
    { length: 8 },
    (_, index) => binding.defaultDiffuse?.[index] ?? 0,
  );
  const specular = Array.from(
    { length: 8 },
    (_, index) => binding.defaultSpecular?.[index] ?? 0,
  );
  for (const [channel, paletteIndex] of [
    binding.primary,
    binding.secondary,
  ].entries()) {
    if (paletteIndex == null) continue;
    const selected = palettes.find(
      (palette) => palette.index === paletteIndex,
    )?.dyes;
    if (!selected) continue;
    for (let component = 0; component < 4; component += 1) {
      diffuse[channel * 4 + component] =
        selected.diffuse[component] ?? diffuse[channel * 4 + component] ?? 0;
      specular[channel * 4 + component] =
        selected.specular[component] ?? specular[channel * 4 + component] ?? 0;
    }
  }
  return { diffuse, specular };
};
export type FigleafPartDyeSource = {
  decals: ReturnType<typeof resolveFigleafPartDecals>;
  dyes: FigleafResolvedDyes;
};

// Decal and tint assets are immutable and frequently reused across dye selections.
// Keep decoded browser bitmaps for the lifetime of this page so UI changes recompose
// locally instead of refetching and decoding identical source atlases.
const dyeImageBitmapCache = new Map<string, Promise<ImageBitmap | undefined>>();

/** Character-art colour choices use their own RGB palette (not DyeInfo IDs). */
export const solidAppearanceDyes = (hex: string): FigleafResolvedDyes => {
  const match = /^#?([\da-f]{6})$/i.exec(hex);
  if (!match)
    return {
      diffuse: [0, 0, 0, 0, 0, 0, 0, 0],
      specular: [0, 0, 0, 0, 0, 0, 0, 0],
    };
  const value = Number.parseInt(match[1]!, 16);
  const rgb = [(value >>> 16) & 255, (value >>> 8) & 255, value & 255];
  // Character-art palettes are one diffuse tint. Both channels receive the same value so
  // every painted region in the part follows that palette swatch; specular stays source-authentic.
  return {
    diffuse: [...rgb, 255, ...rgb, 255],
    specular: [0, 0, 0, 0, 0, 0, 0, 0],
  };
};

/** A character-art palette entry is already a game-authored A-channel colour. */
export const appearanceColorDyes = (
  diffuse: readonly number[],
  specular: readonly number[],
): FigleafResolvedDyes => ({
  diffuse: [...diffuse.slice(0, 4), 0, 0, 0, 0],
  specular: [...specular.slice(0, 4), 0, 0, 0, 0],
});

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
];

const switchValue = (
  values: Record<string, number | null> | null | undefined,
  body: FigleafBody,
) => values?.[switchSlots[body.race * 3 + body.gender] ?? ''] ?? null;

const stripPng = (name: string | undefined) =>
  name?.replace(/\.png$/i, '').toLowerCase();

const resolveFigleafSource = (
  male: number | null | undefined,
  female: number | null | undefined,
  artSwitch: number | null | undefined,
  switches: Record<string, FigleafArtSwitch>,
  field: 'decalValues' | 'colors',
  body: FigleafBody,
) =>
  artSwitch == null
    ? ((body.gender === 2 ? female : male) ?? null)
    : switchValue(switches[String(artSwitch)]?.[field], body);

const resolveFigleafDecal = (
  decal: FigleafPartDecal,
  switches: Record<string, FigleafArtSwitch>,
  body: FigleafBody,
) => {
  const ref = (
    maleKey: string,
    femaleKey: string,
    switchKey: string,
    field: 'decalValues' | 'colors' = 'decalValues',
  ) =>
    resolveFigleafSource(
      decal[maleKey],
      decal[femaleKey],
      decal[switchKey],
      switches,
      field,
      body,
    );
  return {
    atlas: decal.textureAtlasId,
    mask: ref('maskMale', 'maskFemale', 'maskArtSwitch'),
    diffuse: ref('diffuseMale', 'diffuseFemale', 'diffuseArtSwitch'),
    specular: ref('specularMale', 'specularFemale', 'specularArtSwitch'),
    diffuseTint: ref(
      'diffuseTintMale',
      'diffuseTintFemale',
      'diffuseTintArtSwitch',
    ),
    specularTint: ref(
      'specularTintMale',
      'specularTintFemale',
      'specularTintSwitch',
    ),
    diffuseDyeA: ref(
      'diffuseDyeA',
      'diffuseDyeA',
      'diffuseDyeAArtSwitch',
      'colors',
    ),
    diffuseDyeB: ref(
      'diffuseDyeB',
      'diffuseDyeB',
      'diffuseDyeBArtSwitch',
      'colors',
    ),
    specularDyeA: ref(
      'specularDyeA',
      'specularDyeA',
      'specularDyeAArtSwitch',
      'colors',
    ),
    specularDyeB: ref(
      'specularDyeB',
      'specularDyeB',
      'specularDyeBArtSwitch',
      'colors',
    ),
  };
};

/** Resolve client Figleaf switch IDs into source decals for one actual race/body. */
export const resolveFigleafPartDecals = (
  part: FigleafDyePart,
  switches: Record<string, FigleafArtSwitch>,
  body: FigleafBody,
  variantRequests: number[] = [part.requestedVariants],
) => {
  let variants = 0x11111111;
  for (const mask of variantRequests) {
    for (let group = 0; group < 8; group++) {
      const nibble = (mask >>> (group * 4)) & 0xf;
      if (nibble)
        variants =
          (variants & ~(0xf << (group * 4))) |
          ((1 << (31 - Math.clz32(nibble))) << (group * 4));
    }
  }
  return part.decals
    .filter((decal) => ((decal.variants >>> 0) & variants) >>> 0 === variants)
    .map((decal) => resolveFigleafDecal(decal, switches, body));
};

/** Create masked diffuse/specular atlases for one part, using Wartool's source and tint records. */
export const composeFigleafPartDyes = async (
  sources: FigleafPartDyeSource[],
  snapshot: FigleafDyeSnapshot,
  figleafStrings: Record<string, string>,
  assetRoot = 'https://assets.warol.net/live',
) => {
  const imageById = (id: number | null) =>
    id == null ? undefined : figleafStrings[String(id)];
  const layers: Record<'diffuse' | 'specular', DyeImageLayer[]> = {
    diffuse: [],
    specular: [],
  };
  const tintSetByKey = new Map(
    snapshot.tintSets.map((entry) => [
      `${entry.maskSourceIndex},${entry.colorSourceIndex},${entry.tintSourceIndex}`,
      entry,
    ]),
  );
  const load = (url: string) => {
    const cached = dyeImageBitmapCache.get(url);
    if (cached) return cached;
    const bitmap = fetch(url)
      .then(async (response) =>
        response.ok
          ? createImageBitmap(await response.blob(), {
              premultiplyAlpha: 'none',
              colorSpaceConversion: 'none',
            })
          : undefined,
      )
      .catch((error) => {
        dyeImageBitmapCache.delete(url);
        throw error;
      });
    dyeImageBitmapCache.set(url, bitmap);
    return bitmap;
  };
  await Promise.all(
    sources.flatMap(({ decals, dyes }) =>
      decals.map(async (decal) => {
        const mask = stripPng(imageById(decal.mask));
        if (!mask) return;
        for (const kind of ['diffuse', 'specular'] as const) {
          const sourceId = kind === 'diffuse' ? decal.diffuse : decal.specular;
          const sourceName = stripPng(imageById(sourceId));
          if (sourceId == null || !sourceName) continue;
          const tintId =
            kind === 'diffuse' ? decal.diffuseTint : decal.specularTint;
          const tintName = stripPng(imageById(tintId));
          const dyeA =
            kind === 'diffuse' ? decal.diffuseDyeA : decal.specularDyeA;
          const dyeB =
            kind === 'diffuse' ? decal.diffuseDyeB : decal.specularDyeB;
          const ownDyes = [
            ...packedBytes(dyeA ?? -1),
            ...packedBytes(dyeB ?? -1),
          ];
          const dyeBytes = overDecalDyes(
            ownDyes,
            kind === 'diffuse' ? dyes.diffuse : dyes.specular,
          );
          const [image, tint] = await Promise.all([
            load(
              `${assetRoot}/art/figures/decals/${mask}/${kind}/${sourceName}.png`,
            ),
            tintName
              ? load(
                  `${assetRoot}/art/figures/decals/${mask}/tint/${tintName}.png`,
                )
              : Promise.resolve(undefined),
          ]);
          if (!image) return;
          // Match Wartool figurePartDyes.ts: TintSet MaskSourceIndex uses the
          // resolved diffuse source for both channels; ColorSourceIndex is the
          // current diffuse/specular image source.
          const tintSet = tintSetByKey.get(
            `${decal.diffuse},${sourceId},${tintId}`,
          );
          if (tint && tintSet) {
            const average = [
              tintSet.dye1Red,
              tintSet.dye1Green,
              tintSet.dye1Blue,
              tintSet.dye2Red,
              tintSet.dye2Green,
              tintSet.dye2Blue,
            ];
            const maximum = [
              tintSet.maxDye1Red,
              tintSet.maxDye1Green,
              tintSet.maxDye1Blue,
              tintSet.maxDye2Red,
              tintSet.maxDye2Green,
              tintSet.maxDye2Blue,
            ];
            layers[kind].push({
              atlas: decal.atlas,
              image,
              tint,
              average,
              maximum,
              dyes: dyeBytes,
            });
          } else {
            layers[kind].push({
              atlas: decal.atlas,
              image,
              tint: image,
              average: [0, 0, 0, 0, 0, 0],
              maximum: [255, 255, 255, 255, 255, 255],
              dyes: [0, 0, 0, 0, 0, 0, 0, 0],
            });
          }
        }
      }),
    ),
  );
  return {
    diffuse: composeDyeAtlases(layers.diffuse),
    specular: composeDyeAtlases(layers.specular, true),
  };
};
