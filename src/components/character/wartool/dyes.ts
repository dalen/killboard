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
