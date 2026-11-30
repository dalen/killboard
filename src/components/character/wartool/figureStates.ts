import { EquipSlot } from '@/__generated__/graphql';

export type GearPreviewHairState = 'full' | 'hat' | 'helm' | 'none';
export type VisibleFigurePart = [string, { body: string; equipSlot: EquipSlot }];

const hairStateForVariantMask = (requestedVariants: number): GearPreviewHairState | undefined => {
  switch (requestedVariants & 0xf) {
    case 2: return 'hat';
    case 4: return 'helm';
    case 8: return 'none';
    default: return undefined;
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

/** Resolve visible equipment overrides in the source-defined order; the last nonzero request wins. */
export const resolveGearPreviewHairState = (
  visibleParts: VisibleFigurePart[],
  requestedVariantsForPart: (part: string) => number,
): GearPreviewHairState => {
  let state: GearPreviewHairState = 'full';
  const priority = new Map(hairStateSlotPriority.map((slot, index) => [slot, index]));
  for (const [part] of [...visibleParts].sort((a, b) => (priority.get(a[1].equipSlot) ?? 99) - (priority.get(b[1].equipSlot) ?? 99))) {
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
    const prefix = `${part}__`;
    const stateEntries = Object.keys(figureParts).filter((candidate) => candidate.startsWith(prefix) && figureParts[candidate]?.includes(body));
    if (!stateEntries.length) return [part];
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
