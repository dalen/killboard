import { EquipSlot } from '@/__generated__/graphql';

export type GearPreviewHairState = 'full' | 'hat' | 'helm' | 'none';
export type PublishedHairVariantIndex = Record<
  string,
  Partial<Record<Exclude<GearPreviewHairState, 'full'>, string[]>>
>;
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

/** Resolve hair against the live index; an unavailable listed variant must not show full hair. */
export const resolveGearPreviewHairGeometry = (
  parts: string[],
  state: GearPreviewHairState,
  body: string,
  figureParts: Record<string, string[]>,
  publishedVariants?: PublishedHairVariantIndex,
) => {
  const partOverrides: Record<string, string> = {};
  let suppressHair = false;
  const resolved = parts.flatMap((part) => {
    if (!/(?:^|_)hair_/.test(part)) return [part];
    if (state === 'full') return [part];
    const statePart = `${part}__${state}`;
    const listedForBody = publishedVariants
      ? (publishedVariants[part]?.[state]?.includes(body) ?? false)
      : (figureParts[statePart]?.includes(body) ?? false);
    if (!listedForBody) return [part];
    if (figureParts[statePart]?.includes(body)) {
      partOverrides[part] = statePart;
      suppressHair = state === 'none';
      return [statePart];
    }

    // The live index lists the requested state for this body, but the state
    // GLB is unpublished. Suppress that hair rather than drawing it through gear.
    suppressHair = true;
    return [];
  });
  return { parts: resolved, partOverrides, suppressHair };
};
