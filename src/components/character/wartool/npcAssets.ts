import { useQuery } from '@tanstack/react-query';
import { EquipSlot } from '@/__generated__/graphql';
import type { PartDyes } from './dyes';
import type { PublishedHairVariantIndex } from './figureStates';

export const clientAssetsUrl = 'https://assets.warol.net/live';

/** A creature model's entry in the NPC index: the skeleton it is rigged to and its animation set */
export type NpcIndexEntry = { skeleton: string; set: number };

/** An animation set: per stance list (un unarmed, ar, gs, mnt_un...), each action's motion file */
export type AnimSet = {
  set: number;
  skeletons: string[];
  lists: Record<string, Record<string, string | null>>;
};

/** The creature model's NPC, skinned, with its textures and its ready animation */
export const npcModelUrl = (creatureModelId: number) =>
  `${clientAssetsUrl}/npcs/${creatureModelId}.glb`;

/** An equipment model, named by its item model's NIF name in lower case */
export const equipmentUrl = (model: string) =>
  `${clientAssetsUrl}/art/equipment/${model.toLowerCase()}.glb`;

/** An equipment model to show on one of an NPC's attach bones (Attach_Mainhand, Stow_BackR...) */
export type HeldItem = {
  model: string;
  bone: string;
  /** Its held slot (0 main hand, 1 off hand, 2 ranged), for what motion events do to it */
  slot?: number;
  /** The node it is put away on when a motion event stows it */
  stowBone?: string;
  /** Weapons outside the active stance start at their stowed attachment. */
  initiallyStowed?: boolean;
};

/** An item an NPC wears: its object CSV id, the dyes it is dyed with, and its equip slot */
export type WornItem = { modelId: number; dyes?: PartDyes; slot?: number };

/** Appearance packet slots, distinct from the character-window equipment indices. */
export const appearanceSlotByEquipSlot: Partial<Record<EquipSlot, number>> = {
  [EquipSlot.MainHand]: 10,
  [EquipSlot.OffHand]: 11,
  [EquipSlot.RangedWeapon]: 12,
  [EquipSlot.Body]: 20,
  [EquipSlot.Gloves]: 21,
  [EquipSlot.Boots]: 22,
  [EquipSlot.Helm]: 23,
  [EquipSlot.Shoulder]: 24,
  [EquipSlot.Back]: 27,
  [EquipSlot.Belt]: 28,
};

/**
 * The appearance slots in the order the client builds a figure from them, so paints its items'
 * decals in (BuildEntitySpanData 0x00450168): pants, shirt and back first, helm last.
 */
const wornSlotOrder = [26, 25, 27, 20, 22, 21, 24, 28, 23];

/** A worn item's place in the order its decals are painted; other slots after, as given */
export const wornRank = (slot: number | undefined) => {
  const rank = slot == null ? -1 : wornSlotOrder.indexOf(slot);
  return rank === -1 ? wornSlotOrder.length : rank;
};

/**
 * The figure parts (armour, cloaks and what characters are made of) published on each player
 * body, and the part each worn item model shows
 */
export type FiguresIndex = {
  bodies: Record<string, { race: number; gender: number; skeleton: string }>;
  /** Each part's bodies */
  parts: Record<string, string[]>;
  /** The source-published hair state variants available by body */
  variants?: PublishedHairVariantIndex;
  /** Each object CSV id's part, with per-career parts for career-switched items */
  items: Record<string, { part: string; careers?: Record<string, string> }>;
};

/** A figure part on a body, skinned on the body's skeleton */
export const figurePartUrl = (part: string, body: string) =>
  `${clientAssetsUrl}/art/figures/${part}/${body}.glb`;

/** The player body rigged to `skeleton`, if it is one */
export const figureBody = (index: FiguresIndex, skeleton: string) =>
  Object.entries(index.bodies).find(
    ([, entry]) => entry.skeleton === skeleton,
  )?.[0];

/** Whether the figure part is published on the body */
export const hasFigurePart = (
  index: FiguresIndex,
  part: string,
  body: string,
) => Object.hasOwn(index.parts, part) && index.parts[part].includes(body);

/** The figure part a worn item model shows on an NPC rigged to `skeleton`, if one is published */
export const itemPart = (
  index: FiguresIndex,
  modelId: number,
  careerId?: string,
) => {
  const item = index.items[modelId];
  return (
    (careerId == null ? undefined : item?.careers?.[careerId]) ?? item?.part
  );
};

/** A worn item's FigurePart for the selected career, falling back to its generic mapping. */
export const wornPart = (
  index: FiguresIndex,
  modelId: number,
  skeleton: string,
  careerId?: string,
) => {
  const body = figureBody(index, skeleton);
  const part = itemPart(index, modelId, careerId);
  return body != null && part != null && hasFigurePart(index, part, body)
    ? { part, body }
    : null;
};

