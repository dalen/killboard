// Player-only pose policy. Equipment remains equipped when its visual is stowed.
export type WeaponPose = {
  stance: string;
  rangedDrawn: boolean;
  hasWeapon: boolean;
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
