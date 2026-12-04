// Player-only pose policy. Equipment remains equipped when its visual is stowed.
export type WeaponPose = {
  stance: string;
  rangedDrawn: boolean;
  hasWeapon: boolean;
};

/** The default idle motion for a weapon-resolved stance, using a known ready clip only. */
export const defaultReadyMotion = (
  animationLists:
    | Readonly<Record<string, Readonly<Record<string, string | null>>>>
    | undefined,
  stance: string,
): string | null => {
  const options = Object.entries(animationLists?.[stance] ?? {}).filter(
    ([, motion]) => motion != null,
  );
  const ready =
    options.find(([name]) => name.toLowerCase() === 'cor_ready') ??
    options.find(([name]) => /(?:^|[_-])ready$/i.test(name));
  return ready?.[1] ?? null;
};

export const weaponStancesForEquipment = (
  mainKind: number,
  offKind: number,
  rangedKind: number,
  available: readonly string[],
  lookup: (main: number, off: number) => string | undefined,
): string[] => {
  const availableByKey = new Map(
    available.map((stance) => [stance.toLowerCase(), stance]),
  );
  const allowed = new Set<string>();
  const include = (stance: string | undefined) => {
    if (!stance) return;
    const key = stance.toLowerCase();
    if (key !== 'un' && key !== 'fly' && availableByKey.has(key))
      allowed.add(key);
  };

  if (mainKind || offKind) include(lookup(mainKind, offKind));
  if (rangedKind) include(lookup(rangedKind, 0));
  if (!mainKind && !offKind && !rangedKind && availableByKey.has('un'))
    allowed.add('un');

  return available.filter((stance) => allowed.has(stance.toLowerCase()));
};

export const resolveWeaponPose = (
  meleeKind: number,
  offKind: number,
  rangedKind: number,
  requested: string,
  available: readonly string[],
  lookup: (main: number, off: number) => string | undefined,
): WeaponPose => {
  const melee = meleeKind || offKind ? lookup(meleeKind, offKind) : undefined;
  const ranged = rangedKind ? lookup(rangedKind, 0) : undefined;
  const usable = (tag: string | undefined): tag is string =>
    tag !== undefined && tag !== '' && tag !== 'un' && available.includes(tag);
  const meleeReady = usable(melee);
  const rangedReady = usable(ranged);
  const hasWeapon = Boolean(meleeKind || offKind || rangedKind);
  const preferred =
    hasWeapon && available.includes(requested)
      ? requested
      : meleeReady
        ? melee
        : rangedReady
          ? ranged
          : 'un';
  const stance = available.includes(preferred)
    ? preferred
    : available.includes('un')
      ? 'un'
      : (available[0] ?? 'un');
  return {
    stance,
    rangedDrawn:
      rangedReady && stance === ranged && (!meleeReady || stance !== melee),
    hasWeapon,
  };
};

export const weaponIsStowed = (slot: string, rangedDrawn: boolean): boolean =>
  slot === 'RANGED_WEAPON' ? !rangedDrawn : rangedDrawn;
