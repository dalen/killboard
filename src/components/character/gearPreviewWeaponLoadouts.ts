import { EquipSlot, ItemType } from '@/__generated__/graphql';

// Adapted from authorized Wartool castLoadouts.ts. Career skill flags and valid
// slot/type pairings are source-backed; this module has no Wartool runtime dependency.
const skill = {
  sword: 1,
  axe: 2,
  hammer: 4,
  basicShield: 8,
  advancedShield: 16,
  bow: 64,
  crossbow: 128,
  gun: 256,
  expertShield: 512,
  staff: 1024,
  dagger: 2048,
  spear: 8192,
  pistol: 16384,
  repeatingCrossbow: 65536,
  dualWield: 1048576,
  greatWeapons: 2097152,
  charm: 8388608,
};
const shields = skill.basicShield | skill.advancedShield;

// CareerLine ids follow the original client order, also used by careerAssetId.
const careerSkills: Record<number, number> = {
  1: skill.axe | skill.hammer | skill.greatWeapons | shields,
  2: skill.axe | skill.hammer | skill.dualWield | skill.greatWeapons,
  3: skill.staff | skill.greatWeapons,
  4: skill.gun | skill.hammer,
  5: skill.axe | skill.sword | skill.greatWeapons | shields,
  6:
    skill.axe |
    skill.hammer |
    skill.sword |
    skill.dualWield |
    skill.greatWeapons,
  7: skill.staff | skill.greatWeapons,
  8: skill.bow | skill.spear,
  9: skill.pistol | skill.sword | skill.dualWield,
  10: skill.sword | skill.greatWeapons | shields,
  11: skill.staff | skill.greatWeapons,
  12: skill.hammer | skill.charm | skill.greatWeapons | shields,
  13: skill.sword | skill.axe | skill.greatWeapons | shields,
  14: skill.axe | skill.hammer | skill.dualWield,
  15: skill.dagger | skill.charm,
  16: skill.staff | skill.greatWeapons,
  17: skill.sword | skill.greatWeapons | shields,
  18: skill.bow | skill.sword,
  19: skill.axe | skill.greatWeapons,
  20: skill.staff | skill.greatWeapons,
  21: skill.sword | skill.spear | skill.greatWeapons | shields,
  22: skill.dagger | skill.dualWield,
  23: skill.sword | skill.charm | skill.dualWield | shields,
  24: skill.staff | skill.greatWeapons,
};

export type WeaponKind = {
  key: string;
  label: string;
  slots: EquipSlot[];
  types: ItemType[];
  twoHanded?: boolean;
};
export type WeaponLoadoutSpec = {
  key: string;
  label: string;
  main: WeaponKind;
  off: WeaponKind | null;
  ranged: boolean;
};

const mainHand = [EquipSlot.MainHand, EquipSlot.EitherHand];
const offHand = [EquipSlot.OffHand, EquipSlot.EitherHand];
const melee = [
  { skill: skill.sword, type: ItemType.Sword, name: 'Sword' },
  { skill: skill.axe, type: ItemType.Axe, name: 'Axe' },
  { skill: skill.hammer, type: ItemType.Hammer, name: 'Hammer' },
  { skill: skill.dagger, type: ItemType.Dagger, name: 'Dagger' },
  { skill: skill.spear, type: ItemType.Spear, name: 'Spear' },
];
const ranged = [
  { skill: skill.bow, type: ItemType.Bow, name: 'Bow' },
  { skill: skill.crossbow, type: ItemType.Crossbow, name: 'Crossbow' },
  { skill: skill.gun, type: ItemType.Gun, name: 'Gun' },
  { skill: skill.pistol, type: ItemType.Pistol, name: 'Pistol' },
  {
    skill: skill.repeatingCrossbow,
    type: ItemType.RepeatingCrossbow,
    name: 'Repeating crossbow',
  },
];
const shield: WeaponKind = {
  key: 'shield',
  label: 'Shield',
  slots: offHand,
  types: [ItemType.BasicShield, ItemType.Shield, ItemType.ExpertShield],
};
const charm: WeaponKind = {
  key: 'charm',
  label: 'Charm',
  slots: offHand,
  types: [ItemType.Charm],
};
const offPistol: WeaponKind = {
  key: 'off-pistol',
  label: 'Pistol',
  slots: offHand,
  types: [ItemType.Pistol],
};
const can = (skills: number, flag: number) => (skills & flag) !== 0;
const oneHanded = (
  weapon: (typeof melee)[number],
  slots: EquipSlot[],
  hand: string,
): WeaponKind => ({
  key: `${hand}-${weapon.type}`,
  label: weapon.name,
  slots,
  types: [weapon.type],
  twoHanded: false,
});

export function loadoutSpecs(career: number): WeaponLoadoutSpec[] {
  const skills = careerSkills[career] ?? 0;
  const availableMelee = melee.filter((weapon) => can(skills, weapon.skill));
  const specs: WeaponLoadoutSpec[] = [];
  const add = (main: WeaponKind, off: WeaponKind | null, isRanged = false) =>
    specs.push({
      key: `${main.key}+${off?.key ?? ''}`,
      label: off ? `${main.label} and ${off.label.toLowerCase()}` : main.label,
      main,
      off,
      ranged: isRanged,
    });
  const pairs: Array<
    [boolean, (weapon: (typeof melee)[number]) => WeaponKind]
  > = [
    [can(skills, shields), () => shield],
    [can(skills, skill.charm), () => charm],
    [can(skills, skill.pistol), () => offPistol],
    [
      can(skills, skill.dualWield),
      (weapon) => oneHanded(weapon, offHand, 'off'),
    ],
  ];
  for (const [allowed, makeOff] of pairs)
    for (const weapon of allowed ? availableMelee : [])
      add(oneHanded(weapon, mainHand, 'main'), makeOff(weapon));
  for (const weapon of can(skills, skill.greatWeapons) ? availableMelee : []) {
    add(
      {
        key: `great-${weapon.type}`,
        label: `Great ${weapon.name.toLowerCase()}`,
        slots: mainHand,
        types: [weapon.type],
        twoHanded: true,
      },
      null,
    );
  }
  if (can(skills, skill.staff))
    add(
      {
        key: 'staff',
        label: 'Staff',
        slots: mainHand,
        types: [ItemType.Staff],
      },
      null,
    );
  for (const weapon of availableMelee)
    add(oneHanded(weapon, mainHand, 'main'), null);
  for (const weapon of ranged.filter((candidate) =>
    can(skills, candidate.skill),
  )) {
    add(
      {
        key: `ranged-${weapon.type}`,
        label: weapon.name,
        slots: [EquipSlot.RangedWeapon],
        types: [weapon.type],
      },
      null,
      true,
    );
  }
  return specs;
}

export function matrixWield(
  matrix: Map<number, number[]>,
  mainKind: number,
  offKind: number,
): number {
  return matrix.get(mainKind)?.[offKind] || 1;
}
