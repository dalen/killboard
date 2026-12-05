import type { EquipSlot } from '@/__generated__/graphql';

export type TrophyPoint = { location: number; index: number };
export type TrophyPlacement = TrophyPoint & { itemId: string };

export const trophyPoint = (
  location: number | null | undefined,
  index: number | null | undefined,
): TrophyPoint | undefined =>
  location != null &&
  Number.isInteger(location) &&
  location >= 1 &&
  location <= 59 &&
  index != null &&
  Number.isInteger(index) &&
  index >= 0 &&
  index <= 4
    ? { location, index }
    : undefined;

export const trophyPointKey = ({ location, index }: TrophyPoint) =>
  location * 5 + index;

type TrophyChoice = {
  slot: EquipSlot;
  point?: TrophyPoint;
  autoPlace: boolean;
};

export const placePreviewTrophies = (
  choices: readonly TrophyChoice[],
  available: readonly TrophyPoint[],
) => {
  const occupied = new Set(
    choices.flatMap(({ point }) => (point ? [trophyPointKey(point)] : [])),
  );
  const result = new Map<EquipSlot, TrophyPoint>();
  for (const { slot, point, autoPlace } of choices) {
    const placement =
      point ??
      (autoPlace
        ? available.find((entry) => !occupied.has(trophyPointKey(entry)))
        : undefined);
    if (placement != null) {
      occupied.add(trophyPointKey(placement));
      result.set(slot, placement);
    }
  }
  return result;
};

export const nextTrophyPoint = (
  available: readonly TrophyPoint[],
  current: TrophyPoint | undefined,
  direction: -1 | 1,
) => {
  const currentKey = current == null ? -1 : trophyPointKey(current);
  const ordered = direction > 0 ? available : available.toReversed();
  return (
    ordered.find((point) =>
      direction > 0
        ? trophyPointKey(point) > currentKey
        : trophyPointKey(point) < currentKey,
    ) ?? ordered[0]
  );
};
