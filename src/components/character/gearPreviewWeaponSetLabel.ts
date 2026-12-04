export type WeaponSetKind = 'melee' | 'one-handed' | 'two-handed' | 'ranged';

const labelByKind: Record<WeaponSetKind, string> = {
  melee: 'Melee',
  'one-handed': 'One-handed',
  'two-handed': 'Two-handed',
  ranged: 'Ranged',
};

export const weaponSetDisplayLabel = (
  kind: WeaponSetKind,
  mainHandName: string,
  offHandName?: string,
) =>
  `${labelByKind[kind]} · ${mainHandName}${offHandName ? ` + ${offHandName}` : ''}`;
