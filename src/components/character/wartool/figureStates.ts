import { EquipSlot } from '@/__generated__/graphql';

export type GearPreviewHairState = 'full' | 'hat' | 'helm' | 'none';
export type VisibleFigurePart = [
  string,
  { body: string; equipSlot: EquipSlot },
];

const hairStateForVariantMask = (
  requestedVariants: number,
): GearPreviewHairState | undefined => {
  const nibble = requestedVariants & 0xf;
  if (nibble === 0) return undefined;
  // Match resolveFigureVariantMask: when multiple variant bits are present,
  // the highest requested bit is the effective state in that nibble.
  const selected = 1 << (31 - Math.clz32(nibble));
  switch (selected) {
    case 1:
      return 'full';
    case 2:
      return 'hat';
    case 4:
      return 'helm';
    case 8:
      return 'none';
    default:
      return undefined;
  }
};

const hairStateSlotPriority: EquipSlot[] = [
  EquipSlot.Body,
  EquipSlot.Belt,
  EquipSlot.Boots,
  EquipSlot.Gloves,
  EquipSlot.Back,
  EquipSlot.Shoulder,
  EquipSlot.Helm,
];

/** Equipment request order used when rebuilding all eight FigurePart state nibbles. */
export const orderVisibleFigureParts = (
  visibleParts: VisibleFigurePart[],
): VisibleFigurePart[] => {
  const priority = new Map(
    hairStateSlotPriority.map((slot, index) => [slot, index]),
  );
  return [...visibleParts].sort(
    (a, b) =>
      (priority.get(a[1].equipSlot) ?? 99) -
      (priority.get(b[1].equipSlot) ?? 99),
  );
};

/** Preserve each currently worn FigurePart's complete 32-bit request in source order. */
export const resolveVisibleFigureStateRequests = (
  visibleParts: VisibleFigurePart[],
  requestedVariantsForPart: (part: string) => number,
): number[] =>
  orderVisibleFigureParts(visibleParts)
    .map(([part]) => requestedVariantsForPart(part) >>> 0)
    .filter((request) => request !== 0);

/** Resolve visible equipment overrides in the source-defined order; the last nonzero request wins. */
export const resolveGearPreviewHairState = (
  visibleParts: VisibleFigurePart[],
  requestedVariantsForPart: (part: string) => number,
): GearPreviewHairState => {
  let state: GearPreviewHairState = 'full';
  for (const [part] of orderVisibleFigureParts(visibleParts)) {
    const override = hairStateForVariantMask(requestedVariantsForPart(part));
    if (override) state = override;
  }
  return state;
};

/** Select matching published hair geometry, falling back only when no state metadata exists. */
export const resolveGearPreviewHairGeometry = (
  parts: string[],
  state: GearPreviewHairState,
  body: string,
  figureParts: Record<string, string[]>,
  stateMasksByHairPart: Record<string, number[]> = {},
) => {
  const partOverrides: Record<string, string> = {};
  let suppressHair = false;
  const resolved = parts.flatMap((part) => {
    if (!/(?:^|_)hair_/.test(part)) return [part];
    if (state === 'none') {
      suppressHair = true;
      return [];
    }
    if (state === 'full') return [part];
    const stateBit = state === 'hat' ? 2 : 4;
    const prefix = `${part}__`;
    const stateEntries = Object.keys(figureParts).filter(
      (candidate) =>
        candidate.startsWith(prefix) && figureParts[candidate]?.includes(body),
    );
    if (!stateEntries.length) {
      // Hair FigurePart decals carry the same variant masks as their geometry.
      // If source data declares this state but its state-specific GLB is not
      // published, omit that hairstyle for this state instead of showing full
      // hair through the helmet. The selected appearance stays unchanged.
      const sourceDeclaresState = (stateMasksByHairPart[part] ?? []).some(
        (mask) => (mask & 0xf) === stateBit,
      );
      if (!sourceDeclaresState) return [part];
      suppressHair = true;
      return [];
    }
    const statePart = `${part}__${state}`;
    if (figureParts[statePart]?.includes(body)) {
      partOverrides[part] = statePart;
      return [statePart];
    }
    suppressHair = true;
    return [];
  });
  return { parts: resolved, partOverrides, suppressHair };
};
