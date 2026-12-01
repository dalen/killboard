export type SkinPaletteTint = readonly [number, number, number];

const linearChannel = (value: number) => {
  const srgb = value / 255;
  return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
};

const parseHex = (hex: string) => {
  const match = /^#?([\da-f]{6})$/i.exec(hex);
  if (!match) return undefined;
  const value = Number.parseInt(match[1]!, 16);
  return [
    linearChannel((value >>> 16) & 255),
    linearChannel((value >>> 8) & 255),
    linearChannel(value & 255),
  ] as const;
};

/** Reproduce the pre-consolidation material tint relative to each part's neutral palette entry. */
export const resolveSkinPaletteTint = (
  selected: string | undefined,
  neutral: string | undefined,
): SkinPaletteTint | undefined => {
  if (!selected || !neutral) return undefined;
  const target = parseHex(selected);
  const baseline = parseHex(neutral);
  if (!target || !baseline || baseline.some((channel) => channel <= 0))
    return undefined;
  return [
    target[0] / baseline[0],
    target[1] / baseline[1],
    target[2] / baseline[2],
  ];
};