/**
 * The figure part of a worn item model that has no meshes on the body, only decals, which the
 * client paints on the skin the other parts' meshes show (an Empire guard's pants): null when the
 * item shows no part, or one with meshes
 */
export const paintedPart = (
  index: FiguresIndex,
  modelId: number,
  skeleton: string,
  careerId?: string,
) => {
  const body = figureBody(index, skeleton);
  const part = itemPart(index, modelId, careerId);
  return body != null && part != null && !hasFigurePart(index, part, body)
    ? { part, body }
    : null;
};

/** A motion: the skeleton with one animation, which plays on any NPC rigged to it */
export const motionUrl = (motion: string) =>
  `${clientAssetsUrl}/art/anims/${motion}.glb`;

/**
 * How much bigger the creature model's held items are drawn: its monnifs.csv row's Weapon Scale
 * (1.2 for a dwarf, 1.4 for an orc), 1 when 0 (Entity__RefreshSlotVisualData 0x00453cce)
 */
const fetchJson = async <T>(url: string): Promise<T> => {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`${url}: HTTP ${response.status}`);
  }
  return (await response.json()) as T;
};

/** The NPC index, by creature model id; it only changes with the client, so it is fetched once */
export const useNpcIndex = (initialData?: Record<string, NpcIndexEntry>) =>
  useQuery({
    queryKey: ['client-assets', 'npcs'],
    queryFn: () =>
      fetchJson<Record<string, NpcIndexEntry>>(
        `${clientAssetsUrl}/npcs/index.json`,
      ),
    initialData,
    staleTime: Infinity,
  });

export const useFiguresIndex = (initialData?: FiguresIndex) =>
  useQuery({
    queryKey: ['client-assets', 'figures'],
    queryFn: () =>
      fetchJson<FiguresIndex>(`${clientAssetsUrl}/art/figures/index.json`),
    initialData,
    staleTime: Infinity,
  });

export const useAnimSet = (set: number | undefined) =>
  useQuery({
    queryKey: ['client-assets', 'animsets', set],
    queryFn: () =>
      fetchJson<AnimSet>(`${clientAssetsUrl}/animsets/${set}.json`),
    enabled: set != null,
    staleTime: Infinity,
  });

/**
 * The stance (anim list tag) of each wield, the anim_matrix.csv value for what the hands hold:
 * the anim list of the wield's ready state in the client's anim_statedef_lookup.xml
 */
const wieldStances: Record<number, string> = {
  1: 'un',
  2: 'hw',
  3: 'sp',
  4: 'ar',
  5: 'hws',
  6: 'sp',
  7: 'ri',
  8: 'ga',
  9: 'st',
  10: 'gs',
  11: 'po',
  13: 'dw',
  14: 'dg',
  15: 'dd',
  16: 'dg',
  21: 'th',
  22: 'ar',
  23: 'ri',
  24: 'pi',
  31: 'hwf',
};

/**
 * The client's anim_matrix.csv: for each main hand matrix kind (an object's animMatrixId, 0 when
 * empty), the wield for each off hand kind
 */
export const parseAnimMatrix = (text: string) => {
  const matrix = new Map<number, number[]>();
  for (const line of text.split(/\r?\n/)) {
    const [, mainHand, ...wields] = line.split(',');
    if (mainHand != null && /^\d+$/.test(mainHand)) {
      matrix.set(Number(mainHand), wields.map(Number));
    }
  }
  return matrix;
};

/** The stance (anim list tag) of a wield, if it has its own */
export const stanceOfWield = (wield: number): string | undefined =>
  wieldStances[wield];

/** The stance a creature holding objects of these matrix kinds stands in, if it has its own */
export const wieldStance = (
  matrix: Map<number, number[]>,
  mainHandKind: number,
  offHandKind: number,
): string | undefined =>
  stanceOfWield(matrix.get(mainHandKind)?.[offHandKind] ?? 0);

export const useAnimMatrix = () =>
  useQuery({
    queryKey: ['client-assets', 'anim_matrix'],
    queryFn: async () => {
      const url = `${clientAssetsUrl}/data/gamedata/anim_matrix.csv`;
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`${url}: HTTP ${response.status}`);
      }
      return parseAnimMatrix(await response.text());
    },
    staleTime: Infinity,
  });

const stanceOrder = (stance: string) => (stance === 'un' ? 0 : 1);

/** The unarmed list first, then the rest by name */
export const sortedStances = (animSet: AnimSet) =>
  Object.keys(animSet.lists).toSorted(
    (a, b) => stanceOrder(a) - stanceOrder(b) || a.localeCompare(b),
  );
