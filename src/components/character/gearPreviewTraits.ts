export type TraitChoiceGroup = {
  index: number;
  options: Array<{ value: number; parts: string[] }>;
};

export type TraitPartLocations = Record<string, number[]>;

export type ResolvedTraitComposition = {
  /** Locations whose geometry is replaced by the art's choice groups. */
  decided: number[];
  /** Selected parts, each restricted to the geometry locations it owns. */
  parts: Array<{ part: string; locations: number[] }>;
};

/**
 * Mirrors Wartool characterArt.ts traitLook ownership using the compact local
 * FigurePart location index. A location is decided by every option in a choice
 * group, then supplied by the selected part with the fewest locations. Ties
 * follow source choice-group/part ordering, matching Wartool's <= replacement.
 */
export const resolveTraitComposition = (
  groups: TraitChoiceGroup[],
  selectedValues: Record<number, number | undefined>,
  locationsByPart: TraitPartLocations,
): ResolvedTraitComposition => {
  const decided = new Set<number>();
  for (const group of groups) {
    for (const option of group.options) {
      for (const part of option.parts) {
        for (const location of locationsByPart[part] ?? [])
          decided.add(location);
      }
    }
  }

  const selectedParts = groups.flatMap((group) => {
    const value = selectedValues[group.index];
    const option = group.options.find((candidate) => candidate.value === value);
    return option?.parts ?? [];
  });
  const owners = new Map<number, { part: string; size: number }>();
  for (const part of selectedParts) {
    const locations = locationsByPart[part] ?? [];
    for (const location of locations) {
      if (!decided.has(location)) continue;
      const owner = owners.get(location);
      if (!owner || locations.length <= owner.size)
        owners.set(location, { part, size: locations.length });
    }
  }

  const ownedByPart = new Map<string, number[]>();
  for (const part of selectedParts)
    if (!ownedByPart.has(part)) ownedByPart.set(part, []);
  for (const [location, owner] of owners)
    ownedByPart.get(owner.part)?.push(location);

  return {
    decided: [...decided].sort((a, b) => a - b),
    parts: [...ownedByPart].map(([part, locations]) => ({
      part,
      locations: locations.sort((a, b) => a - b),
    })),
  };
};
