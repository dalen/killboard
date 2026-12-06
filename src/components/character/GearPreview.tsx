import { gql } from '@apollo/client';
import {
  CHARACTER_CLOAK_HERALDRY_FRAGMENT,
  prepareHeraldry,
} from './wartool/heraldryProfile';
import { useApolloClient, useLazyQuery, useQuery } from '@apollo/client/react';
import { startTransition, useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ErrorMessage } from '@/components/global/ErrorMessage';
import { useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { Career, EquipSlot, Race } from '@/__generated__/graphql';
import type {
  CharacterCloakHeraldryFragment,
  CharacterItem as CharacterItemData,
  EquippedCharacterItemFragment,
  Gender,
  ItemFilterInput,
  ItemListEntryFragment,
  ItemType,
} from '@/__generated__/graphql';
import Tippy from '@tippyjs/react';
import { CharacterItemPopup } from '@/components/character/CharacterItemPopup';
import {
  appearanceColorDyes,
  resolveFigurePartAppearanceDyes,
  solidAppearanceDyes,
} from '@/components/character/gearPreviewDyes';
import type {
  FigleafArtSwitch,
  FigleafDyeSnapshot,
  FigleafPartDecal,
  FigleafResolvedDyes,
} from '@/components/character/gearPreviewDyes';
import { EQUIPPED_ITEM_FRAGMENT } from '@/components/character/CharacterItem';
import { ITEM_FRAGMENT } from '@/components/item/ItemIconWithPopup';
import { itemFigureClass, itemNameClass } from '@/itemUtils';
import { GearPreviewWeaponSelector } from './GearPreviewWeaponSelector';
import {
  resolveWeaponPose,
  weaponIsStowed,
  weaponStancesForEquipment,
} from './gearPreviewWeaponPose';
import { findSameLookMatch } from './gearPreviewSameLook';
import { armourSetDisplayLabel } from './gearPreviewArmourSetLabel';
import { dedupeSetsByMembership } from './gearPreviewSetMembership';
import { weaponSetDisplayLabel } from './gearPreviewWeaponSetLabel';
import type { SameLookGroup, SameLookMatch } from './gearPreviewSameLook';
import {
  type MiscHeldMotionRow,
  heldMotionRowsForWeaponPose,
} from './gearPreviewHeldMotion';
import { loadoutSpecs } from './gearPreviewWeaponLoadouts';
import {
  availableAppearanceOptions,
  firstAvailableAppearanceOption,
  matchesSelectedAppearanceBody,
  resolveAppearanceOption,
} from './gearPreviewAppearanceOptions';
import {
  getDefinedWeaponStance,
  heldItemMatchesWeaponKind,
} from './gearPreviewWeaponMetadata';
import type { HeldItemMetadata } from './gearPreviewWeaponMetadata';
import {
  NpcModelView as WartoolNpcModelView,
  preloadNpcViewer,
} from './wartool/NpcModelView';
import {
  type PreparedCharacterRender,
  prepareCharacterRender,
  prepareEquipmentAppearance,
} from './wartool/characterPreparation';
import { paperDollPlatform } from './paperDollPlatform';
import { mergeFigurePartSnapshots } from './wartool/sourceData';
import {
  mapImportedAppearanceTraits,
  profileGenderIndex,
  profileRaceIndex,
} from './gearPreviewProfileAppearance';
import {
  type TrophyPlacement,
  type TrophyPoint,
  nextTrophyPoint,
  placePreviewTrophies,
  trophyPoint,
  trophyPointKey,
} from './trophyPlacement';
import type { TrophyIndex } from './wartool/trophies';
import type { PublishedHairVariantIndex } from './wartool/figureStates';
import {
  appearanceSlotByEquipSlot,
  equipmentUrl,
  figureBody,
  figurePartUrl,
  itemPart,
  wornPart,
} from './wartool/npcAssets';
import './GearPreview.scss';

const ASSETS = 'https://assets.warol.net/live';
// Manual palette changes were visually verified on an unarmoured representative character.
const manualPalettePreviewVerified = true;

const GEAR_PREVIEW_ITEM_DYES = gql`
  fragment GearPreviewItemDyes on Item {
    dyeable
    basePrimaryDye {
      id
      name
    }
    baseSecondaryDye {
      id
      name
    }
  }
`;

const CHARACTER_GEAR = gql`
  query GetCharacterGearPreview($id: ID!) {
    character(id: $id) {
      id
      name
      career
      race
      gender
      modelId
      appearanceTraits
      showHelm
      showCloak
      showCloakHeraldry
      ...CharacterCloakHeraldry
      level
      renownRank
      items {
        ...EquippedCharacterItem
        trophyLocation
        trophyLocationIndex
        alternateAppearance {
          ...ItemListEntry
          ...GearPreviewItemDyes
          modelId
        }
        primaryDye {
          id
          name
        }
        secondaryDye {
          id
          name
        }
        item {
          ...GearPreviewItemDyes
          modelId
        }
      }
    }
  }
  ${EQUIPPED_ITEM_FRAGMENT}
  ${ITEM_FRAGMENT}
  ${GEAR_PREVIEW_ITEM_DYES}
  ${CHARACTER_CLOAK_HERALDRY_FRAGMENT}
`;
const SEARCH_GEAR_ITEMS = gql`
  query SearchGearPreviewItems(
    $where: ItemFilterInput!
    $career: Career!
    $first: Int!
  ) {
    items(where: $where, usableByCareer: $career, first: $first) {
      nodes {
        ...ItemListEntry
        ...GearPreviewItemDyes
        modelId
        itemSet {
          level
        }
      }
    }
  }
  ${ITEM_FRAGMENT}
  ${GEAR_PREVIEW_ITEM_DYES}
`;
const GET_GEAR_ITEMS = gql`
  query GetGearPreviewItems($ids: [ID!]!, $first: Int!) {
    items(where: { id: { in: $ids } }, first: $first) {
      nodes {
        ...ItemListEntry
        ...GearPreviewItemDyes
        modelId
        itemSet {
          level
        }
      }
    }
  }
  ${ITEM_FRAGMENT}
  ${GEAR_PREVIEW_ITEM_DYES}
`;
const FIND_GEAR_CHARACTERS = gql`
  query FindGearPreviewCharacters($name: String!) {
    characters(where: { name: { eq: $name } }, first: 2) {
      nodes {
        id
        name
        career
        level
        renownRank
      }
    }
  }
`;
const SEARCH_GEAR_SETS = gql`
  query SearchGearPreviewSets($query: String!, $career: Career!, $first: Int!) {
    items(
      where: { name: { contains: $query } }
      usableByCareer: $career
      first: $first
    ) {
      nodes {
        id
        name
        itemSet {
          id
          name
          level
          items {
            id
          }
        }
      }
    }
  }
`;
const SEARCH_BESIEGER_WEAPONS = gql`
  query SearchGearPreviewBesiegerWeapons(
    $slots: [EquipSlot!]!
    $career: Career!
    $first: Int!
  ) {
    items(
      where: { name: { contains: "Besieger" }, slot: { in: $slots } }
      usableByCareer: $career
      first: $first
    ) {
      nodes {
        ...ItemListEntry
        modelId
      }
    }
  }
  ${ITEM_FRAGMENT}
`;
const CLIENT_ARMOR_CATALOG_ITEMS = gql`
  query GearPreviewClientArmourItems($ids: [ID!]!, $first: Int!) {
    items(where: { id: { in: $ids } }, first: $first) {
      nodes {
        id
        name
        type
        slot
        modelId
        levelRequirement
        itemLevel
        careerRestriction
        raceRestriction
        itemSet {
          id
          name
          level
          items {
            id
          }
        }
      }
    }
  }
`;
const CAREER_WEAPON_CATALOG = gql`
  query GearPreviewCareerWeaponCatalog(
    $slots: [EquipSlot!]!
    $career: Career!
    $first: Int!
    $after: String
  ) {
    items(
      where: { slot: { in: $slots } }
      usableByCareer: $career
      first: $first
      after: $after
    ) {
      nodes {
        id
        name
        type
        slot
        modelId
        levelRequirement
        itemLevel
        careerRestriction
        raceRestriction
        itemSet {
          id
          name
          level
          items {
            id
          }
        }
      }
      pageInfo {
        hasNextPage
        endCursor
      }
    }
  }
`;
const GEAR_SLOT_CHOICES = gql`
  query GearPreviewSlotChoices(
    $slot: EquipSlot!
    $career: Career!
    $first: Int!
  ) {
    items(
      where: { slot: { eq: $slot } }
      usableByCareer: $career
      first: $first
    ) {
      nodes {
        ...ItemListEntry
        ...GearPreviewItemDyes
        modelId
        itemSet {
          level
        }
      }
    }
  }
  ${ITEM_FRAGMENT}
  ${GEAR_PREVIEW_ITEM_DYES}
`;

type GearDye = { id: string; name: string };
type GearItem = {
  id: string;
  name: string;
  iconUrl: string;
  rarity: string;
  description: string;
  modelId: number | null;
  dyeable?: boolean;
  basePrimaryDye?: GearDye | null;
  baseSecondaryDye?: GearDye | null;
  slot: EquipSlot;
  careerRestriction: Career[];
  raceRestriction: Race[];
  itemSet?: {
    id: string;
    name: string;
    level: number;
    items: GearItem[];
  } | null;
  type?: ItemListEntryFragment['type'];
  armor?: number;
  dps?: number;
  speed?: number;
  levelRequirement?: number;
  renownRankRequirement?: number;
  itemLevel?: number;
  talismanSlots?: number;
  stats?: ItemListEntryFragment['stats'];
  buffs?: ItemListEntryFragment['buffs'];
};
type CharacterGearData = {
  character: {
    id: string;
    name: string;
    career: Career;
    race: Race;
    gender: Gender;
    modelId: number;
    appearanceTraits: number[];
    showHelm: boolean;
    showCloak: boolean;
    showCloakHeraldry: boolean;
    guildMembership?: CharacterCloakHeraldryFragment['guildMembership'];
    level: number;
    renownRank: number;
    items: (EquippedCharacterItemFragment & {
      trophyLocation?: CharacterItemData['trophyLocation'];
      trophyLocationIndex?: CharacterItemData['trophyLocationIndex'];
      item: GearItem;
      alternateAppearance?: GearItem | null;
      primaryDye?: { id: string; name: string } | null;
      secondaryDye?: { id: string; name: string } | null;
    })[];
  } | null;
};
type GearItemSearchData = { items: { nodes: GearItem[] } };
type GearCharacterSearchData = {
  characters: {
    nodes?: Array<{
      id: string;
      name: string;
      career: Career;
      level: number;
      renownRank: number;
    }> | null;
  };
};
type GearSetMembershipSearchData = {
  items: {
    nodes: Array<{
      id: string;
      name: string;
      itemSet?: {
        id: string;
        name: string;
        level: number;
        items: Array<{ id: string }>;
      } | null;
    }>;
  };
};
type GearBesiegerSearchData = { items: { nodes: GearItem[] } };
type GearSetCatalogItem = Pick<
  GearItem,
  | 'id'
  | 'name'
  | 'type'
  | 'slot'
  | 'modelId'
  | 'levelRequirement'
  | 'itemLevel'
  | 'careerRestriction'
  | 'raceRestriction'
> & {
  itemSet?: {
    id: string;
    name: string;
    level: number;
    items: { id: string }[];
  } | null;
};
type SameLookCatalog = {
  schema: 'emissaryx/gear-preview/look-groups/1';
  sourceRevision: string;
  career: Career;
  groups: SameLookGroup[];
};
type SameLookSourceSeed = {
  equipSlot: EquipSlot;
  item: GearItem;
  appearance?: GearItem;
  visualItem: GearItem;
  match: SameLookMatch;
};
type CareerCatalogueSnapshot = {
  schemaVersion: 1;
  source: string;
  sourceRevision: string;
  generatedAt: string;
  career: Career;
  complete: true;
  counts: { armor: number; weapons: number; armorSets: number };
  armor: GearSetCatalogItem[];
  weapons: GearSetCatalogItem[];
  clientArmourIndexRevision: string;
  indexedArmourCandidateIds: string[];
  indexedArmourCandidateRows: GearSetCatalogItem[];
  indexedArmourMissingCandidateIds: string[];
  indexedArmourRelatedMemberIds: string[];
  indexedArmourRelatedMemberRows: GearSetCatalogItem[];
  indexedArmourMissingMemberIds: string[];
};
type ClientArmourIndex = {
  schemaVersion: number;
  sourceRevision: string;
  careers: Record<
    string,
    {
      clientCareerId: number;
      sets: Array<{
        clientSetId: number;
        name: string;
        tier: number;
        itemIds: string[];
      }>;
    }
  >;
};
type GearClientArmourItemsData = { items: { nodes: GearSetCatalogItem[] } };
type GearWeaponCatalogData = {
  items: {
    nodes: GearSetCatalogItem[];
    pageInfo: { hasNextPage: boolean; endCursor: string | null };
  };
};
type IndexedArmourCatalog = {
  rows: GearSetCatalogItem[];
  unresolvedCandidateIds: string[];
  unresolvedMemberIds: Array<{ id: string; name: string; itemIds: string[] }>;
  incompatibleSets: Array<{ id: string; name: string; itemIds: string[] }>;
};
const careerValues = new Set<string>(Object.values(Career));
const equipSlotValues = new Set<string>(Object.values(EquipSlot));
const parseCareer = (value: string | null): Career | '' =>
  value != null && careerValues.has(value) ? (value as Career) : '';
const parseHiddenSlots = (value: string | null): EquipSlot[] =>
  (value?.split(',') ?? []).filter((slot): slot is EquipSlot =>
    equipSlotValues.has(slot),
  );
const isCareerCatalogueSnapshot = (
  value: unknown,
  career: Career,
  indexRevision: string,
  candidateIds: string[],
): value is CareerCatalogueSnapshot => {
  if (!value || typeof value !== 'object') return false;
  const snapshot = value as Partial<CareerCatalogueSnapshot>;
  const careers = new Set(Object.values(Career));
  const armourSlots = new Set([
    'BACK',
    'BELT',
    'BODY',
    'BOOTS',
    'GLOVES',
    'HELM',
    'SHOULDER',
  ]);
  const weaponSlots = new Set([
    'MAIN_HAND',
    'OFF_HAND',
    'EITHER_HAND',
    'RANGED_WEAPON',
  ]);
  const allEquipSlots = new Set(Object.values(EquipSlot));
  const validRows = (
    rows: unknown,
    allowedSlots: Set<string>,
    weaponRows: boolean,
    requireCareer: boolean,
  ): rows is GearSetCatalogItem[] => {
    if (!Array.isArray(rows)) return false;
    const seen = new Map<string, string>();
    for (const candidate of rows) {
      if (!candidate || typeof candidate !== 'object') return false;
      const row = candidate as GearSetCatalogItem;
      if (
        typeof row.id !== 'string' ||
        !row.id ||
        typeof row.name !== 'string' ||
        !allowedSlots.has(row.slot) ||
        !(
          row.modelId === null ||
          (Number.isSafeInteger(row.modelId) && row.modelId >= 0)
        ) ||
        (weaponRows && (typeof row.type !== 'string' || !row.type)) ||
        !(row.type == null || typeof row.type === 'string') ||
        !(
          row.levelRequirement == null ||
          (Number.isSafeInteger(row.levelRequirement) &&
            row.levelRequirement >= 0)
        ) ||
        !(
          row.itemLevel == null ||
          (Number.isSafeInteger(row.itemLevel) && row.itemLevel >= 0)
        ) ||
        !Array.isArray(row.careerRestriction) ||
        !row.careerRestriction.every((entry) => careers.has(entry)) ||
        (requireCareer &&
          row.careerRestriction.length > 0 &&
          !row.careerRestriction.includes(career)) ||
        !Array.isArray(row.raceRestriction) ||
        !row.raceRestriction.every((entry) => typeof entry === 'string') ||
        !(
          row.itemSet == null ||
          (typeof row.itemSet.id === 'string' &&
            Boolean(row.itemSet.id) &&
            typeof row.itemSet.name === 'string' &&
            Number.isSafeInteger(row.itemSet.level) &&
            row.itemSet.level >= 0 &&
            Array.isArray(row.itemSet.items) &&
            row.itemSet.items.length > 0 &&
            row.itemSet.items.every(
              (member) =>
                Boolean(member) &&
                typeof member.id === 'string' &&
                Boolean(member.id),
            ) &&
            row.itemSet.items.some((member) => member.id === row.id))
        )
      )
        return false;
      const serialized = JSON.stringify(row);
      if (seen.has(row.id) && seen.get(row.id) !== serialized) return false;
      if (seen.has(row.id)) return false;
      seen.set(row.id, serialized);
    }
    return true;
  };
  const sourceArrays = [
    snapshot.armor,
    snapshot.weapons,
    snapshot.indexedArmourCandidateRows,
    snapshot.indexedArmourRelatedMemberRows,
  ];
  if (sourceArrays.some((rows) => !Array.isArray(rows))) return false;
  const combined = sourceArrays.flatMap((rows) => rows ?? []);
  const setDefinitions = new Map<string, string>();
  const rowsById = new Map<string, string>();
  for (const row of combined) {
    const serializedRow = JSON.stringify(row);
    if (rowsById.has(row.id) && rowsById.get(row.id) !== serializedRow)
      return false;
    rowsById.set(row.id, serializedRow);
    if (!row.itemSet) continue;
    const signature = JSON.stringify([
      row.itemSet.name,
      row.itemSet.level,
      row.itemSet.items.map((member) => member.id).sort(),
    ]);
    if (
      setDefinitions.has(row.itemSet.id) &&
      setDefinitions.get(row.itemSet.id) !== signature
    )
      return false;
    setDefinitions.set(row.itemSet.id, signature);
  }
  const snapshotCandidates =
    snapshot.indexedArmourCandidateRows as GearSetCatalogItem[];
  const snapshotRelatedRows =
    snapshot.indexedArmourRelatedMemberRows as GearSetCatalogItem[];
  const expectedCandidateIds = candidateIds;
  const candidateIdSet = new Set(expectedCandidateIds);
  const fetchedCandidateIds = new Set(
    snapshotCandidates.map((item) => item.id),
  );
  const expectedMissingCandidateIds = expectedCandidateIds.filter(
    (id) => !fetchedCandidateIds.has(id),
  );
  const expectedRelatedIds = [
    ...new Set(
      snapshotCandidates.flatMap(
        (item) => item.itemSet?.items.map((member) => member.id) ?? [],
      ),
    ),
  ].filter((id) => !fetchedCandidateIds.has(id) && !candidateIdSet.has(id));
  const relatedRowsById = new Set(snapshotRelatedRows.map((item) => item.id));
  const expectedMissingRelatedIds = expectedRelatedIds.filter(
    (id) => !relatedRowsById.has(id),
  );
  return (
    snapshot.schemaVersion === 1 &&
    ['authorised-export', 'killboard-api'].includes(snapshot.source ?? '') &&
    typeof snapshot.sourceRevision === 'string' &&
    snapshot.sourceRevision.length > 0 &&
    typeof snapshot.generatedAt === 'string' &&
    Number.isFinite(Date.parse(snapshot.generatedAt)) &&
    snapshot.career === career &&
    snapshot.complete === true &&
    typeof snapshot.clientArmourIndexRevision === 'string' &&
    snapshot.clientArmourIndexRevision === indexRevision &&
    Array.isArray(snapshot.indexedArmourCandidateIds) &&
    JSON.stringify(snapshot.indexedArmourCandidateIds) ===
      JSON.stringify(expectedCandidateIds) &&
    validRows(snapshot.armor, armourSlots, false, true) &&
    validRows(snapshot.weapons, weaponSlots, true, true) &&
    validRows(snapshotCandidates, allEquipSlots, false, false) &&
    validRows(snapshotRelatedRows, allEquipSlots, false, false) &&
    snapshotCandidates.every((item) => candidateIdSet.has(item.id)) &&
    JSON.stringify(snapshot.indexedArmourMissingCandidateIds) ===
      JSON.stringify(expectedMissingCandidateIds) &&
    JSON.stringify(snapshot.indexedArmourRelatedMemberIds) ===
      JSON.stringify(expectedRelatedIds) &&
    JSON.stringify(snapshot.indexedArmourMissingMemberIds) ===
      JSON.stringify(expectedMissingRelatedIds) &&
    snapshotRelatedRows.every((item) => expectedRelatedIds.includes(item.id)) &&
    snapshot.counts?.armor === snapshot.armor.length &&
    snapshot.counts?.weapons === snapshot.weapons.length &&
    Number.isSafeInteger(snapshot.counts?.armorSets) &&
    snapshot.counts?.armorSets ===
      new Set(
        snapshot.armor.flatMap((item) =>
          item.itemSet ? [item.itemSet.id] : [],
        ),
      ).size &&
    // Keep the runtime acceptance floor in sync with the exporter so a truncated
    // file cannot masquerade as complete just by updating its row counts.
    snapshot.armor.length >= 3000 &&
    snapshot.weapons.length >= 500
  );
};
const armourCatalogueNote = (
  unresolvedIds: string[],
  unresolvedSets: IndexedArmourCatalog['unresolvedMemberIds'],
  incompatibleSets: IndexedArmourCatalog['incompatibleSets'],
) => {
  const notes: string[] = [];
  if (unresolvedIds.length)
    notes.push(
      `Unresolved client candidate IDs (${unresolvedIds.length}): ${unresolvedIds.join(', ')}.`,
    );
  if (unresolvedSets.length)
    notes.push(
      `API sets withheld intact for unresolved equipment members: ${unresolvedSets.map((set) => `${set.name} [${set.id}: ${set.itemIds.join(', ')}]`).join('; ')}.`,
    );
  if (incompatibleSets.length)
    notes.push(
      `API sets withheld for incompatible members: ${incompatibleSets.map((set) => `${set.name} [${set.id}: ${set.itemIds.join(', ')}]`).join('; ')}.`,
    );
  return notes.length ? ` ${notes.join(' ')}` : '';
};
type CompatibleGearSet = {
  id: string;
  name: string;
  level: number;
  items: Array<{ item: GearItem; slot: EquipSlot }>;
  aliases?: string[];
  labels?: string[];
  membershipIds?: string[];
  displayName?: string;
};
type GearProgressionTier = 'low' | 'mid' | 'top';
const GEAR_PROGRESSION_TIERS: Array<{
  key: GearProgressionTier;
  label: string;
  maxLevel: number;
}> = [
  { key: 'low', label: 'Low Tier', maxLevel: 10 },
  { key: 'mid', label: 'Mid Tier', maxLevel: 53 },
  { key: 'top', label: 'Top Tier', maxLevel: Number.POSITIVE_INFINITY },
];

const gearProgressionLevel = (set: CompatibleGearSet) => {
  const levels = set.items
    .map(({ item }) => item.itemLevel)
    .filter((level): level is number => typeof level === 'number');
  if (!levels.length) return set.level;
  const counts = new Map<number, number>();
  for (const level of levels) counts.set(level, (counts.get(level) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0];
};
const gearProgressionTier = (set: CompatibleGearSet): GearProgressionTier =>
  GEAR_PROGRESSION_TIERS.find(
    (tier) => gearProgressionLevel(set) <= tier.maxLevel,
  )?.key ?? 'top';
type NpcEntry = { skeleton: string; set: number };
type WeaponScaleIndex = {
  default: number;
  weaponScaleByCreatureModel: Record<string, number>;
};
type FigureBody = { race: number; gender: number; skeleton: string };
type AnimSet = {
  set: number;
  lists: Record<string, Record<string, string | null>>;
};
type HeldMotionIndex = { schema: string; rows: MiscHeldMotionRow[] };
const noHeldMotionRows: MiscHeldMotionRow[] = [];
type FiguresIndex = {
  bodies: Record<string, FigureBody>;
  parts: Record<string, string[]>;
  variants?: PublishedHairVariantIndex;
  items: Record<string, { part: string; careers?: Record<string, string> }>;
};
type AppearanceOption = {
  value: number;
  parts: string[];
  availableAtCreation: boolean;
};
type AppearanceGroup = {
  index: number;
  count: number;
  options: AppearanceOption[];
};
type AppearanceColorOption = {
  value: number;
  color: string;
  availableAtCreation: boolean;
  diffuse?: number[];
  specular?: number[];
};
type AppearancePalette = {
  index: number;
  colorChoiceIndex?: number;
  options: AppearanceColorOption[];
};
const noAppearancePalettes: AppearancePalette[] = [];
type AppearanceArt = {
  name: string;
  career: Career;
  body: string;
  artId: number;
  race: number;
  gender: number;
  groups: AppearanceGroup[];
  colors: AppearancePalette[];
};
type AppearanceCatalog = {
  source: string;
  generated: string;
  note: string;
  arts: AppearanceArt[];
};
type CreatorFeature = {
  index: number;
  featureLabel: string;
  label: string;
  featureStringIdBase: string;
  optionNames: string[];
};
type CreatorFeatureCatalog = {
  schema: string;
  generated: string;
  careers: Record<
    string,
    { sourceCareer: string; genders: Record<string, CreatorFeature[]> }
  >;
};
type AppearancePaletteMapping = {
  hairPaletteIndex: number | null;
  beardPaletteIndex: number | null;
  skinPaletteIndex: number | null;
  palettes: AppearancePalette[];
  partPalettes?: Record<
    string,
    {
      primary: number | null;
      secondary: number | null;
      defaultDiffuse?: number[];
      defaultSpecular?: number[];
    }
  >;
};
type AppearancePaletteCatalog = {
  source: string;
  generated: string;
  arts: Record<string, AppearancePaletteMapping>;
};
type FigleafAppearanceData = {
  parts: Record<
    string,
    { id: number; requestedVariants: number; decals: FigleafPartDecal[] }
  >;
  switches: Record<string, FigleafArtSwitch>;
  strings?: Record<string, string>;
};
type FigurePartVariantCatalog = {
  schema: string;
  source: string[];
  parts: Record<string, number>;
};
type CompactFigleafTintSets = { fields: string[]; rows: number[][] };
type FigleafItemStrings = { strings: Record<string, string> };
type FigleafItemSwitches = { switches: Record<string, FigleafArtSwitch> };
type FigurePartLocationsCatalog = {
  schema: string;
  source: string;
  parts: Record<string, { name: string; locations: number[] }>;
};
type HeldModelEntry = {
  nifId: number;
  nifName: string;
  animMatrixId: number;
  shield: boolean;
  skeletonHeld: number;
  itemNodeHeld: number;
  skeletonStowed: number;
  itemNodeStowed: number;
  scale: number | null;
};
type HeldModelIndex = { models: Record<string, HeldModelEntry> };
type DyeCatalog = {
  dyes: Array<{
    id: number;
    name: string;
    diffuse: number[];
    specular: number[];
    race: Record<string, boolean>;
  }>;
};

const careerRace: Record<string, number> = {
  ARCHMAGE: 4,
  WHITE_LION: 4,
  SWORD_MASTER: 4,
  SHADOW_WARRIOR: 4,
  ENGINEER: 1,
  IRON_BREAKER: 1,
  RUNE_PRIEST: 1,
  SLAYER: 1,
  BRIGHT_WIZARD: 2,
  KNIGHT_OF_THE_BLAZING_SUN: 2,
  WITCH_HUNTER: 2,
  WARRIOR_PRIEST: 2,
  CHOSEN: 3,
  MAGUS: 3,
  MARAUDER: 3,
  ZEALOT: 3,
  BLACK_GUARD: 5,
  DISCIPLE_OF_KHAINE: 5,
  SORCERER: 5,
  WITCH_ELF: 5,
  BLACK_ORC: 6,
  CHOPPA: 6,
  SHAMAN: 7,
  SQUIG_HERDER: 7,
};
const dyeRaceKey: Record<number, string> = {
  1: 'dwarf',
  2: 'empire',
  3: 'chaos',
  4: 'highElf',
  5: 'darkElf',
  6: 'orc',
  7: 'goblin',
};
const isSkinAppearancePart = (part: string) =>
  part === 'base_body_01' ||
  (/(?:^|_)base_head_/.test(part) && !part.endsWith('_metal'));
const careerAssetId: Record<string, string> = {
  IRON_BREAKER: '1',
  SLAYER: '2',
  RUNE_PRIEST: '3',
  ENGINEER: '4',
  BLACK_ORC: '5',
  CHOPPA: '6',
  SHAMAN: '7',
  SQUIG_HERDER: '8',
  WITCH_HUNTER: '9',
  KNIGHT_OF_THE_BLAZING_SUN: '10',
  BRIGHT_WIZARD: '11',
  WARRIOR_PRIEST: '12',
  CHOSEN: '13',
  MARAUDER: '14',
  ZEALOT: '15',
  MAGUS: '16',
  SWORD_MASTER: '17',
  SHADOW_WARRIOR: '18',
  WHITE_LION: '19',
  ARCHMAGE: '20',
  BLACK_GUARD: '21',
  WITCH_ELF: '22',
  DISCIPLE_OF_KHAINE: '23',
  SORCERER: '24',
};
// The game has a distinct Chaos Warrior body and rig for Chosen. The general
// race/gender body catalog points to cmm (Marauder), which cannot wear cwm armor.
const careerBodyByGender: Partial<
  Record<string, Partial<Record<number, string>>>
> = {
  [Career.Chosen]: { 1: 'cwm' },
};
// Original player base models from monsters.csv. Their skeleton identifies the
// race/body rig; choosing these avoids borrowing a random creature on that rig.
const basePlayerModelBySkeleton: Record<string, number> = {
  dwm_skeleton: 1001,
  dwf_skeleton: 1002,
  orm_skeleton: 1003,
  gom_skeleton: 1004,
  emm_skeleton: 1005,
  emf_skeleton: 1006,
  cmm_skeleton: 1007,
  cmf_skeleton: 1008,
  cwm_skeleton: 1009,
  hem_skeleton: 1010,
  hef_skeleton: 1011,
  dem_skeleton: 1012,
  def_skeleton: 1013,
};
// Player career selection data from the original client (characterselectwindow.lua)
// supplies no model entry for these career/gender combinations.
const careerGenderOptions: Partial<Record<Career, readonly number[]>> = {
  [Career.Slayer]: [1],
  [Career.BlackOrc]: [1],
  [Career.Choppa]: [1],
  [Career.Shaman]: [1],
  [Career.SquigHerder]: [1],
  [Career.Chosen]: [1],
  [Career.Marauder]: [1],
  [Career.WitchElf]: [2],
};
const validGendersForCareer = (career: Career) =>
  careerGenderOptions[career] ?? [1, 2];
const defaultGenderForCareer = (career: Career) =>
  validGendersForCareer(career)[0];
const raceEnum: Record<number, Race> = {
  1: Race.Dwarf,
  2: Race.Empire,
  3: Race.Chaos,
  4: Race.HighElf,
  5: Race.DarkElf,
  6: Race.Orc,
  7: Race.Goblin,
};
const raceNames: Record<number, string> = {
  1: 'Dwarf',
  2: 'Empire',
  3: 'Chaos',
  4: 'High Elf',
  5: 'Dark Elf',
  6: 'Orc',
  7: 'Goblin',
};
const careerLabels: Record<Career, string> = {
  [Career.IronBreaker]: 'Ironbreaker',
  [Career.Slayer]: 'Slayer',
  [Career.RunePriest]: 'Rune Priest',
  [Career.Engineer]: 'Engineer',
  [Career.WhiteLion]: 'White Lion',
  [Career.SwordMaster]: 'Swordmaster',
  [Career.ShadowWarrior]: 'Shadow Warrior',
  [Career.Archmage]: 'Archmage',
  [Career.KnightOfTheBlazingSun]: 'Knight of the Blazing Sun',
  [Career.WitchHunter]: 'Witch Hunter',
  [Career.WarriorPriest]: 'Warrior Priest',
  [Career.BrightWizard]: 'Bright Wizard',
  [Career.Chosen]: 'Chosen',
  [Career.Marauder]: 'Marauder',
  [Career.Zealot]: 'Zealot',
  [Career.Magus]: 'Magus',
  [Career.BlackGuard]: 'Black Guard',
  [Career.WitchElf]: 'Witch Elf',
  [Career.DiscipleOfKhaine]: 'Disciple of Khaine',
  [Career.Sorcerer]: 'Sorcerer',
  [Career.BlackOrc]: 'Black Orc',
  [Career.Choppa]: 'Choppa',
  [Career.Shaman]: 'Shaman',
  [Career.SquigHerder]: 'Squig Herder',
};
const careerOptions = Object.entries(careerLabels) as Array<[Career, string]>;
const armorSlots = [
  EquipSlot.Helm,
  EquipSlot.Shoulder,
  EquipSlot.Back,
  EquipSlot.Body,
  EquipSlot.Gloves,
  EquipSlot.Belt,
  EquipSlot.Boots,
];
const heldSlots = [
  EquipSlot.MainHand,
  EquipSlot.OffHand,
  EquipSlot.RangedWeapon,
];
const appearanceCustomizableSlots = new Set([...armorSlots, ...heldSlots]);
const jewelrySlots = [
  EquipSlot.Jewellery1,
  EquipSlot.Jewellery2,
  EquipSlot.Jewellery3,
  EquipSlot.Jewellery4,
];
const trophySlots = [
  EquipSlot.Trophy1,
  EquipSlot.Trophy2,
  EquipSlot.Trophy3,
  EquipSlot.Trophy4,
  EquipSlot.Trophy5,
];
const parseTrophyPlacements = (hash: URLSearchParams) =>
  Object.fromEntries(
    trophySlots.flatMap((slot) => {
      const value = hash.get(`trophy_${slot}`);
      if (value == null) return [];
      const [itemId, location, index] = value.split(':');
      const point = trophyPoint(Number(location), Number(index));
      return itemId && point ? [[slot, { itemId, ...point }]] : [];
    }),
  ) as Partial<Record<EquipSlot, TrophyPlacement>>;

const pocketSlots = [EquipSlot.Pocket1, EquipSlot.Pocket2];
const paperDollLeftSlots = [EquipSlot.Event, ...armorSlots];
const paperDollRightSlots = [...jewelrySlots, ...trophySlots];
const paperDollBottomSlots = [
  ...pocketSlots,
  EquipSlot.MainHand,
  EquipSlot.Standard,
  EquipSlot.OffHand,
  EquipSlot.RangedWeapon,
];
const previewSlots = [
  ...paperDollLeftSlots,
  ...paperDollRightSlots,
  ...paperDollBottomSlots,
];

const visibleSlots = new Set([...armorSlots, ...heldSlots]);
// Empty-slot art uses the same client icon IDs as CharacterWindow.EquipmentSlotInfo
// and CharacterWindow.TROPHY_EMPTY_ICON, exported as local PNGs from eatemplate_icons.
const emptySlotIcons: Partial<Record<EquipSlot, string>> = {
  [EquipSlot.Event]: 'ge_accessory',
  [EquipSlot.Helm]: 'ge_helm',
  [EquipSlot.Shoulder]: 'ge_shoulders',
  [EquipSlot.Back]: 'ge_back',
  [EquipSlot.Body]: 'ge_body',
  [EquipSlot.Gloves]: 'ge_gloves',
  [EquipSlot.Belt]: 'ge_belt',
  [EquipSlot.Boots]: 'ge_boots',
  [EquipSlot.Jewellery1]: 'ge_accessory',
  [EquipSlot.Jewellery2]: 'ge_accessory',
  [EquipSlot.Jewellery3]: 'ge_accessory',
  [EquipSlot.Jewellery4]: 'ge_accessory',
  [EquipSlot.Trophy1]: 'ge_trophy',
  [EquipSlot.Trophy2]: 'ge_trophy',
  [EquipSlot.Trophy3]: 'ge_trophy',
  [EquipSlot.Trophy4]: 'ge_trophy',
  [EquipSlot.Trophy5]: 'ge_trophy',
  [EquipSlot.Pocket1]: 'ge_pocket',
  [EquipSlot.Pocket2]: 'ge_pocket',
  [EquipSlot.MainHand]: 'ge_righthand',
  [EquipSlot.Standard]: 'ge_banner',
  [EquipSlot.OffHand]: 'ge_lefthand',
  [EquipSlot.RangedWeapon]: 'ge_range',
};
const emptySlotIcon = (slot: EquipSlot) =>
  `/gear-preview/ui/empty/${emptySlotIcons[slot] ?? 'ge_accessory'}.png`;
const emptyWeaponItem = (slot: EquipSlot): GearItem => ({
  id: '0',
  name: 'Empty',
  iconUrl: emptySlotIcon(slot),
  rarity: '',
  description: '',
  modelId: null,
  slot,
  careerRestriction: [],
  raceRestriction: [],
});
const slotLabels: Partial<Record<EquipSlot, string>> = {
  [EquipSlot.Event]: 'Event',
  [EquipSlot.Helm]: 'Helm',
  [EquipSlot.Shoulder]: 'Shoulders',
  [EquipSlot.Back]: 'Back',
  [EquipSlot.Body]: 'Body',
  [EquipSlot.Gloves]: 'Gloves',
  [EquipSlot.Belt]: 'Belt',
  [EquipSlot.Boots]: 'Boots',
  [EquipSlot.Jewellery1]: 'Jewelry 1',
  [EquipSlot.Jewellery2]: 'Jewelry 2',
  [EquipSlot.Jewellery3]: 'Jewelry 3',
  [EquipSlot.Jewellery4]: 'Jewelry 4',
  [EquipSlot.Trophy1]: 'Trophy 1',
  [EquipSlot.Trophy2]: 'Trophy 2',
  [EquipSlot.Trophy3]: 'Trophy 3',
  [EquipSlot.Trophy4]: 'Trophy 4',
  [EquipSlot.Trophy5]: 'Trophy 5',
  [EquipSlot.Pocket1]: 'Pocket',
  [EquipSlot.Pocket2]: 'Pocket',
  [EquipSlot.MainHand]: 'Main Hand',
  [EquipSlot.Standard]: 'Standard',
  [EquipSlot.OffHand]: 'Off Hand',
  [EquipSlot.RangedWeapon]: 'Ranged',
};
const displayFeatureLabel = (label: string) =>
  label
    .replace(/\b([Cc])olour\b/g, '$1olor')
    .replace(/\b([Jj])ewellery\b/g, '$1ewelry');
// Reuse the item catalog's real cross-slot rules: general jewelry can occupy
// the first two jewelry positions and those items are also accepted in slots 3/4.
const slotsAcceptedFor = (slot: EquipSlot) => {
  if (slot === EquipSlot.MainHand || slot === EquipSlot.OffHand)
    return [slot, EquipSlot.EitherHand];
  if (slot === EquipSlot.Jewellery1 || slot === EquipSlot.Jewellery2)
    return [EquipSlot.Jewellery1, EquipSlot.Jewellery2];
  if (slot === EquipSlot.Jewellery3 || slot === EquipSlot.Jewellery4)
    return [EquipSlot.Jewellery1, EquipSlot.Jewellery2, slot];
  return [slot];
};
const isGearItemCompatible = (
  item: GearItem,
  equipSlot: EquipSlot,
  career: Career,
  raceId: number,
  body: string | undefined,
  figures: FiguresIndex,
  heldModels?: HeldModelIndex,
  allowUnavailableArmorVisual = false,
) => {
  if (!slotsAcceptedFor(equipSlot).includes(item.slot)) return false;
  if (item.careerRestriction.length && !item.careerRestriction.includes(career))
    return false;
  const race = raceEnum[raceId];
  if (
    item.raceRestriction.length &&
    (race == null || !item.raceRestriction.includes(race))
  )
    return false;
  if (heldSlots.includes(equipSlot))
    return Boolean(
      item.modelId != null && heldModels?.models[item.modelId]?.nifName,
    );
  if (!armorSlots.includes(equipSlot)) return true;
  const mapping =
    item.modelId == null ? undefined : figures.items[item.modelId];
  const part = mapping?.careers?.[careerAssetId[career] ?? ''] ?? mapping?.part;
  // Keep valid API equipment in a selected set even when the public figure
  // library has no mesh mapping for its model. The item remains equipped (and
  // keeps its Armory icon/tooltip); the WarTool view omits unavailable GLB
  // geometry. A known part for another body is still rejected.
  if (
    allowUnavailableArmorVisual &&
    (!mapping || !part || !Object.hasOwn(figures.parts, part))
  )
    return true;
  const pants = part?.endsWith('_body') ? `${part.slice(0, -5)}_pants` : '';
  return Boolean(
    body &&
    part &&
    (figures.parts[part]?.includes(body) ||
      (pants && figures.parts[pants]?.includes(body))),
  );
};
const hasArmorPreviewModel = (
  item: GearItem,
  equipSlot: EquipSlot,
  career: Career,
  body: string | undefined,
  figures: FiguresIndex,
) => {
  if (!armorSlots.includes(equipSlot) || !body || item.modelId == null)
    return false;
  const mapping = figures.items[item.modelId];
  const part = mapping?.careers?.[careerAssetId[career] ?? ''] ?? mapping?.part;
  const pants = part?.endsWith('_body') ? `${part.slice(0, -5)}_pants` : '';
  return Boolean(
    part &&
    (figures.parts[part]?.includes(body) ||
      (pants && figures.parts[pants]?.includes(body))),
  );
};
const backdrops: Record<string, string> = {
  dark: paperDollPlatform.background,
  // Wartool NpcViewer uses its theme `action.hover` surface. The supplied
  // Wartool viewer reference renders that surface as RGB 47/47/47.
  grey: '#2f2f2f',
  stone:
    'linear-gradient(180deg, rgba(26, 24, 21, .14), rgba(10, 9, 8, .5)), url("/images/ror.jpg") center / cover, #27231e',
  forest:
    'linear-gradient(180deg, rgba(14, 25, 19, .1), rgba(8, 13, 10, .5)), url("/images/ror.jpg") center / cover, #18211b',
  ember:
    'linear-gradient(180deg, rgba(49, 25, 17, .1), rgba(15, 8, 5, .5)), url("/images/ror.jpg") center / cover, #2c1b15',
  archmage2:
    'url("/gear-preview/backdrops/archmage-masteries-2.png") center / cover no-repeat, #101b1d',
  brightWizard2:
    'url("/gear-preview/backdrops/bright-wizard-masteries-2.png") center / cover no-repeat, #171510',
  chosen2:
    'url("/gear-preview/backdrops/chosen-masteries-2.png") center / cover no-repeat, #11171a',
  engineer2:
    'url("/gear-preview/backdrops/engineer-masteries-2.png") center / cover no-repeat, #101a17',
  knight2:
    'url("/gear-preview/backdrops/knight-masteries-2.png") center / cover no-repeat, #1b1914',
  shadowWarrior2:
    'url("/gear-preview/backdrops/shadow-warrior-masteries-2.png") center / cover no-repeat, #182017',
  whiteLion2:
    'url("/gear-preview/backdrops/white-lion-masteries-2.png") center / cover no-repeat, #171b1b',
  witchHunter1:
    'url("/gear-preview/backdrops/witch-hunter-masteries-1.png") center / cover no-repeat, #171513',
  blackOrc2:
    'url("/gear-preview/backdrops/black-orc-masteries-2.png") center / cover no-repeat, #141a17',
  magus2:
    'url("/gear-preview/backdrops/magus-masteries-2.png") center / cover no-repeat, #171317',
  marauder3:
    'url("/gear-preview/backdrops/marauder-masteries-3.png") center / cover no-repeat, #10151a',
  sorceress2:
    'url("/gear-preview/backdrops/sorceress-masteries-2.png") center / cover no-repeat, #1c1513',
  squigHerder3:
    'url("/gear-preview/backdrops/squig-herder-masteries-3.png") center / cover no-repeat, #1b1715',
  witchElf2:
    'url("/gear-preview/backdrops/witch-elf-masteries-2.png") center / cover no-repeat, #131a15',
};

const useAssetJson = <T,>(path: string) => {
  const [value, setValue] = useState<T>();
  const [error, setError] = useState<string>();
  useEffect(() => {
    let active = true;
    if (!path)
      return () => {
        active = false;
      };
    fetch(`${ASSETS}/${path}`)
      .then((response) => {
        if (!response.ok)
          throw new Error(`Asset request failed (${response.status})`);
        return response.json() as Promise<T>;
      })
      .then((json) => {
        if (active) setValue(json);
      })
      .catch((reason: unknown) => {
        if (active) setError(String(reason));
      });
    return () => {
      active = false;
    };
  }, [path]);
  return { value, error };
};

const usePublicJson = <T,>(path: string) => {
  const [value, setValue] = useState<T>();
  const [error, setError] = useState<string>();
  useEffect(() => {
    let active = true;
    if (!path)
      return () => {
        active = false;
      };
    fetch(path)
      .then((response) => {
        if (!response.ok)
          throw new Error(`Request failed (${response.status})`);
        return response.json() as Promise<T>;
      })
      .then((json) => {
        if (active) setValue(json);
      })
      .catch((reason: unknown) => {
        if (active) setError(String(reason));
      });
    return () => {
      active = false;
    };
  }, [path]);
  return { value, error };
};

const useAssetText = (path: string) => {
  const [value, setValue] = useState<string>();
  useEffect(() => {
    let active = true;
    fetch(`${ASSETS}/${path}`)
      .then((response) => {
        if (!response.ok)
          throw new Error(`Asset request failed (${response.status})`);
        return response.text();
      })
      .then((text) => {
        if (active) setValue(text);
      })
      .catch(() => {
        if (active) setValue(undefined);
      });
    return () => {
      active = false;
    };
  }, [path]);
  return value;
};

const useMotionAvailability = (
  motion: string | null,
  fallbackMotion: string | null,
  scope: string,
) => {
  const [availability, setAvailability] = useState<
    Partial<Record<string, 'available' | 'missing'>>
  >({});
  const requests = useRef(new Map<string, Promise<'available' | 'missing'>>());
  const [lastAvailableMotion, setLastAvailableMotion] = useState<{
    scope: string;
    motion: string;
  } | null>(null);
  useEffect(() => {
    if (motion == null) return;
    let active = true;
    for (const clip of new Set([motion, fallbackMotion])) {
      if (clip == null) continue;
      let request = requests.current.get(clip);
      if (request == null) {
        request = fetch(`${ASSETS}/art/anims/${clip}.glb`, {
          method: 'HEAD',
        }).then(
          (response) => (response.ok ? 'available' : 'missing'),
          () => 'missing',
        );
        requests.current.set(clip, request);
      }
      void request.then((status) => {
        if (!active) return;
        setAvailability((current) =>
          current[clip] === status ? current : { ...current, [clip]: status },
        );
        if (status === 'available' && clip === motion)
          setLastAvailableMotion({ scope, motion });
      });
    }
    return () => {
      active = false;
    };
  }, [fallbackMotion, motion, scope]);

  const status = motion == null ? 'none' : (availability[motion] ?? 'checking');
  const readyMotion =
    fallbackMotion != null && availability[fallbackMotion] === 'available';
  const retainedMotion =
    lastAvailableMotion?.scope === scope ? lastAvailableMotion.motion : null;
  return {
    motion:
      status === 'none' || status === 'available'
        ? motion
        : status === 'checking' && retainedMotion != null
          ? retainedMotion
          : readyMotion
            ? fallbackMotion
            : retainedMotion,
    status,
  };
};

const wieldStanceById: Record<number, string> = {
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
// Player stance tags use names from the game's AnimLists/AnimWields data.
// The prop tables share a source label, so retain the tag number in the display name.
const stanceLabels: Record<string, string> = {
  un: 'Unarmed',
  hw: 'Hand Weapon',
  sp: 'Spear',
  ar: 'Archery',
  hws: 'Hand Weapon + Shield',
  ri: 'Rifle',
  ga: 'Great Axe',
  st: 'Staff',
  gs: 'Great Sword',
  po: 'Polearm',
  dw: 'Dual Wield',
  dg: 'Dagger',
  dd: 'Dual Daggers',
  th: 'Thrown',
  pi: 'Pistol',
  hwf: 'Hand Weapon + Fetish',
  sps: 'Spear + Shield',
  hwp: 'Hand Weapon + Pistol',
  prop: 'Prop-based',
  prop2: 'Prop-based 2',
  mnt_un: 'Mounted Unarmed',
  mnt_ga: 'Mounted Great Axe',
  mnt_hw: 'Mounted Hand Weapon',
  mnt_sp: 'Mounted Spear',
  swim_un: 'Swimming (Unarmed)',
};
const stanceLabel = (tag: string) =>
  stanceLabels[tag.toLowerCase()] ??
  tag.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
const getWeaponStance = (
  csv: string | undefined,
  mainKind: number,
  offKind: number,
) => getDefinedWeaponStance(csv, mainKind, offKind, wieldStanceById);

const heldBones: Record<number, string> = {
  // Wartool intentionally omits node 1 from this map and falls back by equipment slot.
  2: 'Attach_Offhand',
  3: 'Attach_Shield',
  4: 'Stow_Mainhand',
  5: 'Stow_Offhand',
  6: 'Stow_Shield',
  7: 'Stow_BackL',
  8: 'Stow_BackR',
};

// Wartool's castLoadouts.ts uses these slot defaults when an ObjectCsv row does not
// provide a usable skeleton node. Shield models shift to their shield-specific entries.
const heldSlotNodes = [
  'Attach_Mainhand',
  'Attach_Offhand',
  'Attach_Mainhand',
  'Attach_Mainhand',
  'Attach_Mainhand',
  'Attach_Shield',
  'Attach_Shield',
  'Attach_Shield',
  'Attach_Shield',
  'Attach_Shield',
];
const stowedSlotNodes = [
  'Stow_Mainhand',
  'Stow_Offhand',
  'Stow_BackL',
  'Stow_BackR',
  'Stow_BackR',
  'Stow_Shield',
  'Stow_Shield',
  'Stow_Shield',
  'Stow_Shield',
  'Stow_BackR',
];

const heldBoneFor = (
  model: HeldModelEntry,
  equipSlot: EquipSlot,
  rangedDrawn: boolean,
  forcedStowed?: boolean,
) => {
  const slotIndex =
    equipSlot === EquipSlot.MainHand
      ? 0
      : equipSlot === EquipSlot.OffHand
        ? 1
        : equipSlot === EquipSlot.RangedWeapon
          ? 2
          : -1;
  if (slotIndex < 0) return undefined;
  const stowed = forcedStowed ?? weaponIsStowed(equipSlot, rangedDrawn);
  const mappedNode =
    heldBones[stowed ? model.skeletonStowed : model.skeletonHeld];
  if (mappedNode) return mappedNode;
  return (
    (stowed ? stowedSlotNodes : heldSlotNodes)[
      (model.shield ? 5 : 0) + slotIndex
    ] ?? (stowed ? 'Stow_BackR' : 'Attach_Mainhand')
  );
};

const hasFigurePartKind = (part: string, kind: string) =>
  new RegExp(`_${kind}_`).test(`_${part}_`);

const colorOptionFor = (
  palette: AppearancePalette | undefined,
  value: number,
) =>
  palette?.options.find((option) => option.value === value) ??
  palette?.options[0];

const itemNameFamily = (name: string) =>
  /\bof\s+(?:the\s+)?(.+)$/
    .exec(name.toLowerCase())?.[1]
    ?.replace(/\s+(?:of|for)\s+.+$/, '')
    .trim() ?? '';

const randomAppearanceOption = (group: AppearanceGroup | undefined) => {
  const options = group?.options ?? [];
  return options.length
    ? options[Math.floor(Math.random() * options.length)]
    : undefined;
};

const randomCreationColor = (palette: AppearancePalette | undefined) => {
  const options =
    palette?.options.filter((option) => option.availableAtCreation) ?? [];
  return options.length
    ? (options[Math.floor(Math.random() * options.length)]?.value ?? 0)
    : 0;
};

const dyesForPalette = (
  palette: AppearancePalette | undefined,
  value: number,
) => {
  const option = colorOptionFor(palette, value);
  return option?.diffuse && option.specular
    ? appearanceColorDyes(option.diffuse, option.specular)
    : option?.color
      ? solidAppearanceDyes(option.color)
      : undefined;
};

const handlePanelTabKeyDown = (
  event: ReactKeyboardEvent<HTMLButtonElement>,
  currentIndex: number,
  tabCount: number,
  selectIndex: (index: number) => void,
) => {
  let nextIndex = currentIndex;
  if (event.key === 'ArrowRight' || event.key === 'ArrowDown')
    nextIndex = (currentIndex + 1) % tabCount;
  else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp')
    nextIndex = (currentIndex - 1 + tabCount) % tabCount;
  else if (event.key === 'Home') nextIndex = 0;
  else if (event.key === 'End') nextIndex = tabCount - 1;
  else return;

  event.preventDefault();
  const tablist = event.currentTarget.closest('[role="tablist"]');
  const tabs = tablist?.querySelectorAll<HTMLButtonElement>('[role="tab"]');
  selectIndex(nextIndex);
  requestAnimationFrame(() => tabs?.[nextIndex]?.focus());
};

export const GearPreview = ({ id }: { id: number }) => {
  const navigate = useNavigate();
  const { t } = useTranslation(['enums']);
  useEffect(() => {
    const existing = document.head.querySelector<HTMLMetaElement>(
      'meta[name="robots"]',
    );
    const previousContent = existing?.getAttribute('content');
    const robots = existing ?? document.createElement('meta');
    robots.name = 'robots';
    robots.content = 'noindex,nofollow,noarchive';
    if (!existing) document.head.appendChild(robots);
    return () => {
      if (existing) {
        if (previousContent == null) existing.removeAttribute('content');
        else existing.content = previousContent;
      } else robots.remove();
    };
  }, []);
  const { loading, error, data } = useQuery<CharacterGearData>(CHARACTER_GEAR, {
    variables: { id },
  });
  const [dyeAssetsRequested, setDyeAssetsRequested] = useState(false);
  const [appearanceTintSetsRequested, setAppearanceTintSetsRequested] =
    useState(false);
  const { value: npcIndex, error: npcError } =
    useAssetJson<Record<string, NpcEntry>>('npcs/index.json');
  const { value: figures, error: figuresError } = useAssetJson<FiguresIndex>(
    'art/figures/index.json',
  );
  const { value: trophyIndex } = useAssetJson<TrophyIndex>(
    'art/trophies/index.json',
  );
  const { value: heldModels, error: heldModelsError } =
    usePublicJson<HeldModelIndex>('/gear-preview/held-models.json');
  const { value: heldMotionIndex } = usePublicJson<HeldMotionIndex>(
    '/gear-preview/held-motion-events.v1.json',
  );
  const { value: weaponScaleIndex } = usePublicJson<WeaponScaleIndex>(
    '/gear-preview/weapon-scales.v1.json',
  );
  const { value: clientArmourIndex, error: clientArmourIndexError } =
    usePublicJson<ClientArmourIndex>(
      '/gear-preview/old-world-armour-index.v1.json',
    );
  const { value: appearanceCatalog } = usePublicJson<AppearanceCatalog>(
    '/gear-preview/looks.json',
  );
  const { value: creatorFeatureCatalog } = usePublicJson<CreatorFeatureCatalog>(
    '/gear-preview/character-features.v1.json',
  );
  const { value: figurePartLocationsCatalog } =
    usePublicJson<FigurePartLocationsCatalog>(
      '/gear-preview/figure-part-locations.v1.json',
    );
  const { value: figurePartVariantCatalog } =
    usePublicJson<FigurePartVariantCatalog>(
      '/gear-preview/figure-part-variants.v1.json',
    );
  const { value: appearancePaletteCatalog } =
    usePublicJson<AppearancePaletteCatalog>(
      '/gear-preview/appearance-palettes.json',
    );
  const { value: localAppearanceData } = usePublicJson<FigleafAppearanceData>(
    '/gear-preview/figleaf-appearance.json',
  );
  const { value: dyeData } = usePublicJson<FigleafDyeSnapshot>(
    '/gear-preview/figleaf-dye-data.json',
  );
  const { value: dyeCatalog } = usePublicJson<DyeCatalog>(
    '/gear-preview/dyes.json',
  );
  const { value: figleafStrings } = usePublicJson<Record<string, string>>(
    '/gear-preview/figleaf-switch-strings.json',
  );
  const { value: itemAppearanceData } = usePublicJson<{
    parts: FigleafAppearanceData['parts'];
  }>(dyeAssetsRequested ? '/gear-preview/figleaf-item-appearance.json' : '');
  const { value: itemSwitchesData } = usePublicJson<FigleafItemSwitches>(
    dyeAssetsRequested ? '/gear-preview/figleaf-item-switches.json' : '',
  );
  const { value: itemTintSetData } = usePublicJson<CompactFigleafTintSets>(
    dyeAssetsRequested || appearanceTintSetsRequested
      ? '/gear-preview/figleaf-item-tint-sets.json'
      : '',
  );
  const { value: itemFigleafStrings } = usePublicJson<FigleafItemStrings>(
    dyeAssetsRequested ? '/gear-preview/figleaf-item-source-strings.json' : '',
  );
  const animMatrixCsv = useAssetText('data/gamedata/anim_matrix.csv');
  const initialHash = useMemo(() => {
    const hash = window.location.hash;
    if (!hash.startsWith('#gearpreview=')) return new URLSearchParams();
    try {
      return new URLSearchParams(hash.slice('#gearpreview='.length));
    } catch {
      return new URLSearchParams();
    }
  }, [id]);
  useEffect(() => {
    if (
      ['hairColor', 'beardColor', 'skinColor', 'eyeColor'].some((key) =>
        initialHash.has(key),
      )
    ) {
      setAppearanceTintSetsRequested(true);
    }
  }, [initialHash]);
  const initialGender = Number(initialHash.get('gender')) === 2 ? 2 : 1;
  const routeId = useRef(id);
  const initialLoadoutSequence = useRef(0);
  const initialLoadoutCharacterId = useRef<string | null>(null);
  const importedAppearanceCharacterId = useRef<string | null>(null);
  const careerChangeSequence = useRef(0);
  const equipmentSetApplySequence = useRef(0);
  const appearanceUpdateSequence = useRef(0);
  const careerWasChanged = useRef(false);
  const genderManuallyChanged = useRef(false);
  const restoreProfileAppearance = useRef(false);
  const [profileAppearanceRestoreVersion, setProfileAppearanceRestoreVersion] =
    useState(0);
  const [customCharacter, setCustomCharacter] = useState(
    () => initialHash.get('identity') === 'custom' || initialHash.has('career'),
  );
  const [profileGenderReady, setProfileGenderReady] = useState(false);
  const [gender, setGender] = useState(initialGender);
  const [heraldryOverride, setHeraldryOverride] = useState<string | null>(
    initialHash.get('heraldry'),
  );
  const [careerOverride, setCareerOverride] = useState<Career | ''>(() =>
    parseCareer(initialHash.get('career')),
  );
  const [importName, setImportName] = useState('');
  const [importMessage, setImportMessage] = useState('');
  const [pendingProfileImportId, setPendingProfileImportId] = useState<
    string | null
  >(null);
  const [
    profileAppearanceAppliedCharacterId,
    setProfileAppearanceAppliedCharacterId,
  ] = useState<string | null>(null);
  const [hidden, setHidden] = useState<EquipSlot[]>(() =>
    parseHiddenSlots(initialHash.get('hidden')),
  );
  const [trophyPlacements, setTrophyPlacements] = useState(() =>
    parseTrophyPlacements(initialHash),
  );
  const [trophyPoints, setTrophyPoints] = useState<TrophyPoint[]>([]);
  const [selectedTrophy, setSelectedTrophy] = useState<EquipSlot>();
  const [hoveredTrophy, setHoveredTrophy] = useState<EquipSlot>();
  const [dismissedTrophy, setDismissedTrophy] = useState<EquipSlot>();
  useEffect(() => {
    if (selectedTrophy == null) return;
    const dismiss = (event: PointerEvent) => {
      const target = event.target;
      if (
        target instanceof Element &&
        target
          .closest('[data-trophy-slot]')
          ?.getAttribute('data-trophy-slot') === selectedTrophy
      )
        return;
      setSelectedTrophy(undefined);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setDismissedTrophy(selectedTrophy);
        setSelectedTrophy(undefined);
      }
    };
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('keydown', escape);
    };
  }, [selectedTrophy]);
  const [copied, setCopied] = useState(false);
  const [sameLookOpen, setSameLookOpen] = useState(false);
  const [sameLookRequested, setSameLookRequested] = useState(false);
  const [sameLookItems, setSameLookItems] = useState<GearItem[]>([]);
  const [sameLookItemsLoading, setSameLookItemsLoading] = useState(false);
  const [sameLookItemsError, setSameLookItemsError] = useState(false);
  const sameLookRequestSequence = useRef(0);
  const sameLookCloseRef = useRef<HTMLButtonElement>(null);
  const sameLookButtonRef = useRef<HTMLButtonElement>(null);
  const [canvas, setCanvas] = useState<HTMLCanvasElement>();
  const [selectedHead, setSelectedHead] = useState(
    () => initialHash.get('head') ?? '',
  );
  const [selectedHair, setSelectedHair] = useState(
    () => initialHash.get('hair') ?? '',
  );
  const [unavailableAppearancePartKeys, setUnavailableAppearancePartKeys] =
    useState<Set<string>>(() => new Set());
  const [selectedFacialDetail, setSelectedFacialDetail] = useState(
    () => initialHash.get('detail') ?? '',
  );
  const [selectedBeard, setSelectedBeard] = useState(
    () => initialHash.get('beard') ?? '',
  );
  const [selectedHairColor, setSelectedHairColor] = useState(
    () => Number(initialHash.get('hairColor')) || 0,
  );
  const [selectedSkinColor, setSelectedSkinColor] = useState(
    () => Number(initialHash.get('skinColor')) || 0,
  );
  const [selectedEyeColor, setSelectedEyeColor] = useState(
    () => Number(initialHash.get('eyeColor')) || 0,
  );
  const [selectedBeardColor, setSelectedBeardColor] = useState<number | null>(
    () =>
      initialHash.has('beardColor')
        ? Number(initialHash.get('beardColor'))
        : null,
  );
  const [manualDyeSelections, setManualDyeSelections] = useState<
    Record<string, { primary?: number; secondary?: number }>
  >(() =>
    Object.fromEntries(
      [...initialHash.entries()].flatMap(([key, value]) => {
        const match = /^dye_(primary|secondary)_(.+)$/.exec(key);
        return match && /^\d+$/.test(value)
          ? [[match[2], { [match[1]]: Number(value) }]]
          : [];
      }),
    ),
  );
  const [selectedDyeSlot, setSelectedDyeSlot] = useState<EquipSlot>(
    EquipSlot.Body,
  );
  const [dyeSearch, setDyeSearch] = useState('');
  const [appearanceSelections, setAppearanceSelections] = useState<
    Record<number, number>
  >(() =>
    Object.fromEntries(
      [...initialHash.entries()].flatMap(([key, value]) => {
        const match = /^trait_(\d+)$/.exec(key);
        return match && /^\d+$/.test(value)
          ? [[Number(match[1]), Number(value)]]
          : [];
      }),
    ),
  );
  const [creatorColorSelections, setCreatorColorSelections] = useState<
    Record<number, number>
  >(() =>
    Object.fromEntries(
      [...initialHash.entries()].flatMap(([key, value]) => {
        const match = /^creatorColor_(\d+)$/.exec(key);
        return match && /^\d+$/.test(value)
          ? [[Number(match[1]), Number(value)]]
          : [];
      }),
    ),
  );
  const [selectedStance, setSelectedStance] = useState(
    () => initialHash.get('stance') ?? '',
  );
  const [selectedAnimation, setSelectedAnimation] = useState(
    () => initialHash.get('animation') ?? '',
  );
  const [speed, setSpeed] = useState(
    () => Number(initialHash.get('speed')) || 1,
  );
  const [backdrop, setBackdrop] = useState(
    () => initialHash.get('backdrop') ?? 'dark',
  );
  const [overrides, setOverrides] = useState<Record<string, GearItem>>({});
  const [appearanceOverrides, setAppearanceOverrides] = useState<
    Record<string, GearItem | null>
  >({});
  const [importedAppearancesCleared, setImportedAppearancesCleared] =
    useState(false);
  const [rotate, setRotate] = useState(() => initialHash.get('rotate') === '1');
  const [animate, setAnimate] = useState(
    () => initialHash.get('animate') !== '0',
  );
  const fitRef = useRef<(() => void) | null>(null);
  const modelPreloadRef = useRef<
    ((urls: readonly string[]) => Promise<void>) | null
  >(null);
  const [cameraFitVersion, setCameraFitVersion] = useState(0);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [selectedArmorSet, setSelectedArmorSet] = useState('');
  const [selectedWeaponSet, setSelectedWeaponSet] = useState('');
  const [equipmentSelectionCleared, setEquipmentSelectionCleared] =
    useState(false);
  const [armorCatalogCareer, setArmorCatalogCareer] = useState<Career | ''>('');
  const [armorCatalogItems, setArmorCatalogItems] = useState<
    GearSetCatalogItem[]
  >([]);
  const [weaponCatalogCareer, setWeaponCatalogCareer] = useState<Career | ''>(
    '',
  );
  const [weaponCatalogItems, setWeaponCatalogItems] = useState<
    GearSetCatalogItem[]
  >([]);
  const [weaponSelectorItems, setWeaponSelectorItems] = useState<GearItem[]>(
    [],
  );
  const [weaponSelectorCareer, setWeaponSelectorCareer] = useState<Career | ''>(
    '',
  );
  const [weaponSelectorState, setWeaponSelectorState] = useState<
    'idle' | 'loading' | 'ready' | 'error'
  >('idle');
  const weaponSelectorRequest = useRef(0);
  const weaponSelectorLoadKey = useRef('');
  const weaponSelectionSequence = useRef(0);
  const [heldItemMetadata, setHeldItemMetadata] =
    useState<Record<string, HeldItemMetadata>>();
  const [heldItemMetadataError, setHeldItemMetadataError] = useState(false);
  const heldItemMetadataRequest = useRef<Promise<
    Record<string, HeldItemMetadata>
  > | null>(null);
  const weaponConfigurationCache = useRef<{
    career: Career;
    rows: GearSetCatalogItem[];
    race: number;
    body: string | undefined;
    figures: FiguresIndex | undefined;
    heldModels: HeldModelIndex | undefined;
    animationMatrix: string | undefined;
    heldItemMetadata: Record<string, HeldItemMetadata> | undefined;
    options: CompatibleGearSet[];
  } | null>(null);
  const [weaponPresetCareer, setWeaponPresetCareer] = useState<Career | ''>('');
  const [weaponPresetOptions, setWeaponPresetOptions] = useState<
    CompatibleGearSet[]
  >([]);
  const [armorCatalogState, setArmorCatalogState] = useState<
    'idle' | 'loading' | 'ready' | 'empty' | 'error'
  >('idle');
  const [weaponCatalogState, setWeaponCatalogState] = useState<
    'idle' | 'loading' | 'ready' | 'empty' | 'error'
  >('idle');
  useEffect(() => {
    let active = true;
    const request = fetch('/gear-preview/held-item-metadata.v1.json')
      .then((response) => {
        if (!response.ok)
          throw new Error(
            `Held-item metadata request failed (${response.status})`,
          );
        return response.json() as Promise<{
          schemaVersion?: number;
          items?: unknown;
        }>;
      })
      .then((payload) => {
        if (
          payload.schemaVersion !== 1 ||
          !payload.items ||
          typeof payload.items !== 'object'
        )
          throw new Error('Held-item metadata has an unsupported schema');
        const entries = Object.entries(payload.items);
        if (
          !entries.every(
            ([, tuple]) =>
              Array.isArray(tuple) &&
              tuple.length === 5 &&
              tuple.slice(0, 4).every(Number.isSafeInteger) &&
              typeof tuple[4] === 'boolean',
          )
        )
          throw new Error('Held-item metadata contains an invalid record');
        return payload.items as Record<string, HeldItemMetadata>;
      });
    heldItemMetadataRequest.current = request;
    request
      .then((items) => {
        if (active) setHeldItemMetadata(items);
      })
      .catch(() => {
        if (active) setHeldItemMetadataError(true);
      });
    return () => {
      active = false;
    };
  }, []);
  const apollo = useApolloClient();
  const [findCharacters, characterLookup] =
    useLazyQuery<GearCharacterSearchData>(FIND_GEAR_CHARACTERS);
  const [findArmorSets] =
    useLazyQuery<GearSetMembershipSearchData>(SEARCH_GEAR_SETS);
  const [findBesiegerWeapons] = useLazyQuery<GearBesiegerSearchData>(
    SEARCH_BESIEGER_WEAPONS,
    { fetchPolicy: 'network-only' },
  );
  const [findArmorPieceItems, armorPieceItemsLookup] =
    useLazyQuery<GearItemSearchData>(GEAR_SLOT_CHOICES);
  const [equipmentMessage, setEquipmentMessage] = useState('');
  const [armourCatalogueNotice, setArmourCatalogueNotice] = useState('');
  const characterForLook = data?.character;
  const importedProfile = careerOverride ? undefined : characterForLook;
  useEffect(() => {
    const importedDyes =
      !careerOverride &&
      characterForLook?.items.some(
        ({ equipSlot, item, primaryDye, secondaryDye }) =>
          armorSlots.includes(equipSlot) &&
          (primaryDye ||
            secondaryDye ||
            item.basePrimaryDye ||
            item.baseSecondaryDye),
      );
    const previewBaseDyes = armorSlots.some((slot) => {
      const item = overrides[slot];
      return item?.basePrimaryDye || item?.baseSecondaryDye;
    });
    if (importedDyes || previewBaseDyes) {
      setDyeAssetsRequested(true);
    }
  }, [careerOverride, characterForLook?.items, overrides]);
  const previewCareer =
    careerOverride || characterForLook?.career || Career.KnightOfTheBlazingSun;
  const { value: sameLookCatalog, error: sameLookCatalogError } =
    usePublicJson<SameLookCatalog>(
      sameLookRequested
        ? `/gear-preview/look-groups/v1/${previewCareer}.json`
        : '',
    );
  const isGenericDressingRoom = Boolean(
    careerOverride &&
    characterForLook &&
    (careerWasChanged.current || careerOverride !== characterForLook.career),
  );
  const careerGenders = validGendersForCareer(previewCareer);
  const requestedGender =
    !careerOverride &&
    !initialHash.has('gender') &&
    profileGenderReady &&
    !genderManuallyChanged.current
      ? (profileGenderIndex(characterForLook?.gender) ?? gender)
      : gender;
  const lookGender = careerGenders.includes(requestedGender)
    ? requestedGender
    : defaultGenderForCareer(previewCareer);
  const isCustomCharacter = Boolean(characterForLook && customCharacter);
  useEffect(() => {
    const character = characterForLook;
    if (!character || character.id !== String(id)) return;
    if (
      !restoreProfileAppearance.current &&
      (initialHash.get('identity') === 'custom' ||
        (careerOverride !== '' && careerOverride !== character.career) ||
        (initialHash.has('gender') &&
          lookGender !== profileGenderIndex(character.gender)))
    )
      setCustomCharacter(true);
  }, [
    careerOverride,
    characterForLook?.career,
    characterForLook?.gender,
    characterForLook?.id,
    id,
    initialHash,
    lookGender,
  ]);
  const importedRace = importedProfile
    ? profileRaceIndex(importedProfile.race)
    : undefined;
  const lookRace = importedRace ?? careerRace[previewCareer] ?? 2;
  const lookBodies = figures
    ? Object.entries(figures.bodies).filter(
        ([, value]) => value.race === lookRace,
      )
    : [];
  const generalLookBody =
    lookBodies.find(
      ([, value]) => value.gender === lookGender || value.gender === 0,
    )?.[0] ?? lookBodies[0]?.[0];
  const importedModelSkeleton =
    importedProfile?.modelId == null
      ? undefined
      : npcIndex?.[String(importedProfile.modelId)]?.skeleton;
  const importedModelBody =
    importedModelSkeleton && figures
      ? figureBody(figures, importedModelSkeleton)
      : undefined;
  const importedModelBodyIdentity = importedModelBody
    ? figures?.bodies[importedModelBody]
    : undefined;
  const importedModelMatchesIdentity = matchesSelectedAppearanceBody(
    importedModelBodyIdentity,
    lookRace,
    lookGender,
  );
  const careerArt = appearanceCatalog?.arts.find(
    (art) =>
      art.career === previewCareer &&
      (art.gender === 0 || art.gender === lookGender),
  );
  const careerLookBody = careerBodyByGender[previewCareer]?.[lookGender];
  const lookBody =
    importedModelMatchesIdentity && importedModelBody
      ? importedModelBody
      : careerLookBody && figures?.parts.base_body_01?.includes(careerLookBody)
        ? careerLookBody
        : (careerArt?.body ?? generalLookBody);
  const appearanceArt = appearanceCatalog?.arts.find(
    (art) =>
      art.career === previewCareer &&
      art.body === lookBody?.toLowerCase() &&
      (art.gender === 0 || art.gender === lookGender) &&
      (previewCareer !== Career.Slayer || art.name.includes('_slayer_')),
  );
  const creatorFeatures =
    creatorFeatureCatalog?.careers[previewCareer]?.genders[
      String(lookGender)
    ] ?? [];
  const creatorFeature = (label: string) =>
    creatorFeatures.find(
      (feature) => feature.label.toLowerCase() === label.toLowerCase(),
    );
  useEffect(() => {
    const character = characterForLook;
    if (
      !character ||
      character.id !== String(id) ||
      careerOverride ||
      profileGenderReady
    )
      return;
    if (!initialHash.has('gender')) {
      const importedGender = profileGenderIndex(character.gender);
      if (importedGender != null) setGender(importedGender);
    }
    setProfileGenderReady(true);
  }, [
    careerOverride,
    characterForLook?.gender,
    characterForLook?.id,
    id,
    initialHash,
    profileGenderReady,
  ]);
  useEffect(() => {
    const character = importedProfile;
    if (
      !character ||
      character.id !== String(id) ||
      !profileGenderReady ||
      !appearanceArt ||
      creatorFeatures.length === 0 ||
      importedAppearanceCharacterId.current === character.id
    )
      return;

    const mapped = mapImportedAppearanceTraits(
      creatorFeatures,
      character.appearanceTraits,
    );
    const preserveSharedAppearance = !restoreProfileAppearance.current;
    const traitOptions = { ...mapped.traitOptions };
    const creatorColors = { ...mapped.creatorColors };
    if (preserveSharedAppearance)
      for (const [key, value] of initialHash.entries()) {
        const trait = /^trait_(\d+)$/.exec(key);
        if (trait && /^\d+$/.test(value))
          traitOptions[Number(trait[1])] = Number(value);
        const color = /^creatorColor_(\d+)$/.exec(key);
        if (color && /^\d+$/.test(value))
          creatorColors[Number(color[1])] = Number(value);
      }
    setAppearanceSelections(traitOptions);
    setCreatorColorSelections(creatorColors);
    setSelectedHairColor(
      preserveSharedAppearance && initialHash.has('hairColor')
        ? Number(initialHash.get('hairColor')) || 0
        : (mapped.hairColor ?? 0),
    );
    setSelectedSkinColor(
      preserveSharedAppearance && initialHash.has('skinColor')
        ? Number(initialHash.get('skinColor')) || 0
        : (mapped.skinColor ?? 0),
    );
    setSelectedEyeColor(
      preserveSharedAppearance && initialHash.has('eyeColor')
        ? Number(initialHash.get('eyeColor')) || 0
        : (mapped.eyeColor ?? 0),
    );
    setSelectedBeardColor(
      preserveSharedAppearance && initialHash.has('beardColor')
        ? Number(initialHash.get('beardColor')) || 0
        : (mapped.beardColor ?? null),
    );

    const sourceOption = (label: string) => {
      const feature = creatorFeatures.find(
        (entry) => entry.label.toLowerCase() === label.toLowerCase(),
      );
      if (!feature) return undefined;
      const value = traitOptions[feature.index];
      return appearanceArt.groups
        .find((group) => group.index === feature.index)
        ?.options.find((option) => option.value === value);
    };
    const faceFeature = creatorFeatures.find(
      (feature) => feature.label.toLowerCase() === 'face',
    );
    const faceOption = sourceOption('Face');
    const importedHead = faceOption?.parts.find((part) =>
      hasFigurePartKind(part, 'head'),
    );
    if (
      (!preserveSharedAppearance || !initialHash.has('head')) &&
      faceFeature &&
      importedHead
    )
      setSelectedHead(importedHead);

    const hairFeature = creatorFeatures.find(
      (feature) => feature.label.toLowerCase() === 'hair',
    );
    const hairOption = sourceOption('Hair');
    const importedHair = hairOption?.parts.find((part) =>
      hasFigurePartKind(part, 'hair'),
    );
    if (
      (!preserveSharedAppearance || !initialHash.has('hair')) &&
      hairFeature &&
      hairOption
    )
      setSelectedHair(importedHair ?? 'none');

    const beardFeature = creatorFeatures.find(
      (feature) => feature.label.toLowerCase() === 'beard',
    );
    if (
      beardFeature &&
      (!preserveSharedAppearance || !initialHash.has('beard'))
    )
      setSelectedBeard(String(traitOptions[beardFeature.index] ?? ''));

    if (!preserveSharedAppearance || !initialHash.has('hidden'))
      setHidden([
        ...(character.showHelm ? [] : [EquipSlot.Helm]),
        ...(character.showCloak ? [] : [EquipSlot.Back]),
      ]);
    importedAppearanceCharacterId.current = character.id;
    setProfileAppearanceAppliedCharacterId(character.id);
  }, [
    appearanceArt,
    careerOverride,
    characterForLook?.appearanceTraits,
    characterForLook?.gender,
    characterForLook?.id,
    characterForLook?.showCloak,
    characterForLook?.showHelm,
    creatorFeatures,
    id,
    importedProfile,
    initialHash,
    profileAppearanceRestoreVersion,
    profileGenderReady,
  ]);
  const optionName = (label: string, value: number, fallback: string) =>
    creatorFeature(label)?.optionNames[value] ?? fallback;
  const supportsCareerGender = (candidateGender: number) =>
    careerGenders.includes(candidateGender) &&
    Boolean(
      careerBodyByGender[previewCareer]?.[candidateGender] ||
      appearanceCatalog?.arts.some(
        (art) =>
          art.career === previewCareer &&
          (art.gender === candidateGender || art.gender === 0),
      ) ||
      lookBodies.some(
        ([, value]) => value.gender === candidateGender || value.gender === 0,
      ),
    );
  const showSexControls =
    raceEnum[lookRace] !== Race.Orc &&
    raceEnum[lookRace] !== Race.Goblin &&
    supportsCareerGender(1) &&
    supportsCareerGender(2);
  // The creator table supplies exact category order and option labels. Join each
  // appearance feature to the CharacterArt choice group at the same trait index,
  // as Wartool's traitChoices and ScryTome's baseFeatures resolver do.
  const isAppearanceOptionAvailable = (option: AppearanceOption) =>
    option.parts.every(
      (part) => !unavailableAppearancePartKeys.has(`${part}@${lookBody}`),
    );
  const groupForFeature = (
    feature: CreatorFeature | undefined,
  ): AppearanceGroup | undefined => {
    if (!feature) return undefined;
    const source = appearanceArt?.groups.find(
      (group) => group.index === feature.index,
    );
    if (!source) return undefined;
    const options = availableAppearanceOptions(
      source.options,
      unavailableAppearancePartKeys,
      lookBody,
    ).filter((option) => {
      const name = feature.optionNames[option.value]?.trim();
      if (!name) return false;
      if (name.toLowerCase() === 'none') return option.parts.length === 0;
      return option.parts.length > 0;
    });
    // Some CharacterArts (notably Slayer) publish empty tattoo choices beyond the
    // creator string table. Keep a source-backed None option so decal-only traits
    // can be removed and the clean player skin can be checked.
    if (
      /tat(?:too|oo)/i.test(feature.label) &&
      !options.some((option) => option.parts.length === 0)
    ) {
      const emptyChoice = source.options.find(
        (option) => option.parts.length === 0,
      );
      if (emptyChoice) options.push(emptyChoice);
    }
    return { ...source, options };
  };
  const faceFeature = creatorFeature('Face');
  const hairFeature = creatorFeature('Hair');
  const beardFeature = creatorFeature('Beard');
  const faceGroup = groupForFeature(faceFeature);
  const hairGroup = groupForFeature(hairFeature);
  const beardGroup = groupForFeature(beardFeature);
  const coreAppearanceGroups = new Set(
    [faceGroup?.index, hairGroup?.index, beardGroup?.index].filter(
      (index): index is number => index != null,
    ),
  );
  const detailGroups = creatorFeatures
    .filter(
      (feature) =>
        !/colou?r/i.test(feature.label) &&
        !coreAppearanceGroups.has(feature.index),
    )
    .map(groupForFeature)
    .filter((group): group is AppearanceGroup =>
      Boolean(group?.options.length),
    );
  const selectedOption = (group: AppearanceGroup | undefined) =>
    group
      ? resolveAppearanceOption(
          group.options,
          appearanceSelections[group.index],
          isAppearanceOptionAvailable,
        )
      : undefined;
  const headOptions =
    figures && lookBody
      ? Object.keys(figures.parts).filter(
          (part) =>
            part.startsWith('base_head_') &&
            figures.parts[part]?.includes(lookBody),
        )
      : [];
  const hairOptions =
    figures && lookBody
      ? Object.keys(figures.parts).filter(
          (part) =>
            part.startsWith('base_hair_') &&
            figures.parts[part]?.includes(lookBody),
        )
      : [];
  const faceChoice =
    faceGroup?.options.find(
      (option) =>
        option.parts.includes(selectedHead) &&
        isAppearanceOptionAvailable(option),
    ) ??
    firstAvailableAppearanceOption(
      faceGroup?.options ?? [],
      isAppearanceOptionAvailable,
    );
  const hairChoice =
    selectedHair === 'none'
      ? hairGroup?.options.find((option) => option.parts.length === 0)
      : (hairGroup?.options.find(
          (option) =>
            option.parts.includes(selectedHair) &&
            isAppearanceOptionAvailable(option),
        ) ??
        firstAvailableAppearanceOption(
          hairGroup?.options ?? [],
          isAppearanceOptionAvailable,
        ));
  const headPart =
    faceChoice?.parts.find((part) => hasFigurePartKind(part, 'head')) ??
    (headOptions.includes(selectedHead)
      ? selectedHead
      : (headOptions[0] ?? ''));
  const hairPart =
    selectedHair === 'none' ||
    (hairChoice != null && hairChoice.parts.length === 0)
      ? ''
      : (hairChoice?.parts.find((part) => hasFigurePartKind(part, 'hair')) ??
        (hairOptions.includes(selectedHair)
          ? selectedHair
          : (hairOptions[0] ?? '')));
  const beardChoice =
    beardGroup?.options.find(
      (option) =>
        String(option.value) === selectedBeard &&
        isAppearanceOptionAvailable(option),
    ) ??
    firstAvailableAppearanceOption(
      beardGroup?.options ?? [],
      isAppearanceOptionAvailable,
    );
  const selectedTraitValues = useMemo(
    () =>
      Object.fromEntries(
        (appearanceArt?.groups ?? []).map((group) => {
          const choice =
            group.index === faceGroup?.index
              ? faceChoice
              : group.index === hairGroup?.index
                ? hairChoice
                : group.index === beardGroup?.index
                  ? beardChoice
                  : selectedOption(group);
          return [group.index, choice?.value];
        }),
      ),
    [
      appearanceArt,
      appearanceSelections,
      unavailableAppearancePartKeys,
      faceGroup,
      faceChoice,
      hairGroup,
      hairChoice,
      beardGroup,
      beardChoice,
    ],
  );
  const sourcedPalettes =
    appearanceArt &&
    appearancePaletteCatalog?.arts[String(appearanceArt.artId)];
  const appearancePalettes =
    sourcedPalettes?.palettes ?? appearanceArt?.colors ?? noAppearancePalettes;
  const paletteForPart = (
    part: string | undefined,
    fallbackIndex: number | null | undefined,
    channel: 'primary' | 'secondary' = 'primary',
  ) => {
    const partMapping = part
      ? sourcedPalettes?.partPalettes?.[part]
      : undefined;
    const index = partMapping?.[channel] ?? fallbackIndex;
    return index == null
      ? undefined
      : appearancePalettes.find((palette) => palette.index === index);
  };
  const creatorColorPanels = creatorFeatures
    .filter((feature) => /colou?r/i.test(feature.label))
    .flatMap((feature) => {
      const palette = appearancePalettes.find(
        (candidate) => candidate.index === feature.index,
      );
      return palette ? [{ feature, palette }] : [];
    });
  const creatorColorPanel = (label: string) =>
    creatorColorPanels.find(
      ({ feature }) => feature.label.toLowerCase() === label.toLowerCase(),
    );
  const hairPalette =
    creatorColorPanel('Hair colour')?.palette ??
    paletteForPart(hairPart, sourcedPalettes?.hairPaletteIndex);
  const beardPalettePart = beardChoice?.parts.find((part) =>
    hasFigurePartKind(part, 'beard'),
  );
  const beardPalette =
    paletteForPart(beardPalettePart, sourcedPalettes?.beardPaletteIndex) ??
    hairPalette;
  const skinPalette =
    creatorColorPanel('Skin colour')?.palette ??
    paletteForPart('base_body_01', sourcedPalettes?.skinPaletteIndex);
  const eyePalette =
    creatorColorPanel('Eye colour')?.palette ??
    paletteForPart(headPart, null, 'secondary');
  const creatorColorValue = (feature: CreatorFeature) => {
    const label = feature.label.toLowerCase();
    if (label === 'hair colour') return selectedHairColor;
    if (label === 'skin colour') return selectedSkinColor;
    if (label === 'eye colour') return selectedEyeColor;
    if (label === 'beard colour')
      return selectedBeardColor ?? selectedHairColor;
    return creatorColorSelections[feature.index] ?? 0;
  };
  const setCreatorColorValue = (feature: CreatorFeature, value: number) => {
    if (characterForLook) setCustomCharacter(true);
    const label = feature.label.toLowerCase();
    if (label === 'hair colour') setSelectedHairColor(value);
    else if (label === 'skin colour') setSelectedSkinColor(value);
    else if (label === 'eye colour') setSelectedEyeColor(value);
    else if (label === 'beard colour') setSelectedBeardColor(value);
    else
      setCreatorColorSelections((current) => ({
        ...current,
        [feature.index]: value,
      }));
  };
  const skinAppearanceParts = useMemo(
    () => [
      ...new Set(
        [
          'base_body_01',
          headPart,
          ...detailGroups.flatMap(
            (group) => selectedOption(group)?.parts ?? [],
          ),
        ].filter(isSkinAppearancePart),
      ),
    ],
    [detailGroups, headPart, appearanceSelections],
  );
  const selectedHairHex =
    hairPalette?.options.find((option) => option.value === selectedHairColor)
      ?.color ?? hairPalette?.options[0]?.color;
  const beardColor = selectedBeardColor ?? selectedHairColor;
  const selectedHairDyes = useMemo(
    () =>
      dyesForPalette(hairPalette, selectedHairColor) ??
      (selectedHairHex ? solidAppearanceDyes(selectedHairHex) : undefined),
    [hairPalette, selectedHairColor, selectedHairHex],
  );
  const selectedSkinDyes = useMemo(
    () =>
      Object.fromEntries(
        skinAppearanceParts.flatMap((part) => {
          const palette =
            paletteForPart(part, sourcedPalettes?.skinPaletteIndex) ??
            skinPalette;
          const skinDyes = dyesForPalette(palette, selectedSkinColor);
          const eyeDyes =
            part === headPart
              ? dyesForPalette(eyePalette, selectedEyeColor)
              : undefined;
          const dyes =
            skinDyes && eyeDyes
              ? {
                  diffuse: [
                    ...skinDyes.diffuse.slice(0, 4),
                    ...eyeDyes.diffuse.slice(0, 4),
                  ],
                  specular: [
                    ...skinDyes.specular.slice(0, 4),
                    ...eyeDyes.specular.slice(0, 4),
                  ],
                }
              : skinDyes;
          return dyes ? [[part, dyes]] : [];
        }),
      ),
    [
      appearancePalettes,
      appearanceArt,
      selectedSkinColor,
      selectedEyeColor,
      skinAppearanceParts,
      skinPalette,
      eyePalette,
      headPart,
      sourcedPalettes,
    ],
  );
  const selectedBeardDyes = useMemo(
    () =>
      Object.fromEntries(
        (beardChoice?.parts ?? [])
          .filter((part) => hasFigurePartKind(part, 'beard'))
          .flatMap((part) => {
            const palette =
              paletteForPart(part, sourcedPalettes?.beardPaletteIndex) ??
              beardPalette;
            const dyes = dyesForPalette(palette, beardColor);
            return dyes ? [[part, dyes]] : [];
          }),
      ),
    [
      appearancePalettes,
      appearanceArt,
      beardChoice,
      beardColor,
      beardPalette,
      sourcedPalettes,
    ],
  );
  const creatorAppearanceDyes = useMemo(() => {
    const result: Record<string, FigleafResolvedDyes> = {};
    const selectedPalettes = creatorColorPanels.flatMap(
      ({ feature, palette }) => {
        const dyes = dyesForPalette(palette, creatorColorValue(feature));
        return dyes ? [{ index: palette.index, dyes }] : [];
      },
    );
    for (const [part, mapping] of Object.entries(
      sourcedPalettes?.partPalettes ?? {},
    )) {
      result[part] = resolveFigurePartAppearanceDyes(mapping, selectedPalettes);
    }
    return result;
  }, [
    sourcedPalettes,
    creatorColorPanels,
    creatorColorSelections,
    selectedHairColor,
    selectedSkinColor,
    selectedEyeColor,
    selectedBeardColor,
    hairPalette,
    skinPalette,
    eyePalette,
    beardPalette,
  ]);
  const completeAppearanceData = useMemo(() => {
    if (!localAppearanceData) return undefined;
    if (!itemAppearanceData || !itemSwitchesData) return localAppearanceData;
    return {
      ...localAppearanceData,
      parts: mergeFigurePartSnapshots(
        localAppearanceData.parts,
        itemAppearanceData.parts,
      ),
      switches: {
        ...localAppearanceData.switches,
        ...itemSwitchesData.switches,
      },
    };
  }, [itemAppearanceData, itemSwitchesData, localAppearanceData]);
  const completeFigleafStrings = useMemo(
    () => ({
      ...figleafStrings,
      ...localAppearanceData?.strings,
      ...itemFigleafStrings?.strings,
    }),
    [figleafStrings, itemFigleafStrings, localAppearanceData],
  );
  const completeDyeData = useMemo(() => {
    if (!dyeData || !itemTintSetData) return dyeData;
    const fields = itemTintSetData.fields;
    const itemSets = itemTintSetData.rows.map(
      (values) =>
        Object.fromEntries(
          fields.map((field, index) => [field, values[index]]),
        ) as unknown as FigleafDyeSnapshot['tintSets'][number],
    );
    const byKey = new Map(
      [...dyeData.tintSets, ...itemSets].map((entry) => [
        `${entry.maskSourceIndex},${entry.colorSourceIndex},${entry.tintSourceIndex}`,
        entry,
      ]),
    );
    return { ...dyeData, tintSets: [...byKey.values()] };
  }, [dyeData, itemTintSetData]);
  const dyeAssetsReady = Boolean(
    dyeAssetsRequested &&
    itemAppearanceData &&
    itemSwitchesData &&
    itemTintSetData &&
    itemFigleafStrings,
  );
  const dyesById = useMemo(
    () => new Map((dyeCatalog?.dyes ?? []).map((dye) => [dye.id, dye])),
    [dyeCatalog],
  );
  const lookSkeleton = lookBody
    ? (figures?.bodies[lookBody]?.skeleton ?? `${lookBody}_skeleton`)
    : undefined;
  const equipmentAppearance = useMemo(() => {
    if (!figures || !completeAppearanceData || !completeDyeData)
      return { dyeableSlots: new Set<EquipSlot>(), dyesBySlot: {} };
    return prepareEquipmentAppearance({
      identity: {
        characterId: id,
        characterName: characterForLook?.name,
        career: previewCareer,
        careerId: careerAssetId[previewCareer],
        artId: appearanceArt?.artId,
        race: lookRace,
        sex: lookGender,
        body: lookBody ?? '',
      },
      equipment: armorSlots.flatMap((slot) => {
        const profileItem = !careerOverride
          ? characterForLook?.items.find((item) => item.equipSlot === slot)
          : undefined;
        const equipped = overrides[slot] ?? profileItem?.item;
        if (!equipped || equipped.id === '0') return [];
        const visual = Object.hasOwn(appearanceOverrides, slot)
          ? (appearanceOverrides[slot] ?? equipped)
          : importedAppearancesCleared
            ? equipped
            : (profileItem?.alternateAppearance ?? equipped);
        const profileDyes =
          profileItem?.item.id === equipped.id ? profileItem : undefined;
        const manual = manualDyeSelections[slot];
        return [
          {
            slot,
            itemId: equipped.id,
            modelId: equipped.modelId,
            alternateAppearanceId: visual.id !== equipped.id ? visual.id : null,
            alternateAppearanceModelId: visual.modelId,
            dyeable: equipped.dyeable === true && visual.dyeable !== false,
            visible: true,
            primaryDyeId: Number(profileDyes?.primaryDye?.id) || null,
            secondaryDyeId: Number(profileDyes?.secondaryDye?.id) || null,
            basePrimaryDyeId: Number(equipped.basePrimaryDye?.id) || null,
            baseSecondaryDyeId: Number(equipped.baseSecondaryDye?.id) || null,
            manualPrimaryDyeId: manual?.primary,
            manualSecondaryDyeId: manual?.secondary,
          },
        ];
      }),
      appearance: completeAppearanceData,
      dyes: completeDyeData,
      dyeCatalog: dyesById,
      figures,
      dyeDataReady: dyeAssetsReady,
    });
  }, [
    appearanceOverrides,
    characterForLook?.name,
    characterForLook?.items,
    careerOverride,
    completeAppearanceData,
    completeDyeData,
    dyeAssetsReady,
    dyesById,
    figures,
    id,
    importedAppearancesCleared,
    lookBody,
    lookGender,
    lookRace,
    manualDyeSelections,
    overrides,
    previewCareer,
  ]);
  const dyeableSlots = equipmentAppearance.dyeableSlots;
  const equipmentDyes = equipmentAppearance.dyesBySlot;
  const availableDyes = (dyeCatalog?.dyes ?? []).filter(
    (dye) =>
      dye.race[dyeRaceKey[lookRace] ?? ''] &&
      (!dyeSearch.trim() ||
        dye.name.toLowerCase().includes(dyeSearch.trim().toLowerCase())),
  );
  // Creator arts with body-surface FigureParts must paint over clean player skin, not an NPC atlas
  // that may contain baked traits. CMM/CWM always use their player base; CWM NPC 1009 has Tattoo 13
  // baked into skin_0. Other marked bodies are identified from CharacterArt's body-accessory and
  // paint/tattoo FigurePart names, independent of career.
  const cmmPlayerBase = lookBody === 'cmm' && lookSkeleton === 'cmm_skeleton';
  const cwmPlayerBase =
    lookBody === 'cwm' &&
    lookSkeleton === 'cwm_skeleton' &&
    figures?.parts.base_body_01?.includes('cwm') === true;
  const bodyMarkingArt =
    appearanceArt?.groups.some((group) =>
      group.options.some((option) =>
        option.parts.some((part) =>
          /(?:_bacc_|_(?:wpaint|warpaint|paint|tattoo)_)/i.test(part),
        ),
      ),
    ) === true;
  const bodyMarkingPlayerBase =
    bodyMarkingArt &&
    lookBody != null &&
    lookSkeleton != null &&
    figures?.parts.base_body_01?.includes(lookBody) === true;
  // A skin palette colours both the base body and selected head FigureParts. Their sparse
  // FigurePart atlases must paint over the clean player skin so unpainted face texels keep the
  // same underlying skin instead of exposing the NPC host's unrelated head atlas.
  const skinPalettePlayerBase =
    skinPalette != null &&
    lookBody != null &&
    lookSkeleton != null &&
    figures?.parts.base_body_01?.includes(lookBody) === true;
  const cleanPlayerBase =
    cmmPlayerBase ||
    cwmPlayerBase ||
    bodyMarkingPlayerBase ||
    skinPalettePlayerBase;
  const matchingNpcEntry = Object.entries(npcIndex ?? {}).find(
    ([, npc]) => npc.skeleton === lookSkeleton,
  );
  const basePlayerModelId = lookSkeleton
    ? basePlayerModelBySkeleton[lookSkeleton]
    : undefined;
  const basePlayerNpc =
    basePlayerModelId == null
      ? undefined
      : npcIndex?.[String(basePlayerModelId)];
  const availableNpcId =
    basePlayerNpc?.skeleton === lookSkeleton
      ? String(basePlayerModelId)
      : matchingNpcEntry?.[0];
  // A compatible imported profile keeps its source model's weapon scale even
  // when Gear Preview renders it on the generic player rig.
  const weaponScaleModelId =
    importedModelMatchesIdentity && importedModelSkeleton === lookSkeleton
      ? importedProfile?.modelId
      : availableNpcId;
  const heldWeaponScale =
    (weaponScaleModelId == null
      ? undefined
      : weaponScaleIndex?.weaponScaleByCreatureModel[
          String(weaponScaleModelId)
        ]) ??
    weaponScaleIndex?.default ??
    1;
  const animationSetId = cmmPlayerBase
    ? 11
    : availableNpcId
      ? npcIndex?.[availableNpcId]?.set
      : undefined;
  const wartoolPlayerBaseBody = cleanPlayerBase ? lookBody : undefined;
  const { value: animSet } = useAssetJson<AnimSet>(
    animationSetId ? `animsets/${animationSetId}.json` : '',
  );
  const equippedForStance = (slot: EquipSlot) =>
    overrides[slot] ??
    (isGenericDressingRoom
      ? undefined
      : characterForLook?.items.find((entry) => entry.equipSlot === slot)
          ?.item);
  const mainHandKind =
    equippedForStance(EquipSlot.MainHand)?.modelId == null
      ? 0
      : (heldModels?.models[equippedForStance(EquipSlot.MainHand).modelId!]
          ?.animMatrixId ?? 0);
  const offHandKind =
    equippedForStance(EquipSlot.OffHand)?.modelId == null
      ? 0
      : (heldModels?.models[equippedForStance(EquipSlot.OffHand).modelId!]
          ?.animMatrixId ?? 0);
  const rangedItem = equippedForStance(EquipSlot.RangedWeapon);
  const rangedKind =
    rangedItem?.modelId == null
      ? 0
      : (heldModels?.models[rangedItem.modelId]?.animMatrixId ?? 0);
  const stanceOptions = weaponStancesForEquipment(
    mainHandKind,
    offHandKind,
    rangedKind,
    Object.keys(animSet?.lists ?? {}),
    (main, off) => getWeaponStance(animMatrixCsv, main, off),
  );
  const {
    stance,
    rangedDrawn,
    hasWeapon: hasWeaponInHands,
  } = resolveWeaponPose(
    mainHandKind,
    offHandKind,
    rangedKind,
    selectedStance,
    stanceOptions,
    (main, off) => getWeaponStance(animMatrixCsv, main, off),
  );
  const animationOptions = Object.entries(animSet?.lists[stance] ?? {}).filter(
    ([, file]) => file != null,
  );
  const readyAnimation =
    animationOptions.find(([name]) => name.toLowerCase() === 'cor_ready') ??
    animationOptions.find(([name]) => /(?:^|[_-])ready$/i.test(name));
  const animation =
    selectedAnimation &&
    animationOptions.some(([name]) => name === selectedAnimation)
      ? selectedAnimation
      : (readyAnimation?.[0] ?? animationOptions[0]?.[0] ?? '__model__');
  const motion =
    animation === '__model__'
      ? null
      : (animSet?.lists[stance]?.[animation] ?? null);
  const fallbackMotion = readyAnimation
    ? (animSet?.lists[stance]?.[readyAnimation[0]] ?? null)
    : null;
  const motionAsset = useMotionAvailability(
    motion,
    fallbackMotion,
    `${animationSetId ?? 'none'}:${stance}`,
  );
  const fallbackMotionName = animationOptions.find(
    ([, file]) => file === motionAsset.motion,
  )?.[0];
  const motionWarning =
    motionAsset.status === 'checking'
      ? 'Checking animation asset…'
      : motionAsset.status === 'missing'
        ? `Pose “${animation.replaceAll('_', ' ')}” is unavailable. ${
            fallbackMotionName
              ? `Showing ${fallbackMotionName.replaceAll('_', ' ')} instead.`
              : 'Showing the character default pose instead.'
          }`
        : '';
  useEffect(() => {
    void preloadNpcViewer().catch(() => undefined);
  }, []);
  const [searchText, setSearchText] = useState('');
  const [selectedSlot, setSelectedSlot] = useState<EquipSlot>(EquipSlot.Body);
  const [itemPickerOpen, setItemPickerOpen] = useState(false);
  const [itemPickerMode, setItemPickerMode] = useState<
    'equipment' | 'appearance'
  >('equipment');
  const [slotActionsOpen, setSlotActionsOpen] = useState(false);
  const [slotPopoverPosition, setSlotPopoverPosition] = useState({
    left: 8,
    top: 64,
  });
  const slotActionsPopoverRef = useRef<HTMLDivElement | null>(null);
  const itemSearchPopoverRef = useRef<HTMLFormElement | null>(null);
  const slotAnchorRef = useRef<HTMLButtonElement | null>(null);
  const [activeTab, setActiveTab] = useState<'looks' | 'dyes'>('looks');
  const [dresserTab, setDresserTab] = useState<
    'equipment' | 'weapons' | 'view'
  >('equipment');
  const [selectedArmorPieceSlot, setSelectedArmorPieceSlot] =
    useState<EquipSlot>(EquipSlot.Back);
  const [cloakGalleryOpen, setCloakGalleryOpen] = useState(false);
  const [cloakGallerySearch, setCloakGallerySearch] = useState('');
  const [cloakGalleryDyeableOnly, setCloakGalleryDyeableOnly] = useState(false);
  const [weaponSelectorRetry, setWeaponSelectorRetry] = useState(0);
  useEffect(() => {
    if (
      dresserTab !== 'weapons' ||
      weaponCatalogCareer !== previewCareer ||
      !weaponCatalogItems.length
    )
      return;
    const loadKey = `${previewCareer}:${weaponCatalogItems.map((item) => item.id).join(',')}:${weaponSelectorRetry}`;
    if (weaponSelectorLoadKey.current === loadKey) return;
    weaponSelectorLoadKey.current = loadKey;
    const requestId = ++weaponSelectorRequest.current;
    setWeaponSelectorCareer(previewCareer);
    setWeaponSelectorState('loading');
    setWeaponSelectorItems([]);
    void (async () => {
      const ids = [...new Set(weaponCatalogItems.map((item) => item.id))];
      const details: GearItem[] = [];
      try {
        for (let offset = 0; offset < ids.length; offset += 50) {
          const batch = ids.slice(offset, offset + 50);
          const result = await apollo.query<GearItemSearchData>({
            query: GET_GEAR_ITEMS,
            variables: { ids: batch, first: 50 },
            fetchPolicy: 'cache-first',
          });
          if (requestId !== weaponSelectorRequest.current) return;
          if (!result.data)
            throw new Error('Weapon option details returned no data');
          details.push(...result.data.items.nodes);
        }
        if (requestId !== weaponSelectorRequest.current) return;
        setWeaponSelectorItems(details);
        setWeaponSelectorState('ready');
      } catch {
        if (requestId !== weaponSelectorRequest.current) return;
        setWeaponSelectorState('error');
      }
    })();
  }, [
    apollo,
    dresserTab,
    previewCareer,
    weaponCatalogCareer,
    weaponCatalogItems,
    weaponSelectorRetry,
  ]);
  const [paperDollMode, setPaperDollMode] = useState<
    'equipment' | 'appearance'
  >('equipment');
  const closeSlotPopover = () => {
    setItemPickerOpen(false);
    setSlotActionsOpen(false);
    setSearchText('');
    slotAnchorRef.current = null;
  };
  const positionSlotPopover = (anchor: HTMLButtonElement) => {
    const bounds = anchor.getBoundingClientRect();
    const width = Math.min(420, window.innerWidth - 16);
    const height = Math.min(440, window.innerHeight - 64);
    const right = bounds.right + 8;
    const left =
      right + width <= window.innerWidth - 8 ? right : bounds.left - width - 8;
    setSlotPopoverPosition({
      left: Math.max(8, Math.min(left, window.innerWidth - width - 8)),
      top: Math.max(
        56,
        Math.min(bounds.top - 8, window.innerHeight - height - 8),
      ),
    });
  };
  const openSlotPopover = (
    anchor: HTMLButtonElement,
    equipSlot: EquipSlot,
    item: GearItem,
    slotAppearanceMode: boolean,
  ) => {
    if (slotAppearanceMode) {
      setSelectedSlot(equipSlot);
      return;
    }
    if (selectedSlot === equipSlot && (itemPickerOpen || slotActionsOpen)) {
      closeSlotPopover();
      return;
    }
    slotAnchorRef.current = anchor;
    positionSlotPopover(anchor);
    setSelectedSlot(equipSlot);
    setSearchText('');
    setItemPickerMode('equipment');
    setItemPickerOpen(item.id === '0');
    setSlotActionsOpen(item.id !== '0');
  };
  useEffect(() => {
    const close = () => {
      setItemPickerOpen(false);
      setSlotActionsOpen(false);
      setSearchText('');
      slotAnchorRef.current = null;
    };
    if (!itemPickerOpen && !slotActionsOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (
        slotActionsPopoverRef.current?.contains(target) ||
        itemSearchPopoverRef.current?.contains(target) ||
        slotAnchorRef.current?.contains(target)
      )
        return;
      close();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [itemPickerOpen, slotActionsOpen]);
  const [stageFullscreen, setStageFullscreen] = useState(false);
  const [viewActionMessage, setViewActionMessage] = useState('');
  useEffect(() => {
    const updateFullscreenState = () =>
      setStageFullscreen(document.fullscreenElement === stageRef.current);
    document.addEventListener('fullscreenchange', updateFullscreenState);
    return () =>
      document.removeEventListener('fullscreenchange', updateFullscreenState);
  }, []);
  const restoredIds = previewSlots.flatMap((slot) =>
    [
      initialHash.get(`item_${slot}`),
      initialHash.get(`appearance_${slot}`),
    ].filter((itemId): itemId is string => Boolean(itemId) && itemId !== '0'),
  );
  const restoredItems = useQuery<GearItemSearchData>(GET_GEAR_ITEMS, {
    variables: { ids: restoredIds, first: restoredIds.length || 1 },
    skip: restoredIds.length === 0,
  });
  const searchItems = useQuery<GearItemSearchData>(SEARCH_GEAR_ITEMS, {
    // Search results are transient and request less item data than the worn loadout.
    // Writing them to the shared cache can make the character query refetch.
    fetchPolicy: 'no-cache',
    variables: {
      career: previewCareer,
      where: {
        name: { contains: searchText.trim() },
        slot: { in: slotsAcceptedFor(selectedSlot) },
      } satisfies ItemFilterInput,
      first: 50,
    },
    skip: searchText.trim().length < 2,
  });
  useEffect(() => {
    if (routeId.current === id) return;
    routeId.current = id;
    restoreProfileAppearance.current = false;
    setCustomCharacter(
      initialHash.get('identity') === 'custom' || initialHash.has('career'),
    );
    initialLoadoutSequence.current += 1;
    initialLoadoutCharacterId.current = null;
    importedAppearanceCharacterId.current = null;
    setProfileGenderReady(false);
    setProfileAppearanceAppliedCharacterId(null);
    genderManuallyChanged.current = false;
    appearanceUpdateSequence.current += 1;
    careerWasChanged.current = false;
    careerChangeSequence.current += 1;
    setGender(initialGender);
    setCareerOverride(parseCareer(initialHash.get('career')));
    setImportName('');
    setImportMessage('');
    setHidden(parseHiddenSlots(initialHash.get('hidden')));
    setTrophyPlacements(parseTrophyPlacements(initialHash));
    setSelectedTrophy(undefined);
    setHeraldryOverride(initialHash.get('heraldry'));
    setSelectedHead(initialHash.get('head') ?? '');
    setSelectedHair(initialHash.get('hair') ?? '');
    setSelectedFacialDetail(initialHash.get('detail') ?? '');
    setSelectedBeard(initialHash.get('beard') ?? '');
    setSelectedHairColor(Number(initialHash.get('hairColor')) || 0);
    setSelectedSkinColor(Number(initialHash.get('skinColor')) || 0);
    setSelectedEyeColor(Number(initialHash.get('eyeColor')) || 0);
    setSelectedBeardColor(
      initialHash.has('beardColor')
        ? Number(initialHash.get('beardColor'))
        : null,
    );
    setCreatorColorSelections(
      Object.fromEntries(
        [...initialHash.entries()].flatMap(([key, value]) => {
          const match = /^creatorColor_(\d+)$/.exec(key);
          return match && /^\d+$/.test(value)
            ? [[Number(match[1]), Number(value)]]
            : [];
        }),
      ),
    );
    setManualDyeSelections(
      Object.fromEntries(
        [...initialHash.entries()].flatMap(([key, value]) => {
          const match = /^dye_(primary|secondary)_(.+)$/.exec(key);
          return match && /^\d+$/.test(value)
            ? [[match[2], { [match[1]]: Number(value) }]]
            : [];
        }),
      ),
    );
    setAppearanceSelections(
      Object.fromEntries(
        [...initialHash.entries()].flatMap(([key, value]) => {
          const match = /^trait_(\d+)$/.exec(key);
          return match && /^\d+$/.test(value)
            ? [[Number(match[1]), Number(value)]]
            : [];
        }),
      ),
    );
    setAppearanceSelections(
      Object.fromEntries(
        [...initialHash.entries()].flatMap(([key, value]) => {
          const match = /^trait_(\d+)$/.exec(key);
          return match && /^\d+$/.test(value)
            ? [[Number(match[1]), Number(value)]]
            : [];
        }),
      ),
    );
    setSelectedStance(initialHash.get('stance') ?? '');
    setSelectedAnimation(initialHash.get('animation') ?? '');
    setSpeed(Number(initialHash.get('speed')) || 1);
    setBackdrop(initialHash.get('backdrop') ?? 'dark');
    setRotate(initialHash.get('rotate') === '1');
    setAnimate(initialHash.get('animate') !== '0');
    setOverrides({});
    setAppearanceOverrides({});
    careerWasChanged.current = false;
    careerChangeSequence.current += 1;
    setArmorCatalogCareer('');
    setArmorCatalogItems([]);
    setWeaponCatalogCareer('');
    setWeaponCatalogItems([]);
    setArmorCatalogState('idle');
    setWeaponCatalogState('idle');
    setSelectedArmorSet('');
    setSelectedWeaponSet('');
    setActiveTab('looks');
    setDresserTab('equipment');
    setPaperDollMode('equipment');
    setItemPickerOpen(false);
    setSlotActionsOpen(false);
    setSearchText('');
  }, [id, initialGender, initialHash]);
  useEffect(() => {
    if (gender === lookGender) return;
    setGender(lookGender);
    setSelectedHead('');
    setSelectedHair('');
    setSelectedBeard('');
    setSelectedFacialDetail('');
    setAppearanceSelections({});
    setSelectedHairColor(0);
    setSelectedSkinColor(0);
    setSelectedEyeColor(0);
    setSelectedBeardColor(null);
    setCreatorColorSelections({});
  }, [gender, lookGender]);
  useEffect(() => {
    if (
      pendingProfileImportId != null &&
      (pendingProfileImportId !== profileAppearanceAppliedCharacterId ||
        pendingProfileImportId !== String(characterForLook?.id))
    )
      return;
    if (pendingProfileImportId != null) setPendingProfileImportId(null);
    const hash = new URLSearchParams({ gender: String(lookGender) });
    if (careerOverride && careerOverride !== characterForLook?.career)
      hash.set('career', careerOverride);
    if (customCharacter) hash.set('identity', 'custom');
    if (hidden.length) hash.set('hidden', hidden.join(','));
    for (const [slot, point] of Object.entries(trophyPlacements)) {
      hash.set(
        `trophy_${slot}`,
        `${point.itemId}:${point.location}:${point.index}`,
      );
    }
    if (heraldryOverride != null) hash.set('heraldry', heraldryOverride);
    if (selectedHead) hash.set('head', selectedHead);
    if (selectedHair) hash.set('hair', selectedHair);
    if (selectedFacialDetail) hash.set('detail', selectedFacialDetail);
    if (selectedBeard) hash.set('beard', selectedBeard);
    if (selectedHairColor) hash.set('hairColor', String(selectedHairColor));
    if (selectedSkinColor) hash.set('skinColor', String(selectedSkinColor));
    if (selectedEyeColor) hash.set('eyeColor', String(selectedEyeColor));
    if (selectedBeardColor != null)
      hash.set('beardColor', String(selectedBeardColor));
    for (const [group, option] of Object.entries(appearanceSelections))
      hash.set(`trait_${group}`, String(option));
    for (const [feature, option] of Object.entries(creatorColorSelections))
      hash.set(`creatorColor_${feature}`, String(option));
    if (stance !== 'un') hash.set('stance', stance);
    if (animation !== 'cor_ready') hash.set('animation', animation);
    if (speed !== 1) hash.set('speed', String(speed));
    if (backdrop !== 'dark') hash.set('backdrop', backdrop);
    for (const [slot, selection] of Object.entries(manualDyeSelections)) {
      if (selection.primary != null)
        hash.set(`dye_primary_${slot}`, String(selection.primary));
      if (selection.secondary != null)
        hash.set(`dye_secondary_${slot}`, String(selection.secondary));
    }
    if (rotate) hash.set('rotate', '1');
    if (!animate) hash.set('animate', '0');
    for (const [slot, item] of Object.entries(overrides))
      hash.set(`item_${slot}`, item.id);
    for (const [slot, item] of Object.entries(appearanceOverrides))
      hash.set(`appearance_${slot}`, item?.id ?? '0');
    window.history.replaceState(
      null,
      '',
      `${window.location.pathname}${window.location.search}#gearpreview=${hash}`,
    );
  }, [
    animate,
    animation,
    appearanceOverrides,
    appearanceSelections,
    creatorColorSelections,
    backdrop,
    careerOverride,
    customCharacter,
    characterForLook?.career,
    characterForLook?.id,
    lookGender,
    pendingProfileImportId,
    profileAppearanceAppliedCharacterId,
    hidden,
    heraldryOverride,
    trophyPlacements,
    manualDyeSelections,
    overrides,
    rotate,
    selectedBeard,
    selectedFacialDetail,
    selectedHair,
    selectedHead,
    selectedHairColor,
    selectedSkinColor,
    selectedEyeColor,
    selectedBeardColor,
    speed,
    stance,
  ]);
  const preloadGearPreviewModels = (
    members: Array<{ item: GearItem; slot: EquipSlot }>,
  ) => {
    const urls: string[] = [];
    for (const { item, slot } of members) {
      if (item.modelId == null) continue;
      if (heldSlots.includes(slot)) {
        const held = heldModels?.models[item.modelId];
        if (held?.nifName) urls.push(equipmentUrl(held.nifName));
        continue;
      }
      if (!figures || !lookSkeleton) continue;
      const part = wornPart(
        figures,
        item.modelId,
        lookSkeleton,
        careerAssetId[previewCareer],
      );
      if (part) urls.push(figurePartUrl(part.part, part.body));
    }
    return modelPreloadRef.current?.([...new Set(urls)]) ?? Promise.resolve();
  };
  useEffect(() => {
    let active = true;
    const character = data?.character;
    if (
      careerWasChanged.current ||
      !character ||
      initialLoadoutCharacterId.current === character.id ||
      !figures ||
      !lookBody ||
      (restoredIds.length > 0 && !restoredItems.data)
    )
      return;
    const sequence = initialLoadoutSequence.current;
    const restoredItemNodes = restoredItems.data?.items.nodes ?? [];
    const next: Record<string, GearItem> = {};
    for (const slot of previewSlots) {
      const itemId = initialHash.get(`item_${slot}`);
      if (itemId === '0') {
        next[slot] = {
          id: '0',
          name: 'Empty',
          iconUrl: emptySlotIcon(slot),
          rarity: '',
          description: '',
          modelId: null,
          slot,
          careerRestriction: [],
          raceRestriction: [],
        };
        continue;
      }
      const item = restoredItemNodes.find(
        (candidate) => candidate.id === itemId,
      );
      if (
        item &&
        isGearItemCompatible(
          item,
          slot,
          previewCareer,
          lookRace,
          lookBody,
          figures,
          heldModels,
          true,
        )
      )
        next[slot] = item;
    }
    const appearances: Record<string, GearItem | null> = {};
    for (const slot of previewSlots) {
      const itemId = initialHash.get(`appearance_${slot}`);
      if (itemId === '0') {
        appearances[slot] = null;
        continue;
      }
      if (itemId) {
        const item = restoredItemNodes.find(
          (candidate) => candidate.id === itemId,
        );
        if (
          item &&
          isGearItemCompatible(
            item,
            slot,
            previewCareer,
            lookRace,
            lookBody,
            figures,
            heldModels,
          )
        )
          appearances[slot] = item;
        continue;
      }
      const imported = careerOverride
        ? undefined
        : character.items.find((entry) => entry.equipSlot === slot)
            ?.alternateAppearance;
      if (imported) appearances[slot] = imported;
    }
    const appearanceAndEquipmentModels = [
      ...Object.entries(next).map(([slot, item]) => ({
        item,
        slot: slot as EquipSlot,
      })),
      ...Object.entries(appearances).flatMap(([slot, item]) =>
        item ? [{ item, slot: slot as EquipSlot }] : [],
      ),
    ];
    const applyRestoredLoadout = () => {
      if (!active || sequence !== initialLoadoutSequence.current) return;
      initialLoadoutCharacterId.current = character.id;
      startTransition(() => {
        setOverrides(next);
        setAppearanceOverrides(appearances);
      });
    };
    void preloadGearPreviewModels(appearanceAndEquipmentModels).then(
      applyRestoredLoadout,
      applyRestoredLoadout,
    );
    return () => {
      active = false;
    };
  }, [
    careerOverride,
    data?.character,
    figures,
    heldModels,
    initialHash,
    lookBody,
    lookRace,
    previewCareer,
    restoredIds.length,
    restoredItems.data,
  ]);
  useEffect(() => {
    // Wait for this route's profile before normalizing shared selections.
    // The provisional Knight art can load before the profile's actual career.
    if (
      !careerOverride &&
      (characterForLook?.id !== String(id) ||
        profileAppearanceAppliedCharacterId !== String(id))
    )
      return;
    if (headPart && selectedHead !== headPart) setSelectedHead(headPart);
    if (hairChoice && hairChoice.parts.length === 0 && selectedHair !== 'none')
      setSelectedHair('none');
    else if (hairPart && selectedHair !== hairPart) setSelectedHair(hairPart);
    if (beardChoice && String(beardChoice.value) !== selectedBeard)
      setSelectedBeard(String(beardChoice.value));
  }, [
    beardChoice,
    hairChoice,
    hairPart,
    headPart,
    careerOverride,
    characterForLook?.id,
    id,
    profileAppearanceAppliedCharacterId,
    selectedBeard,
    selectedHair,
    selectedHead,
  ]);
  const markAppearancePartUnavailable = (part: string, body: string) => {
    const key = `${part}@${body}`;
    setUnavailableAppearancePartKeys((current) =>
      current.has(key) ? current : new Set(current).add(key),
    );
  };
  useEffect(() => {
    // Keep a shared animation selection intact while the stance catalogue is still loading.
    // Before `animSet` resolves, the computed animation falls back to `__model__`; persisting
    // that transient value here would replace the hash-selected pose with the ready default.
    if (!animSet || animation === '__model__') return;
    if (selectedAnimation !== animation) setSelectedAnimation(animation);
  }, [animSet, animation, selectedAnimation]);
  const armorCatalogRequest = useRef<{ career: Career; id: number } | null>(
    null,
  );
  const armorCatalogRequestSequence = useRef(0);
  const loadCareerArmorSetCatalog = async (career: Career) => {
    if (
      (armorCatalogCareer === career && weaponCatalogCareer === career) ||
      armorCatalogRequest.current?.career === career
    )
      return;
    const requestId = ++armorCatalogRequestSequence.current;
    armorCatalogRequest.current = { career, id: requestId };
    const isCurrent = () => armorCatalogRequest.current?.id === requestId;
    try {
      if (
        clientArmourIndex?.schemaVersion !== 1 ||
        !clientArmourIndex.sourceRevision
      )
        throw new Error(
          'The authorized Old World Armory index is missing or unsupported',
        );
      const indexedCareer = clientArmourIndex.careers[career];
      if (!indexedCareer || !Array.isArray(indexedCareer.sets))
        throw new Error(`No authorized armor index exists for ${career}`);
      const cacheKey = `gear-preview:career-set-catalog:v7:${clientArmourIndex.sourceRevision}:${career}`;
      let unresolvedArmourCandidateIds: string[] = [];
      let unresolvedArmourSets: IndexedArmourCatalog['unresolvedMemberIds'] =
        [];
      let incompatibleArmourSets: IndexedArmourCatalog['incompatibleSets'] = [];
      let sourceSnapshot: CareerCatalogueSnapshot | undefined;
      let snapshotResponse: Response | undefined;
      try {
        snapshotResponse = await fetch(
          `/gear-preview/catalogues/v1/${career}.json`,
          { cache: 'force-cache' },
        );
      } catch {
        /* A temporarily unavailable snapshot falls back to the existing live catalogue path. */
      }
      const ids = [
        ...new Set(indexedCareer.sets.flatMap((set) => set.itemIds)),
      ];
      if (
        snapshotResponse?.ok &&
        snapshotResponse.headers
          .get('content-type')
          ?.toLowerCase()
          .includes('application/json')
      ) {
        try {
          const snapshotPayload: unknown = await snapshotResponse.json();
          if (
            isCareerCatalogueSnapshot(
              snapshotPayload,
              career,
              clientArmourIndex.sourceRevision,
              ids,
            )
          )
            sourceSnapshot = snapshotPayload;
        } catch {
          /* Malformed, invalid, or incomplete snapshots fall back to the live catalogue path. */
        }
      }
      try {
        const cached = sessionStorage.getItem(cacheKey);
        if (cached) {
          const parsed = JSON.parse(cached) as {
            armor?: GearSetCatalogItem[];
            weapons?: GearSetCatalogItem[];
            unresolvedArmourCandidateIds?: string[];
            unresolvedMemberIds?: IndexedArmourCatalog['unresolvedMemberIds'];
            incompatibleArmourSets?: IndexedArmourCatalog['incompatibleSets'];
          };
          if (
            !sourceSnapshot &&
            Array.isArray(parsed.armor) &&
            Array.isArray(parsed.weapons) &&
            [...parsed.armor, ...parsed.weapons].every(
              (item) =>
                typeof item.id === 'string' &&
                (item.itemSet == null || typeof item.itemSet.id === 'string'),
            )
          ) {
            unresolvedArmourCandidateIds =
              parsed.unresolvedArmourCandidateIds ?? [];
            unresolvedArmourSets = parsed.unresolvedMemberIds ?? [];
            incompatibleArmourSets = parsed.incompatibleArmourSets ?? [];
            setArmourCatalogueNotice(
              armourCatalogueNote(
                unresolvedArmourCandidateIds,
                unresolvedArmourSets,
                incompatibleArmourSets,
              ),
            );
            setArmorCatalogItems(parsed.armor);
            setWeaponCatalogItems(parsed.weapons);
            setArmorCatalogCareer(career);
            setWeaponCatalogCareer(career);
            setArmorCatalogState(
              parsed.armor.some((item) => item.itemSet?.id) ? 'ready' : 'empty',
            );
            setWeaponCatalogState(parsed.weapons.length ? 'ready' : 'empty');
            const hasArmourSets = parsed.armor.some((item) => item.itemSet?.id);
            setEquipmentMessage(
              hasArmourSets
                ? ''
                : `No armor sets are available for ${careerLabels[career] ?? career}. You can still equip items manually.`,
            );
            return;
          }
        }
      } catch {
        /* Ignore unavailable or stale session storage and fetch the current career catalog. */
      }
      setArmorCatalogCareer('');
      setArmorCatalogItems([]);
      setWeaponCatalogCareer('');
      setWeaponCatalogItems([]);
      setArmorCatalogState('loading');
      setWeaponCatalogState('loading');
      setArmourCatalogueNotice('');
      setEquipmentMessage(
        `Loading armor and weapon sets usable by ${careerLabels[career] ?? career}…`,
      );
      const loadArmourCatalogFromIndex = async (
        snapshot?: CareerCatalogueSnapshot,
      ) => {
        if (!figures || !heldModels)
          throw new Error('Character compatibility data is unavailable');
        if (indexedCareer.sets.some((set) => !Array.isArray(set.itemIds)))
          throw new Error('Authorized armor index contains an invalid set');
        if (!ids.length)
          throw new Error('Authorized armor index contains no item IDs');
        const rows: GearSetCatalogItem[] = [];
        const unresolvedIds = new Set<string>();
        if (snapshot) {
          const snapshotById = new Map(
            snapshot.indexedArmourCandidateRows.map((item) => [item.id, item]),
          );
          for (const itemId of ids) {
            const item = snapshotById.get(itemId);
            if (item) rows.push(item);
            else unresolvedIds.add(itemId);
          }
        } else {
          for (let offset = 0; offset < ids.length; offset += 50) {
            const batch = ids.slice(offset, offset + 50);
            const result = await apollo.query<GearClientArmourItemsData>({
              query: CLIENT_ARMOR_CATALOG_ITEMS,
              variables: { ids: batch, first: 50 },
              fetchPolicy: 'network-only',
            });
            if (!isCurrent()) return null;
            if (!result.data)
              throw new Error('Authorized armor item query returned no data');
            const returned = new Map(
              result.data.items.nodes.map((item) => [item.id, item]),
            );
            for (const itemId of batch)
              if (!returned.has(itemId)) unresolvedIds.add(itemId);
            rows.push(...returned.values());
          }
        }
        const returnedIds = new Set(rows.map((item) => item.id));
        const queriedIds = new Set(ids);
        const relatedMemberIds = [
          ...new Set(
            rows.flatMap(
              (item) => item.itemSet?.items.map((member) => member.id) ?? [],
            ),
          ),
        ].filter(
          (memberId) => !returnedIds.has(memberId) && !queriedIds.has(memberId),
        );
        if (snapshot) {
          const relatedIds = new Set(relatedMemberIds);
          rows.push(
            ...snapshot.indexedArmourRelatedMemberRows.filter((item) =>
              relatedIds.has(item.id),
            ),
          );
        } else {
          for (let offset = 0; offset < relatedMemberIds.length; offset += 50) {
            const batch = relatedMemberIds.slice(offset, offset + 50);
            const result = await apollo.query<GearClientArmourItemsData>({
              query: CLIENT_ARMOR_CATALOG_ITEMS,
              variables: { ids: batch, first: 50 },
              fetchPolicy: 'network-only',
            });
            if (!isCurrent()) return null;
            if (!result.data)
              throw new Error(
                'Related equipment member query returned no data',
              );
            const returned = new Map(
              result.data.items.nodes.map((item) => [item.id, item]),
            );
            rows.push(...returned.values());
          }
        }
        const byId = new Map(rows.map((item) => [item.id, item]));
        const apiSets = new Map<
          string,
          {
            name: string;
            missingIds: Set<string>;
            incompatibleIds: Set<string>;
          }
        >();
        for (const item of rows) {
          if (!item.itemSet) continue;
          const apiSet = apiSets.get(item.itemSet.id) ?? {
            name: item.itemSet.name,
            missingIds: new Set<string>(),
            incompatibleIds: new Set<string>(),
          };
          for (const member of item.itemSet.items) {
            const memberItem = byId.get(member.id);
            if (!memberItem) {
              apiSet.missingIds.add(member.id);
              continue;
            }
            if (!armorSlots.includes(memberItem.slot)) continue;
            if (
              !isGearItemCompatible(
                memberItem as GearItem,
                memberItem.slot,
                career,
                lookRace,
                lookBody,
                figures,
                heldModels,
                true,
              )
            ) {
              apiSet.incompatibleIds.add(member.id);
            }
          }
          apiSets.set(item.itemSet.id, apiSet);
        }
        const incompleteSets = [...apiSets.entries()]
          .filter(([, set]) => set.missingIds.size > 0)
          .map(([setId, set]) => ({
            id: setId,
            name: set.name,
            itemIds: [...set.missingIds],
          }));
        const incompatibleSets = [...apiSets.entries()]
          .filter(([, set]) => set.incompatibleIds.size > 0)
          .map(([setId, set]) => ({
            id: setId,
            name: set.name,
            itemIds: [...set.incompatibleIds],
          }));
        const omittedSetIds = new Set(
          [...incompleteSets, ...incompatibleSets].map((set) => set.id),
        );
        return {
          rows: rows.filter(
            (item) => !item.itemSet || !omittedSetIds.has(item.itemSet.id),
          ),
          unresolvedCandidateIds: [...unresolvedIds],
          unresolvedMemberIds: incompleteSets,
          incompatibleSets,
        } satisfies IndexedArmourCatalog;
      };
      const loadWeaponSlotCatalog = async (
        snapshot?: CareerCatalogueSnapshot,
      ) => {
        if (snapshot) return snapshot.weapons;
        const targetSlots = [...heldSlots, EquipSlot.EitherHand];
        const rows: GearSetCatalogItem[] = [];
        let cursor: string | null = null;
        const requestWeaponPage = (after: string | null) =>
          apollo.query<GearWeaponCatalogData>({
            query: CAREER_WEAPON_CATALOG,
            variables: {
              slots: targetSlots,
              career,
              first: 50,
              after,
            },
            fetchPolicy: 'network-only',
          });
        let hasNextPage = true;
        let pages = 0;
        while (hasNextPage && pages++ < 100) {
          const page = await requestWeaponPage(cursor);
          if (!isCurrent()) return null;
          if (!page.data)
            throw new Error('Weapon catalogue request returned no data');
          rows.push(...page.data.items.nodes);
          hasNextPage = page.data.items.pageInfo.hasNextPage;
          cursor = page.data.items.pageInfo.endCursor;
          if (hasNextPage && !cursor)
            throw new Error('Weapon catalogue pagination returned no cursor');
        }
        if (hasNextPage)
          throw new Error('Weapon catalogue pagination did not finish');
        return rows;
      };
      const [armorResult, weaponResult] = await Promise.allSettled([
        loadArmourCatalogFromIndex(sourceSnapshot),
        loadWeaponSlotCatalog(sourceSnapshot),
      ]);
      if (!isCurrent()) return;
      const armorCatalog =
        armorResult.status === 'fulfilled' ? armorResult.value : null;
      const armorRows = armorCatalog?.rows ?? null;
      const weaponRows =
        weaponResult.status === 'fulfilled' ? weaponResult.value : null;
      if (armorCatalog) {
        unresolvedArmourCandidateIds = armorCatalog.unresolvedCandidateIds;
        unresolvedArmourSets = armorCatalog.unresolvedMemberIds;
        incompatibleArmourSets = armorCatalog.incompatibleSets;
        setArmourCatalogueNotice(
          armourCatalogueNote(
            unresolvedArmourCandidateIds,
            unresolvedArmourSets,
            incompatibleArmourSets,
          ),
        );
        setArmorCatalogItems(armorCatalog.rows);
        setArmorCatalogCareer(career);
        const hasSets = armorCatalog.rows.some((item) => item.itemSet?.id);
        setArmorCatalogState(hasSets ? 'ready' : 'empty');
      } else {
        setArmorCatalogItems([]);
        setArmorCatalogCareer('');
        setArmorCatalogState('error');
      }
      if (weaponRows) {
        setWeaponCatalogItems(weaponRows);
        setWeaponCatalogCareer(career);
        setWeaponCatalogState(weaponRows.length ? 'ready' : 'empty');
      } else {
        setWeaponCatalogItems([]);
        setWeaponCatalogCareer('');
        setWeaponCatalogState('error');
      }
      if (armorRows && weaponRows) {
        try {
          sessionStorage.setItem(
            cacheKey,
            JSON.stringify({
              armor: armorRows,
              weapons: weaponRows,
              unresolvedArmourCandidateIds,
              unresolvedMemberIds: unresolvedArmourSets,
              incompatibleArmourSets,
            }),
          );
        } catch {
          /* Session caching is optional. */
        }
      }
      const careerLabel = careerLabels[career] ?? career;
      setEquipmentMessage(
        !armorRows
          ? `Armor sets could not be loaded for ${careerLabel}. You can still equip items manually.`
          : armorRows.some((item) => item.itemSet?.id)
            ? ''
            : `No armor sets are available for ${careerLabel}. You can still equip items manually.`,
      );
    } catch {
      if (isCurrent()) {
        setArmorCatalogState('error');
        setWeaponCatalogState('error');
        setEquipmentMessage(
          `Could not load equipment set catalogues for ${careerLabels[career] ?? career}. Try changing career or refreshing.`,
        );
      }
    } finally {
      if (isCurrent()) armorCatalogRequest.current = null;
    }
  };
  useEffect(() => {
    if (
      !npcIndex ||
      !figures ||
      !heldModels ||
      (!clientArmourIndex && !clientArmourIndexError)
    )
      return;
    void loadCareerArmorSetCatalog(previewCareer);
    if (
      !armorPieceItemsLookup.called ||
      armorPieceItemsLookup.variables?.career !== previewCareer ||
      armorPieceItemsLookup.variables?.slot !== selectedArmorPieceSlot
    )
      void findArmorPieceItems({
        variables: {
          slot: selectedArmorPieceSlot,
          career: previewCareer,
          first: 50,
        },
      });
  }, [
    previewCareer,
    selectedArmorPieceSlot,
    npcIndex,
    figures,
    heldModels,
    clientArmourIndex,
    clientArmourIndexError,
    armorPieceItemsLookup.called,
    armorPieceItemsLookup.variables?.career,
    armorPieceItemsLookup.variables?.slot,
    findArmorPieceItems,
  ]);
  useEffect(() => {
    if (
      careerOverride ||
      equipmentSelectionCleared ||
      armorCatalogCareer !== previewCareer ||
      selectedArmorSet
    )
      return;
    const counts = new Map<string, number>();
    for (const entry of characterForLook?.items ?? [])
      if (armorSlots.includes(entry.equipSlot) && entry.item.itemSet?.id)
        counts.set(
          entry.item.itemSet.id,
          (counts.get(entry.item.itemSet.id) ?? 0) + 1,
        );
    const best = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
    if (best) setSelectedArmorSet(best[0]);
  }, [
    armorCatalogCareer,
    careerOverride,
    characterForLook?.items,
    equipmentSelectionCleared,
    previewCareer,
    selectedArmorSet,
  ]);
  useEffect(() => {
    if (
      careerOverride ||
      equipmentSelectionCleared ||
      weaponCatalogCareer !== previewCareer ||
      selectedWeaponSet
    )
      return;
    const counts = new Map<string, number>();
    for (const entry of characterForLook?.items ?? [])
      if (heldSlots.includes(entry.equipSlot) && entry.item.itemSet?.id)
        counts.set(
          entry.item.itemSet.id,
          (counts.get(entry.item.itemSet.id) ?? 0) + 1,
        );
    const best = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
    if (best) setSelectedWeaponSet(best[0]);
  }, [
    careerOverride,
    characterForLook?.items,
    equipmentSelectionCleared,
    previewCareer,
    selectedWeaponSet,
    weaponCatalogCareer,
  ]);

  const sameLookSourceSeeds: SameLookSourceSeed[] =
    sameLookCatalog?.career === previewCareer
      ? [...armorSlots, ...heldSlots].flatMap((equipSlot) => {
          if (hidden.includes(equipSlot)) return [];
          const equipped =
            overrides[equipSlot] ??
            (!careerOverride
              ? characterForLook?.items.find(
                  (entry) => entry.equipSlot === equipSlot,
                )?.item
              : undefined);
          if (!equipped || equipped.id === '0' || equipped.modelId == null)
            return [];
          const appearance = appearanceOverrides[equipSlot] ?? undefined;
          const visualItem =
            appearance?.modelId != null ? appearance : equipped;
          const searchSlots =
            equipSlot === EquipSlot.MainHand
              ? ['MAIN_HAND', 'EITHER_HAND']
              : equipSlot === EquipSlot.OffHand
                ? ['OFF_HAND', 'EITHER_HAND']
                : [equipSlot];
          const match = findSameLookMatch(
            sameLookCatalog.groups,
            searchSlots,
            visualItem.id,
            visualItem.modelId!,
          );
          const localModelIds = match.itemIds.length
            ? []
            : [...armorCatalogItems, ...weaponCatalogItems]
                .filter(
                  (candidate) =>
                    candidate.modelId === visualItem.modelId &&
                    slotsAcceptedFor(equipSlot).includes(candidate.slot),
                )
                .map((candidate) => Number(candidate.id));
          const itemIds = [...new Set([...match.itemIds, ...localModelIds])];
          return [
            {
              equipSlot,
              item: equipped,
              appearance,
              visualItem,
              match: { ...match, itemIds },
            },
          ];
        })
      : [];
  const sameLookRequestIds = [
    ...new Set(sameLookSourceSeeds.flatMap((source) => source.match.itemIds)),
  ];
  const sameLookRequestKey = sameLookRequestIds.join(',');
  useEffect(() => {
    if (
      !sameLookOpen ||
      !sameLookRequested ||
      sameLookCatalog?.career !== previewCareer
    )
      return;
    let active = true;
    const requestSequence = ++sameLookRequestSequence.current;
    setSameLookItems([]);
    setSameLookItemsError(false);
    if (!sameLookRequestIds.length) {
      setSameLookItemsLoading(false);
      return () => {
        active = false;
      };
    }
    setSameLookItemsLoading(true);
    const batches = Array.from(
      { length: Math.ceil(sameLookRequestIds.length / 50) },
      (_, index) => sameLookRequestIds.slice(index * 50, (index + 1) * 50),
    );
    void (async () => {
      const loaded: GearItem[] = [];
      let hadErrors = false;
      for (let index = 0; index < batches.length; index += 4) {
        const results = await Promise.all(
          batches.slice(index, index + 4).map(async (ids) => {
            try {
              const result = await apollo.query<GearItemSearchData>({
                query: GET_GEAR_ITEMS,
                variables: { ids: ids.map(String), first: 50 },
                fetchPolicy: 'network-only',
              });
              return result.data?.items.nodes ?? [];
            } catch {
              hadErrors = true;
              return [];
            }
          }),
        );
        loaded.push(...results.flat());
      }
      if (!active || requestSequence !== sameLookRequestSequence.current)
        return;
      setSameLookItems([
        ...new Map(loaded.map((item) => [item.id, item])).values(),
      ]);
      setSameLookItemsError(hadErrors);
      setSameLookItemsLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [
    apollo,
    sameLookCatalog,
    sameLookOpen,
    sameLookRequested,
    previewCareer,
    sameLookRequestKey,
  ]);

  if (loading) return <progress className="progress" />;
  if (error) return <ErrorMessage name={error.name} message={error.message} />;
  const character = data?.character;
  if (character == null)
    return <ErrorMessage customText="Character not found" />;
  if (npcError || figuresError || heldModelsError)
    return (
      <ErrorMessage customText="Could not load the character model assets" />
    );
  if (!npcIndex || !figures || !heldModels)
    return <progress className="progress" />;

  const careerItems = (searchItems.data?.items.nodes ?? []).filter((item) =>
    isGearItemCompatible(
      item,
      selectedSlot,
      previewCareer,
      lookRace,
      lookBody,
      figures,
      heldModels,
    ),
  );

  const body = lookBody;
  const modelId = body == null ? undefined : availableNpcId;
  const catalogOptions = (rows: GearSetCatalogItem[], allowed: EquipSlot[]) => {
    const byId = new Map(rows.map((item) => [item.id, item]));
    const sourceNamesByApiSet = new Map<string, Set<string>>();
    for (const sourceSet of clientArmourIndex?.careers[previewCareer]?.sets ??
      []) {
      for (const itemId of sourceSet.itemIds) {
        const apiSetId = byId.get(itemId)?.itemSet?.id;
        if (!apiSetId) continue;
        const names = sourceNamesByApiSet.get(apiSetId) ?? new Set<string>();
        names.add(sourceSet.name);
        sourceNamesByApiSet.set(apiSetId, names);
      }
    }
    const sets = new Map<string, CompatibleGearSet>();
    for (const row of rows) {
      const entry = row.itemSet;
      if (!entry) continue;
      const sourceNames = [...(sourceNamesByApiSet.get(entry.id) ?? [])];
      const labels = [entry.name, ...sourceNames].filter(
        (name, index, all) => all.indexOf(name) === index,
      );
      const set = sets.get(entry.id) ?? {
        id: entry.id,
        name: entry.name,
        level: entry.level,
        items: [],
        aliases: [entry.id],
        labels,
        displayName: armourSetDisplayLabel([entry.name]),
        membershipIds: [
          ...new Set(entry.items.map((member) => member.id)),
        ].sort(),
      };
      for (const member of entry.items) {
        const item = byId.get(member.id);
        if (!item) continue;
        const candidates =
          item.slot === EquipSlot.EitherHand
            ? [EquipSlot.MainHand, EquipSlot.OffHand]
            : [item.slot];
        const target = candidates.find(
          (slot) =>
            allowed.includes(slot) &&
            isGearItemCompatible(
              item as GearItem,
              slot,
              previewCareer,
              lookRace,
              lookBody,
              figures,
              heldModels,
              true,
            ),
        );
        if (
          target &&
          !set.items.some(
            (existing) =>
              existing.item.id === item.id && existing.slot === target,
          )
        )
          set.items.push({ item: item as GearItem, slot: target });
      }
      sets.set(entry.id, set);
    }
    const ordered = [...sets.values()]
      .filter((set) => set.items.length > 0)
      .sort(
        (a, b) =>
          gearProgressionLevel(a) - gearProgressionLevel(b) ||
          a.level - b.level ||
          a.name.localeCompare(b.name),
      );
    return dedupeSetsByMembership(
      ordered.map((set) => ({
        ...set,
        aliases: [set.id],
        displayName: armourSetDisplayLabel([set.name]),
      })),
    );
  };
  const weaponOptionsFromCatalog = (
    rows: GearSetCatalogItem[],
  ): CompatibleGearSet[] => {
    const compatible = (item: GearSetCatalogItem, slot: EquipSlot) =>
      isGearItemCompatible(
        item as GearItem,
        slot,
        previewCareer,
        lookRace,
        lookBody,
        figures,
        heldModels,
      );
    const kindOf = (item: GearSetCatalogItem | undefined) =>
      item?.modelId == null
        ? 0
        : (heldModels.models[item.modelId]?.animMatrixId ?? 0);
    const specs = loadoutSpecs(Number(careerAssetId[previewCareer]) || 0);
    const itemMatchesKind = (
      item: GearSetCatalogItem,
      kind: ReturnType<typeof loadoutSpecs>[number]['main'],
      slot: EquipSlot,
    ) =>
      kind.types.includes(item.type as ItemType) &&
      kind.slots.includes(item.slot) &&
      compatible(item, slot) &&
      heldItemMatchesWeaponKind(
        heldItemMetadata?.[item.id],
        Number(careerAssetId[previewCareer]),
        item.slot,
        kind.slots,
        kind.twoHanded,
      ) &&
      item.modelId != null &&
      Boolean(heldModels.models[item.modelId]?.nifName);
    const options: CompatibleGearSet[] = [];
    const push = (
      spec: ReturnType<typeof loadoutSpecs>[number],
      main: GearSetCatalogItem,
      off?: GearSetCatalogItem,
    ) => {
      const mainSlot = spec.ranged
        ? EquipSlot.RangedWeapon
        : EquipSlot.MainHand;
      const slots: CompatibleGearSet['items'] = [
        { item: main as GearItem, slot: mainSlot },
      ];
      if (off) slots.push({ item: off as GearItem, slot: EquipSlot.OffHand });
      const kind = spec.ranged
        ? 'ranged'
        : spec.main.twoHanded
          ? 'two-handed'
          : spec.off
            ? 'one-handed'
            : 'melee';
      const name = weaponSetDisplayLabel(kind, main.name, off?.name);
      options.push({
        id: `weapon-config:${spec.key}:${main.id}:${off?.id ?? 'none'}`,
        name,
        level: main.levelRequirement ?? main.itemLevel ?? 0,
        items: slots,
      });
    };
    const seenVisualConfigs = new Set<string>();
    for (const spec of specs) {
      const mainSlot = spec.ranged
        ? EquipSlot.RangedWeapon
        : EquipSlot.MainHand;
      const mains = rows.filter((item) =>
        itemMatchesKind(item, spec.main, mainSlot),
      );
      const offs = spec.off
        ? rows.filter((item) =>
            itemMatchesKind(item, spec.off!, EquipSlot.OffHand),
          )
        : [];
      for (const main of mains) {
        let off: GearSetCatalogItem | undefined;
        if (spec.off) {
          const matrixCompatible = offs.filter(
            (candidate) =>
              candidate.id !== main.id &&
              Boolean(
                getWeaponStance(animMatrixCsv, kindOf(main), kindOf(candidate)),
              ),
          );
          const exactFamily = itemNameFamily(main.name);
          const matchingFamily = exactFamily
            ? matrixCompatible.filter(
                (candidate) => itemNameFamily(candidate.name) === exactFamily,
              )
            : [];
          const candidates = matchingFamily.length
            ? matchingFamily
            : matrixCompatible;
          off = candidates.sort(
            (a, b) =>
              Math.abs((a.itemLevel ?? 0) - (main.itemLevel ?? 0)) -
                Math.abs((b.itemLevel ?? 0) - (main.itemLevel ?? 0)) ||
              a.name.localeCompare(b.name),
          )[0];
          if (!off) continue;
        }
        const visualKey = `${mainSlot}:${main.modelId}|${off ? `${EquipSlot.OffHand}:${off.modelId}` : ''}`;
        if (seenVisualConfigs.has(visualKey)) continue;
        seenVisualConfigs.add(visualKey);
        push(spec, main, off);
      }
    }
    const visualConfigs = new Map<string, CompatibleGearSet>();
    for (const option of options.sort(
      (a, b) => a.level - b.level || a.name.localeCompare(b.name),
    )) {
      const signature = option.items
        .map(({ item, slot }) =>
          item.modelId == null ? null : `${slot}:${item.modelId}`,
        )
        .sort((left, right) => (left ?? '').localeCompare(right ?? ''));
      if (signature.some((part) => part == null)) {
        visualConfigs.set(`set:${option.id}`, {
          ...option,
          aliases: [option.id],
          labels: [option.name],
          displayName: option.name,
        });
        continue;
      }
      const key = signature.join('|');
      const existing = visualConfigs.get(key);
      if (!existing) {
        visualConfigs.set(key, {
          ...option,
          aliases: [option.id],
          labels: [option.name],
          displayName: option.name,
        });
        continue;
      }
      existing.aliases?.push(option.id);
      if (!existing.labels?.includes(option.name))
        existing.labels?.push(option.name);
      existing.displayName = existing.labels?.join(' / ') ?? existing.name;
    }
    return [...visualConfigs.values()];
  };
  const armorSetOptions =
    armorCatalogCareer === previewCareer
      ? catalogOptions(armorCatalogItems, armorSlots)
      : [];
  const orderGearSetOptions = (sets: CompatibleGearSet[]) =>
    [...sets].sort(
      (a, b) =>
        GEAR_PROGRESSION_TIERS.findIndex(
          (tier) => tier.key === gearProgressionTier(a),
        ) -
          GEAR_PROGRESSION_TIERS.findIndex(
            (tier) => tier.key === gearProgressionTier(b),
          ) ||
        gearProgressionLevel(a) - gearProgressionLevel(b) ||
        (a.displayName ?? a.name).localeCompare(b.displayName ?? b.name),
    );
  const cachedWeaponConfiguration = weaponConfigurationCache.current;
  const catalogWeaponOptions =
    weaponCatalogCareer !== previewCareer
      ? []
      : cachedWeaponConfiguration &&
          cachedWeaponConfiguration.career === previewCareer &&
          cachedWeaponConfiguration.rows === weaponCatalogItems &&
          cachedWeaponConfiguration.race === lookRace &&
          cachedWeaponConfiguration.body === lookBody &&
          cachedWeaponConfiguration.figures === figures &&
          cachedWeaponConfiguration.heldModels === heldModels &&
          cachedWeaponConfiguration.animationMatrix === animMatrixCsv &&
          cachedWeaponConfiguration.heldItemMetadata === heldItemMetadata
        ? cachedWeaponConfiguration.options
        : weaponOptionsFromCatalog(weaponCatalogItems);
  if (
    weaponCatalogCareer === previewCareer &&
    weaponConfigurationCache.current?.options !== catalogWeaponOptions
  ) {
    weaponConfigurationCache.current = {
      career: previewCareer,
      rows: weaponCatalogItems,
      race: lookRace,
      body: lookBody,
      figures,
      heldModels,
      animationMatrix: animMatrixCsv,
      heldItemMetadata,
      options: catalogWeaponOptions,
    };
  }
  const weaponSetOptions =
    weaponPresetCareer === previewCareer
      ? [
          ...weaponPresetOptions,
          ...catalogWeaponOptions.filter(
            (option) =>
              !weaponPresetOptions.some((preset) => preset.id === option.id),
          ),
        ]
      : catalogWeaponOptions;
  const orderedArmorSetOptions = orderGearSetOptions(armorSetOptions);
  const orderedWeaponSetOptions = orderGearSetOptions(weaponSetOptions);
  const groupGearSetOptions = (sets: CompatibleGearSet[]) =>
    GEAR_PROGRESSION_TIERS.map((tier) => ({
      ...tier,
      sets: sets
        .filter((set) => gearProgressionTier(set) === tier.key)
        .sort(
          (a, b) =>
            gearProgressionLevel(a) - gearProgressionLevel(b) ||
            (a.displayName ?? a.name).localeCompare(b.displayName ?? b.name),
        ),
    })).filter((tier) => tier.sets.length > 0);
  const armorSetGroups = groupGearSetOptions(orderedArmorSetOptions);
  const weaponSetGroups = groupGearSetOptions(orderedWeaponSetOptions);
  const preloadAppearanceParts = (parts: readonly string[]) => {
    if (!lookBody || !figures) return Promise.resolve();
    const urls = [
      ...new Set(
        parts
          .filter(
            (part) =>
              figures.parts[part]?.includes(lookBody) &&
              !unavailableAppearancePartKeys.has(`${part}@${lookBody}`),
          )
          .map((part) => figurePartUrl(part, lookBody)),
      ),
    ];
    return modelPreloadRef.current?.(urls) ?? Promise.resolve();
  };
  const commitAppearanceAfterPreload = (
    parts: readonly string[],
    update: () => void,
  ) => {
    if (characterForLook) setCustomCharacter(true);
    const sequence = ++appearanceUpdateSequence.current;
    void preloadAppearanceParts(parts).then(
      () => {
        if (sequence === appearanceUpdateSequence.current)
          startTransition(update);
      },
      () => {
        if (sequence === appearanceUpdateSequence.current)
          startTransition(update);
      },
    );
  };
  const updateEquipmentOverride = (slot: EquipSlot, item?: GearItem) => {
    const ready =
      item?.id !== '0' && item
        ? preloadGearPreviewModels([{ item, slot }])
        : Promise.resolve();
    void ready.then(() =>
      startTransition(() => {
        setOverrides((current) => {
          const next = { ...current };
          if (item) next[slot] = item;
          else delete next[slot];
          return next;
        });
        setAppearanceOverrides((current) => ({
          ...current,
          [slot]: null,
        }));
      }),
    );
  };
  const applyGearSet = async (
    set: CompatibleGearSet,
    replaceSlots: EquipSlot[] = [],
    canApply: () => boolean = () => true,
    assetsReady?: Promise<void>,
  ) => {
    const pieces = new Map<EquipSlot, GearItem>();
    for (const { item, slot } of set.items)
      if (!pieces.has(slot)) pieces.set(slot, item);
    const emptySlots = Object.fromEntries(
      replaceSlots.map((slot) => [
        slot,
        {
          id: '0',
          name: 'Empty',
          iconUrl: emptySlotIcon(slot),
          rarity: '',
          description: '',
          modelId: null,
          slot,
          careerRestriction: [],
          raceRestriction: [],
        } satisfies GearItem,
      ]),
    );
    await (assetsReady ?? preloadGearPreviewModels(set.items));
    if (!canApply()) return;
    initialLoadoutSequence.current += 1;
    initialLoadoutCharacterId.current = characterForLook?.id ?? null;
    startTransition(() => {
      setOverrides((current) => ({
        ...current,
        ...emptySlots,
        ...Object.fromEntries(pieces),
      }));
      if (replaceSlots.every((slot) => heldSlots.includes(slot))) {
        setAppearanceOverrides((current) => ({
          ...current,
          ...Object.fromEntries(
            [...replaceSlots, ...pieces.keys()].map((slot) => [slot, null]),
          ),
        }));
      } else {
        setAppearanceOverrides({});
        setImportedAppearancesCleared(true);
      }
      setHidden((current) =>
        current.filter((slot) => !replaceSlots.includes(slot)),
      );
      if ([...pieces.keys()].some((slot) => heldSlots.includes(slot)))
        setSelectedStance('');
    });
  };
  const applyCatalogSet = async (
    set: CompatibleGearSet,
    replaceSlots: EquipSlot[],
    kind: 'armor' | 'weapon',
  ) => {
    const selectionSequence =
      kind === 'weapon' ? weaponSelectionSequence : equipmentSetApplySequence;
    const applySequence = ++selectionSequence.current;
    const careerSequence = careerChangeSequence.current;
    const isCurrent = () =>
      applySequence === selectionSequence.current &&
      careerSequence === careerChangeSequence.current;
    try {
      const expected = [
        ...new Map(
          set.items.map((member) => [member.item.id, member]),
        ).values(),
      ];
      if (!expected.length || expected.length > 50)
        throw new Error(
          'The selected set has an invalid number of item details',
        );
      const gearAssetsReady = preloadGearPreviewModels(set.items);
      const ids = expected.map(({ item }) => item.id);
      const result = await apollo.query<GearItemSearchData>({
        query: GET_GEAR_ITEMS,
        variables: { ids, first: 50 },
        fetchPolicy: 'network-only',
      });
      if (!isCurrent()) return;
      if (!result.data)
        throw new Error('The item detail request returned no data');
      const details = new Map(
        result.data.items.nodes.map((item) => [item.id, item]),
      );
      if (
        details.size !== expected.length ||
        expected.some(({ item }) => !details.has(item.id))
      ) {
        throw new Error('One or more item details are missing');
      }
      const hydrated: CompatibleGearSet = { ...set, items: [] };
      for (const member of expected) {
        const full = details.get(member.item.id);
        if (
          !full ||
          !isGearItemCompatible(
            full,
            member.slot,
            previewCareer,
            lookRace,
            lookBody,
            figures,
            heldModels,
            true,
          )
        ) {
          throw new Error(
            `Item ${member.item.id} failed career/slot compatibility after hydration`,
          );
        }
        hydrated.items.push({ item: full, slot: member.slot });
      }
      if (hydrated.items.length !== expected.length)
        throw new Error('The hydrated set is incomplete');
      await applyGearSet(hydrated, replaceSlots, isCurrent, gearAssetsReady);
      if (!isCurrent()) return;
      setEquipmentSelectionCleared(false);
      if (kind === 'armor') setSelectedArmorSet(set.id);
      else setSelectedWeaponSet(set.id);
      const missingArmorModels =
        kind === 'armor'
          ? hydrated.items.filter(
              ({ item, slot }) =>
                !hasArmorPreviewModel(
                  item,
                  slot,
                  previewCareer,
                  lookBody,
                  figures,
                ),
            ).length
          : 0;
      const modelNote = missingArmorModels
        ? ` ${missingArmorModels} item${missingArmorModels === 1 ? '' : 's'} has no compatible preview model in the public asset library; its icon and item details are retained.`
        : '';
      const replacementNote =
        kind === 'armor'
          ? 'other armor slots cleared'
          : replaceSlots.includes(EquipSlot.RangedWeapon)
            ? 'melee weapons preserved'
            : 'ranged weapon preserved';
      setEquipmentMessage(
        `Loaded ${set.name} (${hydrated.items.length} compatible pieces; ${replacementNote}).${modelNote}`,
      );
    } catch {
      if (isCurrent())
        setEquipmentMessage(
          `Could not load ${set.name}; current equipment was kept. Try again.`,
        );
    }
  };
  const selectArmorSet = (set: CompatibleGearSet) => {
    void applyCatalogSet(set, armorSlots, 'armor');
  };
  const selectWeaponSet = (set: CompatibleGearSet) => {
    const rangedOnly =
      set.items.length > 0 &&
      set.items.every(({ slot }) => slot === EquipSlot.RangedWeapon);
    void applyCatalogSet(
      set,
      rangedOnly
        ? [EquipSlot.RangedWeapon]
        : [EquipSlot.MainHand, EquipSlot.OffHand],
      'weapon',
    );
  };
  const loadSovereignSet = async (
    targetCareer: Career,
    sequence = ++careerChangeSequence.current,
    targetGender = gender,
  ) => {
    // A fast career change can make Apollo abort this lazy query when the next
    // career starts its own catalogue request. Treat that cancellation as a
    // stale result instead of leaking an unhandled rejection into the page.
    const result = await findArmorSets({
      variables: {
        query: 'Sovereign',
        career: targetCareer,
        first: 50,
      },
    }).catch(() => undefined);
    if (!result) return false;
    if (sequence !== careerChangeSequence.current) return false;
    if (!result.data) return false;
    const targetRace = careerRace[targetCareer] ?? 2;
    const targetBodies = Object.entries(figures.bodies).filter(
      ([, candidate]) => candidate.race === targetRace,
    );
    const targetArtBody = appearanceCatalog?.arts.find(
      (art) =>
        art.career === targetCareer &&
        (art.gender === targetGender || art.gender === 0),
    )?.body;
    const targetBody =
      careerBodyByGender[targetCareer]?.[targetGender] ??
      targetArtBody ??
      targetBodies.find(
        ([, candidate]) => candidate.gender === targetGender,
      )?.[0] ??
      targetBodies.find(([, candidate]) => candidate.gender === 1)?.[0] ??
      targetBodies[0]?.[0];
    const setCandidates = new Map<
      string,
      NonNullable<
        GearSetMembershipSearchData['items']['nodes'][number]['itemSet']
      >
    >();
    for (const hit of result.data.items.nodes) {
      const set = hit.itemSet;
      if (set && set.items.length >= 5 && !setCandidates.has(set.id))
        setCandidates.set(set.id, set);
    }
    const candidate =
      [...setCandidates.values()].find((set) => /sovereign/i.test(set.name)) ??
      [...setCandidates.values()][0];
    if (!candidate) {
      setEquipmentMessage(
        `No compatible Sovereign armor set was returned for ${careerLabels[targetCareer] ?? targetCareer}.`,
      );
      return false;
    }
    const memberIds = [...new Set(candidate.items.map((item) => item.id))];
    if (!memberIds.length || memberIds.length > 50) return false;
    const detailResult = await apollo
      .query<GearItemSearchData>({
        query: GET_GEAR_ITEMS,
        variables: { ids: memberIds, first: memberIds.length },
        fetchPolicy: 'network-only',
      })
      .catch(() => undefined);
    if (!detailResult?.data || sequence !== careerChangeSequence.current)
      return false;
    const details = new Map(
      detailResult.data.items.nodes.map((item) => [item.id, item]),
    );
    if (memberIds.some((memberId) => !details.has(memberId))) return false;
    const items: CompatibleGearSet['items'] = [];
    for (const memberId of memberIds) {
      const item = details.get(memberId);
      if (!item) continue;
      const slots =
        item.slot === EquipSlot.EitherHand
          ? [EquipSlot.MainHand, EquipSlot.OffHand]
          : [item.slot];
      const slot = slots.find(
        (candidateSlot) =>
          armorSlots.includes(candidateSlot) &&
          isGearItemCompatible(
            item,
            candidateSlot,
            targetCareer,
            targetRace,
            targetBody,
            figures,
            heldModels,
            true,
          ),
      );
      if (slot) items.push({ item, slot });
    }
    const set: CompatibleGearSet = {
      id: candidate.id,
      name: candidate.name,
      level: candidate.level,
      items,
    };
    if (set.items.length < 5) return false;
    await applyGearSet(
      set,
      armorSlots,
      () => sequence === careerChangeSequence.current,
    );
    if (sequence !== careerChangeSequence.current) return false;
    setSelectedArmorSet(set.id);
    setEquipmentMessage(
      `Loaded ${set.name} (${set.items.length} compatible pieces).`,
    );
    return true;
  };
  const loadBesiegerWeapons = async (
    targetCareer: Career,
    targetGender: number,
    sequence: number,
    applyToPreview = true,
  ) => {
    // This loader owns only the Besieger presets. The shared weaponCatalogState
    // belongs to the full career catalogue loader below; changing preset
    // readiness here can strand a same-career selector when previewCareer does
    // not change and its full catalogue therefore does not reload.
    const authoritativeMetadata =
      heldItemMetadata ??
      (await heldItemMetadataRequest.current?.catch(() => undefined));
    if (sequence !== careerChangeSequence.current) return false;
    if (!authoritativeMetadata) {
      setWeaponPresetCareer(targetCareer);
      setWeaponPresetOptions([]);
      return false;
    }
    let items: GearItem[];
    const cacheKey = `gear-preview:besieger-weapons:v1:${targetCareer}`;
    try {
      let cached: GearItem[] | undefined;
      try {
        const value = sessionStorage.getItem(cacheKey);
        if (value) cached = JSON.parse(value) as GearItem[];
      } catch {
        /* Fall back to the source catalogue if session storage is unavailable. */
      }
      if (
        Array.isArray(cached) &&
        cached.length &&
        cached.every(
          (item) =>
            typeof item.id === 'string' && typeof item.name === 'string',
        )
      )
        items = cached;
      else {
        const result = await findBesiegerWeapons({
          variables: {
            slots: [...heldSlots, EquipSlot.EitherHand],
            career: targetCareer,
            first: 50,
          },
        });
        if (!result.data)
          throw new Error('The weapon catalogue returned no data');
        items = result.data.items.nodes;
        try {
          sessionStorage.setItem(cacheKey, JSON.stringify(items));
        } catch {
          /* Session caching is optional. */
        }
      }
    } catch {
      return false;
    }
    if (sequence !== careerChangeSequence.current) return false;
    const targetRace = careerRace[targetCareer] ?? 2;
    const targetBodies = Object.entries(figures.bodies).filter(
      ([, candidate]) => candidate.race === targetRace,
    );
    const targetArtBody = appearanceCatalog?.arts.find(
      (art) =>
        art.career === targetCareer &&
        (art.gender === targetGender || art.gender === 0),
    )?.body;
    const targetBody =
      careerBodyByGender[targetCareer]?.[targetGender] ??
      targetArtBody ??
      targetBodies.find(
        ([, candidate]) => candidate.gender === targetGender,
      )?.[0] ??
      targetBodies.find(([, candidate]) => candidate.gender === 1)?.[0] ??
      targetBodies[0]?.[0];
    items = items.filter((item) =>
      heldSlots.some((slot) =>
        isGearItemCompatible(
          item,
          slot,
          targetCareer,
          targetRace,
          targetBody,
          figures,
          heldModels,
        ),
      ),
    );
    const careerLineId = Number(careerAssetId[targetCareer]) || 0;
    const matchesHeldMetadata = (
      item: GearItem,
      slots: readonly EquipSlot[],
      twoHanded?: boolean,
    ) =>
      heldItemMatchesWeaponKind(
        authoritativeMetadata[item.id],
        careerLineId,
        item.slot,
        slots,
        twoHanded,
      );
    const mainCandidates = items.filter((item) =>
      matchesHeldMetadata(
        item,
        [EquipSlot.MainHand, EquipSlot.EitherHand],
        false,
      ),
    );
    const twoHandedCandidates = items.filter((item) =>
      matchesHeldMetadata(
        item,
        [EquipSlot.MainHand, EquipSlot.EitherHand],
        true,
      ),
    );
    const offCandidates = items.filter((item) =>
      matchesHeldMetadata(
        item,
        [EquipSlot.OffHand, EquipSlot.EitherHand],
        false,
      ),
    );
    const kindOf = (item: GearItem | undefined) =>
      item?.modelId == null
        ? 0
        : (heldModels.models[item.modelId]?.animMatrixId ?? 0);
    const pairs = mainCandidates.flatMap((main) =>
      offCandidates
        .filter(
          (off) =>
            off.id !== main.id &&
            getWeaponStance(animMatrixCsv, kindOf(main), kindOf(off)) != null &&
            getWeaponStance(animMatrixCsv, kindOf(main), kindOf(off)) !== 'un',
        )
        .map((off) => ({ main, off })),
    );
    const shieldRank = (item: GearItem) =>
      item.modelId != null && heldModels.models[item.modelId]?.shield ? 1 : 0;
    pairs.sort((a, b) => shieldRank(b.off) - shieldRank(a.off));
    const ranged = items.find((item) =>
      matchesHeldMetadata(item, [EquipSlot.RangedWeapon]),
    );
    const configs: CompatibleGearSet[] = [];
    const seen = new Set<string>();
    for (const pair of pairs) {
      const configId = `besieger-${targetCareer}-${pair.main.id}-${pair.off.id}`;
      if (seen.has(configId)) continue;
      seen.add(configId);
      const mainLabel = pair.main.name
        .replace(/^Besieger(?:'s)?\s*/i, '')
        .trim();
      const offLabel = pair.off.name.replace(/^Besieger(?:'s)?\s*/i, '').trim();
      configs.push({
        id: configId,
        name: `Besieger · 1h ${mainLabel} + ${offLabel}`,
        level: 0,
        items: [
          { item: pair.main, slot: EquipSlot.MainHand },
          { item: pair.off, slot: EquipSlot.OffHand },
          ...(ranged ? [{ item: ranged, slot: EquipSlot.RangedWeapon }] : []),
        ],
      });
    }
    for (const main of twoHandedCandidates) {
      const configId = `besieger-${targetCareer}-${main.id}`;
      if (seen.has(configId)) continue;
      seen.add(configId);
      const mainLabel = main.name.replace(/^Besieger(?:'s)?\s*/i, '').trim();
      configs.push({
        id: configId,
        name: `Besieger · 2h ${mainLabel}`,
        level: 0,
        items: [
          { item: main, slot: EquipSlot.MainHand },
          ...(ranged ? [{ item: ranged, slot: EquipSlot.RangedWeapon }] : []),
        ],
      });
    }
    const fallbackMain = pairs[0]?.main ?? mainCandidates[0];
    if (!configs.length && fallbackMain)
      configs.push({
        id: `besieger-${targetCareer}-${fallbackMain.id}`,
        name: `Besieger · ${fallbackMain.name}`,
        level: 0,
        items: [
          { item: fallbackMain, slot: EquipSlot.MainHand },
          ...(ranged ? [{ item: ranged, slot: EquipSlot.RangedWeapon }] : []),
        ],
      });
    if (!configs.length) {
      if (sequence === careerChangeSequence.current) {
        setWeaponPresetCareer(targetCareer);
        setWeaponPresetOptions([]);
      }
      setEquipmentMessage(
        `No compatible Besieger weapons were returned for ${careerLabels[targetCareer] ?? targetCareer}.`,
      );
      return false;
    }
    setWeaponPresetCareer(targetCareer);
    setWeaponPresetOptions(configs);
    const selected = configs[0];
    if (applyToPreview && sequence === careerChangeSequence.current) {
      await applyGearSet(
        selected,
        heldSlots,
        () => sequence === careerChangeSequence.current,
      );
      if (sequence !== careerChangeSequence.current) return false;
      setSelectedWeaponSet(selected.id);
      setEquipmentMessage(
        `Loaded the compatible Besieger weapon configuration (${selected.items.length} weapons).`,
      );
    }
    return true;
  };
  const resetCreatorAppearanceForModelChange = () => {
    setSelectedHead('');
    setSelectedHair('');
    setSelectedFacialDetail('');
    setSelectedBeard('');
    setAppearanceSelections({});
    setSelectedHairColor(0);
    setSelectedSkinColor(0);
    setSelectedEyeColor(0);
    setSelectedBeardColor(null);
    setCreatorColorSelections({});
    setUnavailableAppearancePartKeys(new Set());
  };
  const changeGender = (targetGender: number) => {
    if (targetGender === lookGender) return;
    genderManuallyChanged.current = true;
    if (characterForLook) setCustomCharacter(true);
    // Invalidate any appearance FigurePart preload started for the old body.
    appearanceUpdateSequence.current += 1;
    startTransition(() => {
      setGender(targetGender);
      resetCreatorAppearanceForModelChange();
    });
  };
  const changeCareer = async (nextCareer: Career) => {
    const samePreviewCareer = nextCareer === previewCareer;
    const sequence = ++careerChangeSequence.current;
    appearanceUpdateSequence.current += 1;
    careerWasChanged.current = true;
    if (characterForLook) setCustomCharacter(true);
    importedAppearanceCharacterId.current = characterForLook?.id ?? null;
    const targetGender = defaultGenderForCareer(nextCareer);
    startTransition(() => {
      setCareerOverride(nextCareer);
      setEquipmentSelectionCleared(false);
      setGender(targetGender);
      setOverrides({});
      setAppearanceOverrides({});
      setHidden([]);
      setManualDyeSelections({});
      resetCreatorAppearanceForModelChange();
      setSelectedStance('');
      setSelectedAnimation('');
      setSelectedArmorSet('');
      setSelectedWeaponSet('');
      if (!samePreviewCareer) {
        setArmorCatalogCareer('');
        setArmorCatalogItems([]);
        setWeaponCatalogCareer('');
        setWeaponCatalogItems([]);
        setWeaponPresetCareer('');
        setWeaponPresetOptions([]);
        setArmorCatalogState('idle');
        setWeaponCatalogState('loading');
      }
    });
    setEquipmentMessage('Loading this career’s Sovereign set…');
    // These independent career defaults used to be fetched in sequence, leaving
    // the generic preview unarmed until both network round-trips had completed.
    const [armourLoaded, weaponsLoaded] = await Promise.all([
      loadSovereignSet(nextCareer, sequence, targetGender),
      loadBesiegerWeapons(nextCareer, targetGender, sequence),
    ]);
    if (sequence !== careerChangeSequence.current) return;
    setEquipmentMessage(
      armourLoaded && weaponsLoaded
        ? 'Loaded the compatible Sovereign armor and Besieger weapon configuration.'
        : armourLoaded
          ? 'Loaded Sovereign armor; no compatible Besieger weapon configuration was returned.'
          : weaponsLoaded
            ? 'Loaded Besieger weapons; no compatible Sovereign armor set was returned.'
            : `No compatible Sovereign armor or Besieger weapons were returned for ${careerLabels[nextCareer] ?? nextCareer}.`,
    );
    setCameraFitVersion((version) => version + 1);
  };
  const restoreOriginalCharacter = () => {
    careerChangeSequence.current += 1;
    appearanceUpdateSequence.current += 1;
    initialLoadoutSequence.current += 1;
    initialLoadoutCharacterId.current = characterForLook?.id ?? null;
    importedAppearanceCharacterId.current = null;
    restoreProfileAppearance.current = true;
    setProfileAppearanceRestoreVersion((version) => version + 1);
    setCustomCharacter(false);
    genderManuallyChanged.current = false;
    setProfileGenderReady(true);
    setProfileAppearanceAppliedCharacterId(null);
    setPendingProfileImportId(null);
    careerWasChanged.current = true;
    const importedAppearances = Object.fromEntries(
      (characterForLook?.items ?? []).flatMap((entry) =>
        entry.alternateAppearance
          ? [[entry.equipSlot, entry.alternateAppearance]]
          : [],
      ),
    );
    setCareerOverride('');
    setGender(profileGenderIndex(characterForLook?.gender) ?? initialGender);
    setOverrides({});
    setAppearanceOverrides(importedAppearances);
    setImportedAppearancesCleared(false);
    setHeraldryOverride(null);
    setTrophyPlacements({});
    setSelectedTrophy(undefined);
    setHidden([]);
    setEquipmentSelectionCleared(false);
    setManualDyeSelections({});
    setSelectedHead('');
    setSelectedHair('');
    setSelectedFacialDetail('');
    setSelectedBeard('');
    setAppearanceSelections({});
    setSelectedHairColor(0);
    setSelectedSkinColor(0);
    setSelectedEyeColor(0);
    setSelectedBeardColor(null);
    setCreatorColorSelections({});
    setUnavailableAppearancePartKeys(new Set());
    setSelectedStance('');
    setSelectedAnimation('');
    setSelectedArmorSet('');
    setSelectedWeaponSet('');
    setSearchText('');
    setItemPickerOpen(false);
    setSlotActionsOpen(false);
    setPaperDollMode('equipment');
    setEquipmentMessage(
      'Restored the imported character’s available profile appearance and equipment.',
    );
  };
  const clearWeapons = () => {
    weaponSelectionSequence.current += 1;
    const emptyWeapons = Object.fromEntries(
      heldSlots.map((slot) => [slot, emptyWeaponItem(slot)]),
    );
    setOverrides((current) => ({ ...current, ...emptyWeapons }));
    setAppearanceOverrides((current) => ({
      ...current,
      ...Object.fromEntries(heldSlots.map((slot) => [slot, null])),
    }));
    setHidden((current) => current.filter((slot) => !heldSlots.includes(slot)));
    setSelectedWeaponSet('');
    setSelectedStance('');
    setEquipmentMessage('Cleared all weapon slots.');
  };
  const resetViewSettings = () => {
    setBackdrop('dark');
    setSelectedStance('');
    setSelectedAnimation('');
    setSpeed(1);
    setRotate(false);
    setAnimate(true);
    setViewActionMessage(
      'View settings reset. Equipment and appearance were kept.',
    );
  };
  const toggleStageFullscreen = async () => {
    const stage = stageRef.current;
    if (!stage) return;
    try {
      await (document.fullscreenElement === stage
        ? document.exitFullscreen()
        : stage.requestFullscreen());
      setViewActionMessage('');
    } catch {
      setViewActionMessage('Full Screen is unavailable in this browser.');
    }
  };
  const restoreOriginalWeapons = () => {
    if (!characterForLook || previewCareer !== characterForLook.career) return;
    const originalBySlot = new Map(
      characterForLook.items.map((entry) => [entry.equipSlot, entry]),
    );
    const restoredWeapons = Object.fromEntries(
      heldSlots.map((slot) => [
        slot,
        originalBySlot.get(slot)?.item ?? emptyWeaponItem(slot),
      ]),
    );
    const restoredAppearances = Object.fromEntries(
      heldSlots.map((slot) => [
        slot,
        originalBySlot.get(slot)?.alternateAppearance ?? null,
      ]),
    );
    const sequence = ++weaponSelectionSequence.current;
    const careerSequence = careerChangeSequence.current;
    const assetsReady = preloadGearPreviewModels(
      Object.entries(restoredWeapons).flatMap(([slot, item]) =>
        item.id === '0' ? [] : [{ item, slot: slot as EquipSlot }],
      ),
    );
    const apply = () => {
      if (
        sequence !== weaponSelectionSequence.current ||
        careerSequence !== careerChangeSequence.current
      )
        return;
      setOverrides((current) => ({ ...current, ...restoredWeapons }));
      setAppearanceOverrides((current) => ({
        ...current,
        ...restoredAppearances,
      }));
      setHidden((current) =>
        current.filter((slot) => !heldSlots.includes(slot)),
      );
      setSelectedWeaponSet('');
      setSelectedStance('');
      setEquipmentMessage(
        'Restored the imported character’s original weapons.',
      );
    };
    void assetsReady.then(apply, apply);
  };
  const selectWeaponItem = (slot: EquipSlot, item: GearItem) => {
    const changes = new Map<EquipSlot, GearItem>([[slot, item]]);
    const clears = new Set<EquipSlot>();
    if (
      slot === EquipSlot.MainHand &&
      heldItemMetadata?.[item.id]?.[4] === true
    ) {
      changes.set(EquipSlot.OffHand, emptyWeaponItem(EquipSlot.OffHand));
      clears.add(EquipSlot.OffHand);
    } else if (
      slot === EquipSlot.OffHand &&
      heldItemMetadata?.[
        slots.find((entry) => entry.equipSlot === EquipSlot.MainHand)?.item
          .id ?? ''
      ]?.[4] === true
    ) {
      changes.set(EquipSlot.MainHand, emptyWeaponItem(EquipSlot.MainHand));
      clears.add(EquipSlot.MainHand);
    }
    const sequence = ++weaponSelectionSequence.current;
    const careerSequence = careerChangeSequence.current;
    const changedSlots = [...changes.keys()];
    const ready = preloadGearPreviewModels(
      [...changes.entries()].flatMap(([changedSlot, changedItem]) =>
        changedItem.id === '0'
          ? []
          : [{ item: changedItem, slot: changedSlot }],
      ),
    );
    const apply = () => {
      if (
        sequence !== weaponSelectionSequence.current ||
        careerSequence !== careerChangeSequence.current
      )
        return;
      setOverrides((current) => ({
        ...current,
        ...Object.fromEntries(changes),
      }));
      setAppearanceOverrides((current) => ({
        ...current,
        ...Object.fromEntries(
          changedSlots.map((changedSlot) => [changedSlot, null]),
        ),
      }));
      setHidden((current) =>
        current.filter((hiddenSlot) => !changedSlots.includes(hiddenSlot)),
      );
      setSelectedWeaponSet('');
      setSelectedStance('');
      setEquipmentMessage(
        clears.size
          ? 'Weapon selection updated; the incompatible weapon slot was cleared.'
          : 'Weapon selection updated.',
      );
    };
    void ready.then(apply, apply);
  };
  const loadImportedCharacter = (characterId: string) => {
    if (characterId === String(id)) {
      // The same profile can still have been replaced by a generic career preview.
      // Reload its clean route so the API profile, rather than stale local state/hash,
      // becomes the source of truth again.
      window.location.replace(
        `${window.location.pathname}${window.location.search}`,
      );
      return;
    }
    careerWasChanged.current = false;
    importedAppearanceCharacterId.current = null;
    restoreProfileAppearance.current = true;
    setCustomCharacter(false);
    genderManuallyChanged.current = false;
    setProfileGenderReady(false);
    setProfileAppearanceAppliedCharacterId(null);
    setPendingProfileImportId(characterId);
    careerChangeSequence.current += 1;
    appearanceUpdateSequence.current += 1;
    setCareerOverride('');
    setGender(1);
    setOverrides({});
    setAppearanceOverrides({});
    setImportedAppearancesCleared(false);
    setHidden([]);
    setEquipmentSelectionCleared(false);
    setManualDyeSelections({});
    setSelectedHead('');
    setSelectedHair('');
    setSelectedBeard('');
    setSelectedFacialDetail('');
    setSelectedHairColor(0);
    setSelectedSkinColor(0);
    setSelectedEyeColor(0);
    setSelectedBeardColor(null);
    setCreatorColorSelections({});
    setUnavailableAppearancePartKeys(new Set());
    setSelectedStance('');
    setSelectedAnimation('');
    setSpeed(1);
    setImportName('');
    setImportMessage('');
    setEquipmentMessage('');
    setArmorCatalogCareer('');
    setArmorCatalogItems([]);
    setWeaponCatalogCareer('');
    setWeaponCatalogItems([]);
    setArmorCatalogState('idle');
    setWeaponCatalogState('idle');
    setSelectedArmorSet('');
    setSelectedWeaponSet('');
    setActiveTab('looks');
    setDresserTab('equipment');
    setPaperDollMode('equipment');
    window.history.replaceState(
      null,
      '',
      `${window.location.pathname}${window.location.search}#gearpreview=`,
    );
    const sharedBackdrop =
      backdrop === 'dark' ? '' : `backdrop=${encodeURIComponent(backdrop)}`;
    void navigate(
      `/character/${characterId}/gear-preview#gearpreview=${sharedBackdrop}`,
    );
  };
  const importCharacterByExactName = async () => {
    const name = importName.trim();
    if (!name) return;
    setImportMessage('Searching for an exact character name…');
    try {
      const result = await findCharacters({ variables: { name } });
      // The user must supply the exact name, including case and diacritics. Do not
      // auto-correct a near match or load the wrong character from a search result.
      const exact = (result.data?.characters.nodes ?? []).filter(
        (match) => match.name === name,
      );
      if (exact.length === 1) loadImportedCharacter(exact[0].id);
      else if (exact.length > 1)
        setImportMessage(
          `More than one character is named “${name}”; no character was loaded.`,
        );
      else setImportMessage('No character found with that name.');
    } catch {
      setImportMessage(
        'Character lookup failed; the current preview was left unchanged.',
      );
    }
  };
  const heraldry = prepareHeraldry(character.guildMembership?.guild.heraldry);
  const showHeraldry =
    heraldryOverride == null
      ? character.showCloakHeraldry
      : heraldryOverride === '1';
  const itemsBySlot = new Map(
    character.items.map(({ equipSlot, item }) => [equipSlot, item]),
  );
  const selectedWeaponSetName =
    weaponSetOptions.find(
      (set) =>
        set.id === selectedWeaponSet ||
        set.aliases?.includes(selectedWeaponSet),
    )?.displayName ??
    weaponCatalogItems.find((item) => item.itemSet?.id === selectedWeaponSet)
      ?.itemSet?.name ??
    (selectedWeaponSet.startsWith('besieger-') ? 'Besieger' : undefined);
  const slots = previewSlots.map((equipSlot) => {
    const empty: GearItem = {
      id: '0',
      name: 'Empty',
      iconUrl: emptySlotIcon(equipSlot),
      rarity: '',
      description: '',
      modelId: null,
      slot: equipSlot,
      careerRestriction: [],
      raceRestriction: [],
    };
    const candidate =
      overrides[equipSlot] ??
      (careerOverride ? empty : itemsBySlot.get(equipSlot)) ??
      empty;
    const originalGender = trophySlots.includes(equipSlot)
      ? (profileGenderIndex(character.gender) ?? initialGender)
      : initialGender;
    const changedCharacterModel =
      previewCareer !== character.career || gender !== originalGender;
    const item =
      changedCharacterModel &&
      candidate.id !== '0' &&
      !isGearItemCompatible(
        candidate,
        equipSlot,
        previewCareer,
        lookRace,
        lookBody,
        figures,
        heldModels,
      )
        ? empty
        : candidate;
    return { equipSlot, item };
  });
  const selectedArmorPieceItem =
    slots.find((entry) => entry.equipSlot === selectedArmorPieceSlot)?.item ??
    emptyWeaponItem(selectedArmorPieceSlot);
  const armorPieceLookupMatchesSelection =
    armorPieceItemsLookup.variables?.career === previewCareer &&
    armorPieceItemsLookup.variables?.slot === selectedArmorPieceSlot;
  const armorPieceLookupItems = armorPieceLookupMatchesSelection
    ? (armorPieceItemsLookup.data?.items.nodes ?? [])
    : [];
  const armorPieceLookupLoading =
    !armorPieceLookupMatchesSelection || armorPieceItemsLookup.loading;
  const armorPieceOptions = armorPieceLookupItems.filter((item) =>
    isGearItemCompatible(
      item,
      selectedArmorPieceSlot,
      previewCareer,
      lookRace,
      lookBody,
      figures,
      heldModels,
    ),
  );
  const profileItemForSlot = (equipSlot: EquipSlot, item: GearItem) =>
    careerOverride
      ? undefined
      : character.items.find(
          (entry) => entry.equipSlot === equipSlot && entry.item.id === item.id,
        );
  const trophyHasModel = (trophyModelId: GearItem['modelId']) => {
    if (trophyModelId == null || lookBody == null || trophyIndex?.format !== 1)
      return false;
    const part = itemPart(figures, trophyModelId, careerAssetId[previewCareer]);
    return part != null && trophyIndex.trophies[part]?.[lookBody] != null;
  };
  const placedTrophies = placePreviewTrophies(
    slots.flatMap(({ equipSlot, item }) => {
      if (!trophySlots.includes(equipSlot) || item.id === '0') return [];
      const profileItem = profileItemForSlot(equipSlot, item);
      const override = trophyPlacements[equipSlot];
      return [
        {
          slot: equipSlot,
          point:
            override?.itemId === item.id
              ? override
              : trophyPoint(
                  profileItem?.trophyLocation,
                  profileItem?.trophyLocationIndex,
                ),
          autoPlace: profileItem == null && trophyHasModel(item.modelId),
        },
      ];
    }),
    trophyPoints,
  );
  const careerWeaponSpecs = loadoutSpecs(
    Number(careerAssetId[previewCareer]) || 0,
  );
  const weaponKindsForSlot = (slot: EquipSlot) =>
    careerWeaponSpecs.flatMap((spec) => {
      if (slot === EquipSlot.RangedWeapon)
        return spec.ranged ? [spec.main] : [];
      if (spec.ranged) return [];
      if (slot === EquipSlot.MainHand) return [spec.main];
      return spec.off ? [spec.off] : [];
    });
  const weaponSelectorOptions = (slot: EquipSlot) => {
    const kinds = weaponKindsForSlot(slot);
    const careerLineId = Number(careerAssetId[previewCareer]) || 0;
    if (!kinds.length || !heldItemMetadata || !heldModels) return [];
    const unique = new Map<string, GearItem>();
    for (const item of weaponSelectorItems) {
      if (
        item.modelId == null ||
        !isGearItemCompatible(
          item,
          slot,
          previewCareer,
          lookRace,
          lookBody,
          figures,
          heldModels,
        ) ||
        !heldModels.models[item.modelId]?.nifName
      )
        continue;
      const matchesKind = kinds.some(
        (kind) =>
          kind.types.includes(item.type as ItemType) &&
          kind.slots.includes(item.slot) &&
          heldItemMatchesWeaponKind(
            heldItemMetadata[item.id],
            careerLineId,
            item.slot,
            kind.slots,
            slot === EquipSlot.OffHand ? false : kind.twoHanded,
          ),
      );
      if (matchesKind) unique.set(item.id, item);
    }
    return [...unique.values()].sort((a, b) => a.name.localeCompare(b.name));
  };
  const weaponSlotDisabled = (optionCount: number) =>
    weaponCatalogCareer !== previewCareer ||
    weaponCatalogState !== 'ready' ||
    !heldItemMetadata ||
    heldItemMetadataError ||
    weaponSelectorCareer !== previewCareer ||
    weaponSelectorState !== 'ready' ||
    optionCount === 0;
  const weaponSlotDisabledReason = (slot: EquipSlot, optionCount: number) => {
    const label = slotLabels[slot] ?? slot;
    if (weaponCatalogState !== 'ready')
      return 'Loading the career weapon catalogue.';
    if (heldItemMetadataError)
      return 'Authoritative held-item compatibility data could not be loaded.';
    if (weaponSelectorState === 'error')
      return 'Weapon option details could not be loaded.';
    if (weaponSelectorState !== 'ready')
      return 'Loading eligible weapon options.';
    if (optionCount === 0)
      return `No ${label.toLowerCase()} weapons with a compatible native slot are available to this career.`;
    return undefined;
  };
  const selectedSlotName =
    selectedSlot === EquipSlot.Body
      ? 'Body Armor'
      : (slotLabels[selectedSlot] ?? selectedSlot.replaceAll('_', ' '));
  const itemSearchTitle =
    itemPickerMode === 'appearance'
      ? `Change ${selectedSlotName} Appearance`
      : `Replace ${selectedSlotName}`;
  const itemRarityLabel = (rarity: string) => {
    const fallback = rarity
      .toLowerCase()
      .split('_')
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
    return t(`itemRarity.${rarity}`, { defaultValue: fallback });
  };
  const appliedDyeNamesForSlot = (equipSlot: EquipSlot, item: GearItem) => {
    const profileItem = profileItemForSlot(equipSlot, item);
    const manual = dyeableSlots.has(equipSlot)
      ? manualDyeSelections[equipSlot]
      : undefined;
    const primary =
      manual && Object.hasOwn(manual, 'primary')
        ? manual.primary == null
          ? undefined
          : dyesById.get(manual.primary)?.name
        : profileItem?.primaryDye?.name;
    const secondary =
      manual && Object.hasOwn(manual, 'secondary')
        ? manual.secondary == null
          ? undefined
          : dyesById.get(manual.secondary)?.name
        : profileItem?.secondaryDye?.name;
    return [primary, secondary].filter((name): name is string => Boolean(name));
  };
  const sameLookItemsById = new Map(
    sameLookItems.map((item) => [item.id, item]),
  );
  const sameLookSections = sameLookSourceSeeds.map((source) => {
    const others = [
      ...new Map(
        source.match.itemIds
          .map((itemId) => sameLookItemsById.get(String(itemId)))
          .filter((candidate): candidate is GearItem => Boolean(candidate))
          .filter(
            (candidate) =>
              candidate.id !== source.visualItem.id &&
              slotsAcceptedFor(source.equipSlot).includes(candidate.slot),
          )
          .map((candidate) => [candidate.id, candidate]),
      ).values(),
    ].sort(
      (left, right) =>
        (left.itemLevel ?? 0) - (right.itemLevel ?? 0) ||
        left.name.localeCompare(right.name) ||
        left.id.localeCompare(right.id),
    );
    return { ...source, others };
  });
  const downloadEquipmentList = () => {
    const itemLines = slots.flatMap(({ equipSlot, item }) => {
      if (item.id === '0') return [];
      const appearance = appearanceOverrides[equipSlot] ?? undefined;
      const slotName = equipSlot.toLowerCase().replaceAll('_', ' ');
      const identity = `${item.name} (item ${item.id}${item.modelId == null ? '' : `, model ${item.modelId}`})`;
      const visual =
        appearance && appearance.id !== item.id
          ? `; visual appearance: ${appearance.name} (item ${appearance.id}${appearance.modelId == null ? '' : `, model ${appearance.modelId}`})`
          : '';
      const visibility = hidden.includes(equipSlot)
        ? '; hidden in preview'
        : '';
      return [`${slotName}: ${identity}${visual}${visibility}`];
    });
    const lines = [
      'Return of Reckoning Gear Preview — equipment list',
      `Character: ${character.name}`,
      `Career: ${careerLabels[previewCareer] ?? previewCareer}`,
      '',
      ...(itemLines.length ? itemLines : ['No items equipped.']),
    ];
    const blobUrl = URL.createObjectURL(
      new Blob([lines.join('\r\n')], { type: 'text/plain;charset=utf-8' }),
    );
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = `${
      character.name
        .trim()
        .replace(/[^a-z0-9]+/gi, '-')
        .replace(/^-|-$/g, '') || 'character'
    }-gear-list.txt`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
  };
  const downloadSameLookList = () => {
    const lines = [
      `Same look · ${careerLabels[previewCareer] ?? previewCareer}`,
      ...sameLookSections.flatMap(({ equipSlot, item, appearance, others }) => {
        const title = `${slotLabels[equipSlot] ?? equipSlot} · ${others.length} other ${others.length === 1 ? 'item' : 'items'} with this look`;
        const current = `${appearance && appearance.id !== item.id ? `Appearance: ${appearance.name} · ` : ''}Worn: ${item.name} (item ${item.id})`;
        const related = others.map(
          (other) =>
            `${other.name} · ${other.itemSet?.name ?? 'Uncategorized'} · item ${other.id} · https://killboard.returnofreckoning.com/item/${other.id}`,
        );
        return ['', title, current, ...related];
      }),
    ];
    const blobUrl = URL.createObjectURL(
      new Blob([`${lines.join('\r\n')}\r\n`], {
        type: 'text/plain;charset=utf-8',
      }),
    );
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = `ror-same-look-${previewCareer.toLowerCase()}-${Date.now()}.txt`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
  };
  const selectedDyeItem = slots.find(
    ({ equipSlot }) => equipSlot === selectedDyeSlot,
  )?.item;
  const canDyeSelectedSlot =
    dyeableSlots.has(selectedDyeSlot) && selectedDyeItem?.id !== '0';
  const selectedDyeProfile = selectedDyeItem
    ? profileItemForSlot(selectedDyeSlot, selectedDyeItem)
    : undefined;
  const selectedPreviewDyes = canDyeSelectedSlot
    ? manualDyeSelections[selectedDyeSlot]
    : undefined;
  const dyeChannelLabel = (
    previewId: number | null | undefined,
    equipped: GearDye | null | undefined,
    base: GearDye | null | undefined,
  ) => {
    const preview = previewId == null ? undefined : dyesById.get(previewId);
    if (preview) return `Preview · ${preview.name}`;
    if (equipped) return `Equipped · ${equipped.name}`;
    return base ? `Item default · ${base.name}` : 'Keep current';
  };
  const selectedSlotItem = slots.find(
    ({ equipSlot }) => equipSlot === selectedSlot,
  )?.item;
  const selectedSlotProfileItem = selectedSlotItem
    ? profileItemForSlot(selectedSlot, selectedSlotItem)
    : undefined;
  const selectedSlotAppearance = Object.hasOwn(
    appearanceOverrides,
    selectedSlot,
  )
    ? (appearanceOverrides[selectedSlot] ?? undefined)
    : importedAppearancesCleared
      ? undefined
      : selectedSlotProfileItem?.alternateAppearance;
  const worn = slots.flatMap(({ equipSlot, item }) => {
    const visualItem = appearanceOverrides[equipSlot] ?? item;
    return item.id === '0' ||
      visualItem.modelId == null ||
      !visibleSlots.has(equipSlot) ||
      hidden.includes(equipSlot)
      ? []
      : [
          {
            modelId: visualItem.modelId,
            slot: appearanceSlotByEquipSlot[equipSlot] ?? 99,
            equipSlot,
          },
        ];
  });
  const wartoolHeldItems = worn.flatMap((item) => {
    if (!heldSlots.includes(item.equipSlot)) return [];
    const model = heldModels?.models[item.modelId];
    if (!model) return [];
    const slot =
      item.equipSlot === EquipSlot.MainHand
        ? 0
        : item.equipSlot === EquipSlot.OffHand
          ? 1
          : 2;
    // Keep a stable hand target while the source motion is playing. The client changes
    // attachment at its draw/holster event, so stance changes must not pre-stow this Root.
    const bone = heldBoneFor(model, item.equipSlot, rangedDrawn, false);
    const stowBone = heldBoneFor(model, item.equipSlot, rangedDrawn, true);
    return bone && stowBone
      ? [
          {
            model: model.nifName,
            bone,
            stowBone,
            slot,
            initiallyStowed: weaponIsStowed(item.equipSlot, rangedDrawn),
          },
        ]
      : [];
  });
  const characterPreparation: PreparedCharacterRender | undefined =
    completeAppearanceData &&
    completeDyeData &&
    completeFigleafStrings &&
    figures &&
    lookBody
      ? prepareCharacterRender({
          identity: {
            characterId: id,
            characterName: character.name,
            career: previewCareer,
            careerId: careerAssetId[previewCareer],
            artId: appearanceArt?.artId,
            race: lookRace,
            sex: lookGender,
            body: lookBody,
            modelId: modelId ? Number(modelId) : undefined,
            playerBaseBody: wartoolPlayerBaseBody,
            playerBaseAnimationSet: wartoolPlayerBaseBody
              ? animationSetId
              : undefined,
          },
          orderedTraits: Array.from({ length: 15 }, (_, index) =>
            typeof selectedTraitValues[index] === 'number'
              ? selectedTraitValues[index]
              : 0,
          ),
          artGroups: (appearanceArt?.groups ?? []).map((group) => ({
            index: group.index,
            options: group.options.map((option) => ({
              value: option.value,
              parts: option.parts,
            })),
          })),
          partLocations: figurePartLocationsCatalog?.parts ?? {},
          figurePartVariants: figurePartVariantCatalog?.parts ?? {},
          appliedFigureDyes: {
            ...creatorAppearanceDyes,
            ...selectedSkinDyes,
            ...selectedBeardDyes,
            ...(hairPart && selectedHairDyes
              ? { [hairPart]: selectedHairDyes }
              : {}),
          },
          equipment: slots.map(({ equipSlot, item }) => {
            const profileItem = profileItemForSlot(equipSlot, item);
            const appearanceItem = Object.hasOwn(appearanceOverrides, equipSlot)
              ? appearanceOverrides[equipSlot]
              : importedAppearancesCleared
                ? undefined
                : profileItem?.alternateAppearance;
            const visualItem = appearanceOverrides[equipSlot] ?? item;
            const point = placedTrophies.get(equipSlot);
            return {
              slot: equipSlot,
              itemId: item.id,
              modelId: item.modelId,
              alternateAppearanceId: appearanceItem?.id ?? null,
              alternateAppearanceModelId: visualItem.modelId,
              dyes: equipmentDyes[equipSlot],
              visible:
                item.id !== '0' &&
                (visibleSlots.has(equipSlot) ||
                  trophySlots.includes(equipSlot)) &&
                !hidden.includes(equipSlot),
              trophyLocation: point?.location ?? null,
              trophyLocationIndex: point?.index ?? null,
            };
          }),
          heraldry,
          visibility: {
            showHelm: !hidden.includes(EquipSlot.Helm),
            showCloak: !hidden.includes(EquipSlot.Back),
            showCloakHeraldry: showHeraldry && !hidden.includes(EquipSlot.Back),
          },
          appearance: completeAppearanceData,
          dyes: completeDyeData,
          strings: completeFigleafStrings,
          figures,
          npcIndex,
          heldItems: wartoolHeldItems,
          heldMotionRows:
            heldMotionIndex?.schema ===
            'emissaryx/gear-preview/held-motion-events/1'
              ? heldMotionRowsForWeaponPose(
                  heldMotionIndex.rows,
                  rangedDrawn,
                  mainHandKind,
                )
              : noHeldMotionRows,
          weaponScale: heldWeaponScale,
          motion: motionAsset.motion ?? null,
          speed: animate ? speed : 0,
          rotate,
        })
      : undefined;
  const itemsEquipped = slots.flatMap(({ equipSlot, item }) => {
    if (item.id === '0') return [];
    const original = character.items.find(
      (entry) => entry.equipSlot === equipSlot && entry.item.id === item.id,
    );
    return [{ equipSlot, item, talismans: original?.talismans ?? [] }];
  }) as unknown as EquippedCharacterItemFragment[];
  const appearanceForSlot = (equipSlot: EquipSlot, item: GearItem) => {
    const profileItem = profileItemForSlot(equipSlot, item);
    return Object.hasOwn(appearanceOverrides, equipSlot)
      ? (appearanceOverrides[equipSlot] ?? undefined)
      : importedAppearancesCleared
        ? undefined
        : (profileItem?.alternateAppearance ?? undefined);
  };
  const renderGearSlot = (equipSlot: EquipSlot, item: GearItem) => {
    const appearanceItem = appearanceForSlot(equipSlot, item);
    const appearanceMode = paperDollMode === 'appearance';
    const trophySlot = trophySlots.includes(equipSlot);
    const slotAppearanceMode = appearanceMode;
    const customizable =
      !trophySlot &&
      appearanceCustomizableSlots.has(equipSlot) &&
      item.id !== '0';
    const displayItem = slotAppearanceMode
      ? customizable && appearanceItem
        ? appearanceItem
        : {
            ...item,
            id: '0',
            name: 'Empty',
            iconUrl: emptySlotIcon(equipSlot),
            rarity: '',
            description: '',
            modelId: null,
          }
      : item;
    const muted = slotAppearanceMode && !customizable;
    const available = isGearItemCompatible(
      displayItem,
      equipSlot,
      previewCareer,
      lookRace,
      lookBody,
      figures,
      heldModels,
    );
    const unavailable =
      displayItem.id !== '0' &&
      (trophySlot
        ? trophyIndex?.format === 1 && !trophyHasModel(displayItem.modelId)
        : displayItem.modelId != null && !available);
    const canPosition = trophySlot && !appearanceMode && item.id !== '0';
    const showTrophyControls =
      canPosition &&
      (selectedTrophy === equipSlot ||
        (hoveredTrophy === equipSlot && dismissedTrophy !== equipSlot));
    const currentTrophyPoint = placedTrophies.get(equipSlot);
    const occupiedTrophyPoints = new Set(
      [...placedTrophies].flatMap(([slot, point]) =>
        slot !== equipSlot ? [trophyPointKey(point)] : [],
      ),
    );
    const trophyTargets =
      showTrophyControls &&
      !hidden.includes(equipSlot) &&
      trophyHasModel(item.modelId)
        ? trophyPoints.filter(
            (point) =>
              !occupiedTrophyPoints.has(trophyPointKey(point)) &&
              (currentTrophyPoint == null ||
                trophyPointKey(point) !== trophyPointKey(currentTrophyPoint)),
          )
        : [];
    const moveTrophy = (direction: -1 | 1) => {
      const point = nextTrophyPoint(
        trophyTargets,
        currentTrophyPoint,
        direction,
      );
      if (!point) return;
      setTrophyPlacements((current) => ({
        ...current,
        [equipSlot]: { ...point, itemId: item.id },
      }));
    };
    const active =
      (itemPickerOpen || slotActionsOpen) && selectedSlot === equipSlot;
    const label = slotLabels[equipSlot] ?? equipSlot.replaceAll('_', ' ');
    const dyeNames =
      slotAppearanceMode || item.id === '0'
        ? []
        : appliedDyeNamesForSlot(equipSlot, item);
    const visibilitySlotLabel =
      equipSlot === EquipSlot.Helm
        ? 'Helm'
        : equipSlot === EquipSlot.Back
          ? 'Back'
          : undefined;
    const visibilityAction = visibilitySlotLabel
      ? `${hidden.includes(equipSlot) ? 'Show' : 'Hide'} ${visibilitySlotLabel}`
      : undefined;
    return (
      <div
        className={`gear-preview__slot ${equipSlot === EquipSlot.Back ? 'gear-preview__slot--back' : ''} ${active ? 'is-selected' : ''} ${hidden.includes(equipSlot) ? 'is-gear-hidden' : ''} ${unavailable ? 'is-unavailable' : ''} ${muted ? 'is-appearance-muted' : ''}`}
        key={equipSlot}
        data-trophy-slot={canPosition ? equipSlot : undefined}
        onMouseEnter={
          canPosition ? () => setHoveredTrophy(equipSlot) : undefined
        }
        onMouseLeave={
          canPosition
            ? () => {
                setHoveredTrophy(undefined);
                setDismissedTrophy(undefined);
              }
            : undefined
        }
      >
        <Tippy
          duration={0}
          placement="auto"
          appendTo={() => document.body}
          maxWidth="none"
          theme="gear-preview-item"
          arrow={false}
          content={
            displayItem.id === '0' ? null : (
              <CharacterItemPopup
                item={displayItem as unknown as ItemListEntryFragment}
                talismans={
                  slotAppearanceMode
                    ? []
                    : (itemsEquipped.find(
                        (entry) => entry.equipSlot === equipSlot,
                      )?.talismans ?? [])
                }
                itemsEquipped={itemsEquipped}
                appliedDyeNames={dyeNames}
                alternateAppearance={
                  !slotAppearanceMode && appearanceItem?.id !== item.id
                    ? appearanceItem
                    : null
                }
                appearanceOnly={slotAppearanceMode}
                popupClassName="popup gear-preview__item-tooltip"
              />
            )
          }
        >
          <button
            className="gear-preview__slot-select"
            type="button"
            onClick={(event) => {
              if (canPosition) {
                closeSlotPopover();
                const toggledOff = selectedTrophy === equipSlot;
                setSelectedTrophy(toggledOff ? undefined : equipSlot);
                setDismissedTrophy(toggledOff ? equipSlot : undefined);
              } else {
                openSlotPopover(
                  event.currentTarget,
                  equipSlot,
                  item,
                  slotAppearanceMode,
                );
              }
            }}
            onContextMenu={
              canPosition
                ? (event) => {
                    event.preventDefault();
                    openSlotPopover(
                      event.currentTarget,
                      equipSlot,
                      item,
                      slotAppearanceMode,
                    );
                  }
                : undefined
            }
            aria-label={`${label}: ${slotAppearanceMode ? (displayItem.id === '0' ? 'No alternate appearance' : displayItem.name) : item.name}. ${!slotAppearanceMode && appearanceItem && appearanceItem.id !== item.id ? `Visual appearance: ${appearanceItem.name}. ` : ''}${item.id === '0' ? 'Click to choose an item.' : canPosition ? 'Click to show or hide position controls.' : 'Click for equipment options.'}`}
            aria-pressed={canPosition ? selectedTrophy === equipSlot : active}
          >
            <span
              className={`gear-preview__slot-icon ${displayItem.id === '0' ? '' : `item-figure ${itemFigureClass(displayItem as unknown as ItemListEntryFragment)}`} `}
            >
              <img src={displayItem.iconUrl} alt="" />
              {!slotAppearanceMode &&
                item.id !== '0' &&
                appearanceItem &&
                appearanceItem.id !== item.id && (
                  <span
                    className="gear-preview__appearance-mark"
                    aria-label={`Appearance: ${appearanceItem.name}`}
                  >
                    LOOK
                  </span>
                )}
            </span>
            <small
              className={
                displayItem.id === '0'
                  ? ''
                  : itemNameClass(
                      displayItem as unknown as ItemListEntryFragment,
                    )
              }
            >
              {label}
            </small>
            {unavailable && (
              <span className="gear-preview__unavailable">No model</span>
            )}
          </button>
        </Tippy>
        {showTrophyControls && (
          <div className="gear-preview__trophy-controls">
            <button
              className="gear-preview__trophy-step is-previous"
              type="button"
              aria-label={`Previous position for ${label}`}
              title="Previous trophy position"
              disabled={!trophyTargets.length}
              onClick={() => moveTrophy(-1)}
            >
              ◀
            </button>
            <button
              className="gear-preview__trophy-step is-next"
              type="button"
              aria-label={`Next position for ${label}`}
              title="Next trophy position"
              disabled={!trophyTargets.length}
              onClick={() => moveTrophy(1)}
            >
              ▶
            </button>
            <button
              className="gear-preview__trophy-step is-options"
              type="button"
              aria-label={`Equipment options for ${label}`}
              title="Equipment options"
              onClick={(event) =>
                openSlotPopover(
                  event.currentTarget,
                  equipSlot,
                  item,
                  slotAppearanceMode,
                )
              }
            >
              ⋯
            </button>
          </div>
        )}
        {visibilityAction && item.id !== '0' && (
          <Tippy
            duration={0}
            delay={[200, 0]}
            placement="top"
            appendTo={() => document.body}
            maxWidth="none"
            theme="gear-preview-visibility"
            arrow={false}
            content={visibilityAction}
          >
            <label className="gear-preview__slot-visibility-toggle">
              <input
                type="checkbox"
                aria-label={visibilityAction}
                checked={hidden.includes(equipSlot)}
                onChange={(event) => {
                  const checked = event.currentTarget.checked;
                  setHidden((current) =>
                    checked
                      ? [...current, equipSlot]
                      : current.filter((slot) => slot !== equipSlot),
                  );
                }}
              />
            </label>
          </Tippy>
        )}
        {equipSlot === EquipSlot.Back && heraldry != null && (
          <label className="gear-preview__back-heraldry-toggle">
            <input
              type="checkbox"
              aria-label="Show guild heraldry on Back"
              title={
                showHeraldry ? 'Hide guild heraldry' : 'Show guild heraldry'
              }
              checked={showHeraldry}
              onChange={(event) =>
                setHeraldryOverride(event.currentTarget.checked ? '1' : '0')
              }
            />
          </label>
        )}
      </div>
    );
  };
  const withItemTooltip = (equipSlot: EquipSlot, control: ReactNode) => {
    const item = slots.find((entry) => entry.equipSlot === equipSlot)?.item;
    if (!item || item.id === '0') return control;
    const appearance = appearanceForSlot(equipSlot, item);
    const talismans =
      itemsEquipped.find((entry) => entry.equipSlot === equipSlot)?.talismans ??
      [];
    return (
      <Tippy
        duration={0}
        placement="auto"
        appendTo={() => document.body}
        maxWidth="none"
        theme="gear-preview-item"
        arrow={false}
        content={
          <CharacterItemPopup
            item={item as unknown as ItemListEntryFragment}
            alternateAppearance={appearance?.id !== item.id ? appearance : null}
            appliedDyeNames={appliedDyeNamesForSlot(equipSlot, item)}
            talismans={talismans}
            itemsEquipped={itemsEquipped}
            popupClassName="popup gear-preview__item-tooltip"
          />
        }
      >
        <div className="gear-preview__choice-tooltip">{control}</div>
      </Tippy>
    );
  };
  const randomizeAppearance = () => {
    setAppearanceTintSetsRequested(true);
    const face = randomAppearanceOption(faceGroup);
    const hair = randomAppearanceOption(hairGroup);
    const beard = randomAppearanceOption(beardGroup);
    const detailChoices = detailGroups.map((group) => ({
      group,
      option: randomAppearanceOption(group),
    }));
    const facialPartsToPreload = [
      face?.parts,
      hair?.parts,
      beard?.parts,
      ...detailChoices.map(({ option }) => option?.parts ?? []),
    ].flatMap((parts) => parts ?? []);
    commitAppearanceAfterPreload(facialPartsToPreload, () => {
      setAppearanceSelections(
        Object.fromEntries(
          detailChoices.flatMap(({ group, option }) =>
            option ? [[group.index, option.value]] : [],
          ),
        ),
      );
      const randomHead = face?.parts.find((part) =>
        hasFigurePartKind(part, 'head'),
      );
      if (randomHead) setSelectedHead(randomHead);
      if (hair)
        setSelectedHair(
          hair.parts.find((part) => hasFigurePartKind(part, 'hair')) ?? 'none',
        );
      if (beard) setSelectedBeard(String(beard.value));
      setSelectedHairColor(randomCreationColor(hairPalette));
      setSelectedBeardColor(null);
      setSelectedSkinColor(randomCreationColor(skinPalette));
      setSelectedEyeColor(randomCreationColor(eyePalette));
      setCreatorColorSelections(
        Object.fromEntries(
          creatorColorPanels
            .filter(
              ({ feature }) =>
                ![
                  'hair colour',
                  'skin colour',
                  'eye colour',
                  'beard colour',
                ].includes(feature.label.toLowerCase()),
            )
            .map(({ feature, palette }) => [
              feature.index,
              randomCreationColor(palette),
            ]),
        ),
      );
    });
  };

  const weaponSetSelector = (
    <div
      className="gear-preview__weapon-preset-group"
      role="group"
      aria-label="Weapon set preset"
    >
      <label htmlFor="gear-weapon-set-choice">Weapon set</label>
      <div className="gear-preview__set-cycle-control">
        <select
          id="gear-weapon-set-choice"
          aria-label="Weapon set for selected career"
          value={
            weaponSetOptions.find(
              (set) =>
                set.id === selectedWeaponSet ||
                set.aliases?.includes(selectedWeaponSet),
            )?.id ?? selectedWeaponSet
          }
          disabled={
            weaponCatalogState !== 'ready' ||
            !heldItemMetadata ||
            !weaponSetOptions.length
          }
          onChange={(event) => {
            const selected = weaponSetOptions.find(
              (set) => set.id === event.target.value,
            );
            if (selected) selectWeaponSet(selected);
          }}
        >
          <option value="">
            {weaponCatalogState === 'loading' || weaponCatalogState === 'idle'
              ? 'Loading weapon sets…'
              : heldItemMetadataError
                ? 'Held-item data failed to load'
                : !heldItemMetadata
                  ? 'Loading handedness data…'
                  : weaponCatalogState === 'error'
                    ? 'Weapon sets failed to load'
                    : weaponCatalogState === 'empty' || !weaponSetOptions.length
                      ? 'No weapon sets for this career'
                      : 'Choose weapon set'}
          </option>
          {weaponSetGroups.map((group) => (
            <optgroup label={group.label} key={group.key}>
              {group.sets.map((set) => (
                <option value={set.id} key={set.id}>
                  {set.displayName ?? set.name}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </div>
      <small>Optional preset for a complete weapon combination.</small>
      {weaponCatalogState === 'error' && (
        <button
          type="button"
          className="button is-small"
          onClick={() => void loadCareerArmorSetCatalog(previewCareer)}
        >
          Retry weapon catalogue
        </button>
      )}
      {heldItemMetadataError && (
        <small role="status">
          Authoritative held-item handedness data could not be loaded; weapon
          set choices are disabled.
        </small>
      )}
      {selectedWeaponSetName && (
        <small>Selected weapon set: {selectedWeaponSetName}</small>
      )}
    </div>
  );

  return (
    <>
      <section
        className={`gear-preview gear-preview--${activeTab} gear-preview--panel-open`}
      >
        <aside
          className="gear-preview__dresser"
          aria-label="Dressing room controls"
        >
          <header className="gear-preview__panel-header">
            <strong>Dressing Room</strong>
          </header>
          <div className="gear-preview__dresser-controls">
            <label className="gear-preview__control" htmlFor="gear-career">
              Career
              <select
                id="gear-career"
                value={previewCareer}
                onChange={(event) => {
                  void changeCareer(event.target.value as Career);
                }}
              >
                {careerOptions.map(([value, label]) => (
                  <option value={value} key={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <form
              className="gear-preview__import"
              onSubmit={(event) => {
                event.preventDefault();
                void importCharacterByExactName();
              }}
            >
              <label htmlFor="gear-import-character">Import character</label>
              <div>
                <input
                  id="gear-import-character"
                  type="search"
                  value={importName}
                  onChange={(event) => {
                    setImportName(event.target.value);
                    setImportMessage('');
                  }}
                  placeholder="Exact character name"
                />
                <button
                  type="submit"
                  disabled={!importName.trim() || characterLookup.loading}
                >
                  Load
                </button>
              </div>
              {importMessage && <small role="status">{importMessage}</small>}
            </form>
            {showSexControls && (
              <fieldset className="gear-preview__sex-control">
                <legend>Sex</legend>
                <label>
                  <input
                    type="radio"
                    name="gear-body"
                    checked={lookGender === 1}
                    onChange={() => changeGender(1)}
                  />{' '}
                  Male
                </label>
                <label>
                  <input
                    type="radio"
                    name="gear-body"
                    checked={lookGender === 2}
                    onChange={() => changeGender(2)}
                  />{' '}
                  Female
                </label>
              </fieldset>
            )}
          </div>
          <nav
            className="tabs is-boxed warhammer-profile-tabs gear-preview__panel-tabs"
            role="tablist"
            aria-label="Dressing Room sections"
          >
            <ul>
              {(['equipment', 'weapons', 'view'] as const).map((tab, index) => (
                <li className={dresserTab === tab ? 'is-active' : ''} key={tab}>
                  <button
                    id={`gear-dresser-${tab}-tab`}
                    type="button"
                    role="tab"
                    aria-selected={dresserTab === tab}
                    aria-controls={`gear-dresser-${tab}-panel`}
                    tabIndex={dresserTab === tab ? 0 : -1}
                    onClick={() => setDresserTab(tab)}
                    onKeyDown={(event) =>
                      handlePanelTabKeyDown(event, index, 3, (nextIndex) =>
                        setDresserTab(
                          (['equipment', 'weapons', 'view'] as const)[
                            nextIndex
                          ],
                        ),
                      )
                    }
                  >
                    <span className="warhammer-tab-label">
                      {tab === 'equipment'
                        ? 'Equipment'
                        : tab === 'weapons'
                          ? 'Weapons'
                          : 'View'}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </nav>
          <div
            className="gear-preview__quick-actions"
            role="group"
            aria-label={
              dresserTab === 'weapons'
                ? 'Weapon quick actions'
                : dresserTab === 'view'
                  ? 'View quick actions'
                  : 'Equipment quick actions'
            }
          >
            <strong>Quick Actions</strong>
            {dresserTab === 'weapons' ? (
              <>
                <button
                  className="button is-small"
                  type="button"
                  onClick={clearWeapons}
                >
                  Clear Weapons
                </button>
                <button
                  className="button is-small gear-preview__restore-original"
                  type="button"
                  disabled={
                    !characterForLook ||
                    previewCareer !== characterForLook.career
                  }
                  onClick={restoreOriginalWeapons}
                >
                  Restore Original Weapons
                </button>
                {characterForLook &&
                  previewCareer !== characterForLook.career && (
                    <small>
                      Restore Original Weapons is available for the imported
                      character’s career.
                    </small>
                  )}
              </>
            ) : dresserTab === 'view' ? (
              <>
                <button
                  className="button is-small"
                  type="button"
                  disabled={!canvas}
                  onClick={() => fitRef.current?.()}
                >
                  Reset Camera
                </button>
                <button
                  className="button is-small"
                  type="button"
                  onClick={resetViewSettings}
                >
                  Reset View Settings
                </button>
                <button
                  className="button is-small"
                  type="button"
                  disabled={!canvas}
                  aria-pressed={stageFullscreen}
                  onClick={() => void toggleStageFullscreen()}
                >
                  {stageFullscreen ? 'Exit Full Screen' : 'Full Screen'}
                </button>
                {viewActionMessage && (
                  <small role="status">{viewActionMessage}</small>
                )}
              </>
            ) : (
              <>
                <button
                  className="button is-small"
                  type="button"
                  onClick={() => {
                    weaponSelectionSequence.current += 1;
                    equipmentSetApplySequence.current += 1;
                    const empty: Record<string, GearItem> = {};
                    for (const slot of previewSlots)
                      empty[slot] = emptyWeaponItem(slot);
                    setOverrides((current) => ({ ...current, ...empty }));
                    setTrophyPlacements({});
                    setSelectedTrophy(undefined);
                    setAppearanceOverrides({});
                    setHidden([]);
                    setSelectedArmorSet('');
                    setSelectedWeaponSet('');
                    setEquipmentSelectionCleared(true);
                    setEquipmentMessage('Cleared all equipment slots.');
                  }}
                >
                  Clear Equipment
                </button>
                <button
                  className="button is-small"
                  type="button"
                  onClick={() => void loadSovereignSet(previewCareer)}
                >
                  Equip Default Sovereign Set
                </button>
                <button
                  className="button is-small gear-preview__restore-original"
                  type="button"
                  onClick={restoreOriginalCharacter}
                >
                  Restore Original Character
                </button>
              </>
            )}
          </div>
          <div className="gear-preview__dresser-scroll">
            <section
              className="gear-preview__dresser-section"
              id="gear-dresser-equipment-panel"
              role="tabpanel"
              aria-labelledby="gear-dresser-equipment-tab"
              hidden={dresserTab !== 'equipment'}
            >
              <div
                className="gear-preview__dresser-fields"
                role="group"
                aria-label="Career equipment and set controls"
                data-catalogue-diagnostics={armourCatalogueNotice || undefined}
              >
                <div className="gear-preview__dresser-field-group">
                  <label htmlFor="gear-armor-set-choice">
                    Armor set · {careerLabels[previewCareer] ?? previewCareer}
                  </label>
                  <div className="gear-preview__set-cycle-control">
                    <select
                      id="gear-armor-set-choice"
                      aria-label="Armor set for selected career"
                      value={
                        armorSetOptions.find(
                          (set) =>
                            set.id === selectedArmorSet ||
                            set.aliases?.includes(selectedArmorSet),
                        )?.id ?? selectedArmorSet
                      }
                      disabled={
                        armorCatalogState !== 'ready' || !armorSetOptions.length
                      }
                      onChange={(event) => {
                        const selected = armorSetOptions.find(
                          (set) => set.id === event.target.value,
                        );
                        if (selected) selectArmorSet(selected);
                      }}
                    >
                      <option value="">
                        {armorCatalogState === 'loading' ||
                        armorCatalogState === 'idle'
                          ? 'Loading armor sets…'
                          : armorCatalogState === 'error'
                            ? 'Armor sets failed to load'
                            : armorCatalogState === 'empty' ||
                                !armorSetOptions.length
                              ? 'No armor sets for this career'
                              : 'Choose armor set'}
                      </option>
                      {armorSetGroups.map((group) => (
                        <optgroup label={group.label} key={group.key}>
                          {group.sets.map((set) => (
                            <option value={set.id} key={set.id}>
                              {set.displayName ?? set.name}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  </div>
                  {armorCatalogState === 'error' && (
                    <button
                      type="button"
                      className="button is-small"
                      onClick={() =>
                        void loadCareerArmorSetCatalog(previewCareer)
                      }
                    >
                      Retry armor catalogue
                    </button>
                  )}
                </div>
                <div className="gear-preview__dresser-field-group">
                  <label htmlFor="gear-armor-piece-choice">Armor Piece</label>
                  <select
                    id="gear-armor-piece-choice"
                    value={selectedArmorPieceSlot}
                    onChange={(event) =>
                      setSelectedArmorPieceSlot(event.target.value as EquipSlot)
                    }
                  >
                    {armorSlots.map((slot) => (
                      <option value={slot} key={slot}>
                        {slotLabels[slot] ?? slot}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="gear-preview__dresser-field-group">
                  {selectedArmorPieceItem.id !== '0' && (
                    <small>Current: {selectedArmorPieceItem.name}</small>
                  )}
                  <label htmlFor="gear-armor-piece-item">
                    {slotLabels[selectedArmorPieceSlot] ??
                      selectedArmorPieceSlot}{' '}
                    Item
                  </label>
                  {withItemTooltip(
                    selectedArmorPieceSlot,
                    <select
                      id="gear-armor-piece-item"
                      aria-label={`${slotLabels[selectedArmorPieceSlot] ?? selectedArmorPieceSlot} item`}
                      value={
                        overrides[selectedArmorPieceSlot]?.id ?? '__base__'
                      }
                      disabled={armorPieceLookupLoading}
                      onChange={(event) => {
                        const selectedId = event.currentTarget.value;
                        const item = armorPieceOptions.find(
                          (choice) => choice.id === selectedId,
                        );
                        if (selectedId === '__base__')
                          updateEquipmentOverride(selectedArmorPieceSlot);
                        else if (selectedId === '0')
                          updateEquipmentOverride(
                            selectedArmorPieceSlot,
                            emptyWeaponItem(selectedArmorPieceSlot),
                          );
                        else if (item)
                          updateEquipmentOverride(selectedArmorPieceSlot, item);
                      }}
                    >
                      <option value="__base__">Use current / set item</option>
                      <option value="0">None</option>
                      {armorPieceOptions.map((item) => (
                        <option
                          key={item.id}
                          value={item.id}
                          className={itemNameClass(
                            item as Pick<
                              ItemListEntryFragment,
                              'rarity' | 'itemSet'
                            >,
                          )}
                        >
                          {item.name}
                        </option>
                      ))}
                    </select>,
                  )}
                  {!armorPieceLookupLoading && !armorPieceOptions.length && (
                    <small role="status">
                      No compatible{' '}
                      {(
                        slotLabels[selectedArmorPieceSlot] ??
                        selectedArmorPieceSlot
                      ).toLowerCase()}{' '}
                      items are available for this career.
                    </small>
                  )}
                  {selectedArmorPieceSlot === EquipSlot.Back && (
                    <div className="gear-preview__cloak-gallery">
                      <button
                        type="button"
                        className="button is-small"
                        aria-expanded={cloakGalleryOpen}
                        aria-controls="gear-cloak-gallery"
                        onClick={() => setCloakGalleryOpen((open) => !open)}
                      >
                        {cloakGalleryOpen
                          ? 'Close cloak gallery'
                          : 'Cloak gallery'}
                      </button>
                      {cloakGalleryOpen && (
                        <section
                          id="gear-cloak-gallery"
                          aria-label="Cloak gallery"
                        >
                          <label htmlFor="gear-cloak-gallery-search">
                            Search cloaks
                          </label>
                          <input
                            id="gear-cloak-gallery-search"
                            type="search"
                            value={cloakGallerySearch}
                            onChange={(event) =>
                              setCloakGallerySearch(event.target.value)
                            }
                          />
                          <label>
                            <input
                              type="checkbox"
                              checked={cloakGalleryDyeableOnly}
                              onChange={(event) =>
                                setCloakGalleryDyeableOnly(event.target.checked)
                              }
                            />
                            Dyeable
                          </label>
                          {armorPieceLookupLoading ? (
                            <p role="status">Loading compatible cloaks…</p>
                          ) : (
                            <div className="gear-preview__cloak-gallery-grid">
                              {armorPieceOptions
                                .filter((item) =>
                                  item.name
                                    .toLocaleLowerCase()
                                    .includes(
                                      cloakGallerySearch
                                        .trim()
                                        .toLocaleLowerCase(),
                                    ),
                                )
                                .filter(
                                  (item) =>
                                    !cloakGalleryDyeableOnly || item.dyeable,
                                )
                                .filter(
                                  (item) =>
                                    !item.raceRestriction.length ||
                                    item.raceRestriction.includes(
                                      raceEnum[lookRace],
                                    ),
                                )
                                .map((item) => (
                                  <article key={item.id}>
                                    {item.iconUrl && (
                                      <img
                                        src={item.iconUrl}
                                        alt=""
                                        loading="lazy"
                                      />
                                    )}
                                    <strong>{item.name}</strong>
                                    {item.description && (
                                      <p>{item.description}</p>
                                    )}
                                    {item.dyeable && <small>Dyeable</small>}
                                    <button
                                      type="button"
                                      className="button is-small"
                                      onClick={() =>
                                        updateEquipmentOverride(
                                          EquipSlot.Back,
                                          item,
                                        )
                                      }
                                    >
                                      Try on
                                    </button>
                                  </article>
                                ))}
                            </div>
                          )}
                          {!armorPieceLookupLoading &&
                            !armorPieceOptions.length && (
                              <p role="status">
                                No compatible cloaks are available for this
                                career.
                              </p>
                            )}
                        </section>
                      )}
                    </div>
                  )}
                </div>
                {equipmentMessage && (
                  <small role="status">{equipmentMessage}</small>
                )}
              </div>
            </section>
            <section
              className="gear-preview__dresser-section"
              id="gear-dresser-weapons-panel"
              role="tabpanel"
              aria-labelledby="gear-dresser-weapons-tab"
              hidden={dresserTab !== 'weapons'}
            >
              <div
                className="gear-preview__dresser-fields"
                role="group"
                aria-label="Weapon set and slot selectors"
              >
                {weaponSetSelector}
                {weaponCatalogCareer === previewCareer &&
                  weaponCatalogState === 'ready' &&
                  weaponSelectorState === 'loading' && (
                    <small role="status">
                      Loading eligible weapon options…
                    </small>
                  )}
                {weaponCatalogCareer === previewCareer &&
                  weaponSelectorState === 'error' && (
                    <div className="gear-preview__weapon-selector-error">
                      <small role="status">
                        Weapon options could not be loaded.
                      </small>
                      <button
                        className="button is-small"
                        type="button"
                        onClick={() => {
                          weaponSelectorLoadKey.current = '';
                          setWeaponSelectorRetry((current) => current + 1);
                        }}
                      >
                        Retry weapon options
                      </button>
                    </div>
                  )}
                {heldSlots
                  .filter((slot) => weaponKindsForSlot(slot).length > 0)
                  .map((slot) => {
                    const label = slotLabels[slot] ?? slot;
                    const selected =
                      slots.find((entry) => entry.equipSlot === slot)?.item ??
                      emptyWeaponItem(slot);
                    const mainHand =
                      slots.find(
                        (entry) => entry.equipSlot === EquipSlot.MainHand,
                      )?.item ?? emptyWeaponItem(EquipSlot.MainHand);
                    const offHandBlockedByTwoHander =
                      slot === EquipSlot.OffHand &&
                      mainHand.id !== '0' &&
                      heldItemMetadata?.[mainHand.id]?.[4] === true;
                    const options = weaponSelectorOptions(slot);
                    return (
                      <GearPreviewWeaponSelector
                        key={slot}
                        id={`gear-weapons-${slot}`}
                        label={label}
                        selectedItem={selected}
                        options={options}
                        getTwoHanded={
                          slot === EquipSlot.MainHand
                            ? (item) => heldItemMetadata?.[item.id]?.[4]
                            : undefined
                        }
                        disabled={
                          offHandBlockedByTwoHander ||
                          weaponSlotDisabled(options.length)
                        }
                        disabledReason={
                          offHandBlockedByTwoHander
                            ? 'Choose a one-handed Main Hand weapon before equipping an Off Hand weapon.'
                            : weaponSlotDisabledReason(slot, options.length)
                        }
                        renderTooltip={(item) => (
                          <CharacterItemPopup
                            item={item as unknown as ItemListEntryFragment}
                            talismans={[]}
                            itemsEquipped={itemsEquipped}
                            popupClassName="popup gear-preview__item-tooltip"
                          />
                        )}
                        onSelect={(item) => selectWeaponItem(slot, item)}
                      />
                    );
                  })}
                {weaponCatalogCareer === previewCareer &&
                  weaponCatalogState === 'ready' &&
                  !weaponSelectorItems.length &&
                  weaponSelectorState === 'ready' && (
                    <small>No compatible weapons are available.</small>
                  )}
              </div>
            </section>
            <section
              className="gear-preview__dresser-section"
              id="gear-dresser-view-panel"
              role="tabpanel"
              aria-labelledby="gear-dresser-view-tab"
              hidden={dresserTab !== 'view'}
            >
              <div
                className="gear-preview__dresser-fields"
                role="group"
                aria-label="Backdrop and character view settings"
              >
                <div className="gear-preview__dresser-field-group">
                  <label htmlFor="gear-backdrop">Backdrop</label>
                  <select
                    id="gear-backdrop"
                    value={backdrop}
                    onChange={(event) => setBackdrop(event.target.value)}
                  >
                    <option value="dark">
                      Golden hall and stone platform · default
                    </option>
                    <option value="grey">Plain grey · Wartool</option>
                    <option value="stone">Stone</option>
                    <option value="forest">Forest</option>
                    <option value="ember">Ember</option>
                    <optgroup label="Warhammer client artwork">
                      <option value="archmage2">Ancient Elven Ruins</option>
                      <option value="brightWizard2">Imperial Tavern</option>
                      <option value="chosen2">Chaos Sanctum</option>
                      <option value="engineer2">Dwarven Stronghold</option>
                      <option value="knight2">Imperial Fortress</option>
                      <option value="shadowWarrior2">Twilight Valley</option>
                      <option value="whiteLion2">Coastal Highlands</option>
                      <option value="witchHunter1">Gothic Cathedral</option>
                      <option value="blackOrc2">Greenskin Warfront</option>
                      <option value="magus2">Chaos Ritual Chamber</option>
                      <option value="marauder3">Frostbound Cavern</option>
                      <option value="sorceress2">Ashen Expanse</option>
                      <option value="squigHerder3">Badlands Canyon</option>
                      <option value="witchElf2">Dark Elf Forest</option>
                    </optgroup>
                  </select>
                </div>
                {stanceOptions.length > 1 && (
                  <div className="gear-preview__dresser-field-group">
                    <label htmlFor="gear-stance">Weapon Stance</label>
                    <select
                      id="gear-stance"
                      value={stance}
                      disabled={!hasWeaponInHands}
                      onChange={(event) => {
                        setSelectedStance(event.target.value);
                        setSelectedAnimation('');
                      }}
                    >
                      {stanceOptions.map((value) => (
                        <option key={value} value={value}>
                          {stanceLabel(value)}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div className="gear-preview__dresser-field-group">
                  <label htmlFor="gear-animation">Pose</label>
                  <select
                    id="gear-animation"
                    value={animation}
                    onChange={(event) =>
                      setSelectedAnimation(event.target.value)
                    }
                  >
                    <option value="__model__">Character default</option>
                    {animationOptions.map(([name]) => (
                      <option key={name} value={name}>
                        {name.replaceAll('_', ' ')}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="gear-preview__dresser-field-group">
                  <label htmlFor="gear-speed">Animation speed</label>
                  <select
                    id="gear-speed"
                    value={speed}
                    onChange={(event) => setSpeed(Number(event.target.value))}
                  >
                    {[0.5, 0.75, 1, 1.25, 1.5].map((value) => (
                      <option value={value} key={value}>
                        {Math.round(value * 100)}%
                      </option>
                    ))}
                  </select>
                </div>
                <div className="gear-preview__view-controls">
                  <label>
                    <input
                      type="checkbox"
                      checked={rotate}
                      onChange={(event) =>
                        setRotate(event.currentTarget.checked)
                      }
                    />{' '}
                    Rotate
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      checked={animate}
                      onChange={(event) =>
                        setAnimate(event.currentTarget.checked)
                      }
                    />{' '}
                    Animate
                  </label>
                </div>
                {motionWarning && <small role="status">{motionWarning}</small>}
              </div>
            </section>
          </div>
        </aside>
        <div className="gear-preview__window">
          <header className="gear-preview__window-header">
            <div className="gear-preview__crest" aria-hidden="true">
              ✠
            </div>
            <div className="gear-preview__identity">
              <small>
                Dressing room · {raceNames[lookRace] ?? 'Unknown race'}
              </small>
              <h2>
                {isCustomCharacter
                  ? 'Custom Character'
                  : isGenericDressingRoom
                    ? 'Dressing Room'
                    : character.name}
              </h2>
              <p>
                {isCustomCharacter || isGenericDressingRoom
                  ? 'Custom preview'
                  : `Rank ${character.level} · Renown ${character.renownRank}`}{' '}
                ·{' '}
                {careerLabels[previewCareer] ??
                  previewCareer.replaceAll('_', ' ')}
              </p>
            </div>
            <div className="gear-preview__window-actions">
              <button
                className="button is-small"
                onClick={() => {
                  void navigator.clipboard
                    .writeText(window.location.href)
                    .then(() => {
                      setCopied(true);
                      window.setTimeout(() => setCopied(false), 1800);
                    });
                }}
              >
                {copied ? 'Link copied' : 'Copy link'}
              </button>
              <button
                className="button is-small"
                type="button"
                onClick={downloadEquipmentList}
              >
                Download item list
              </button>
              <button
                className="button is-small"
                ref={sameLookButtonRef}
                type="button"
                onClick={() => {
                  setSameLookRequested(true);
                  setSameLookOpen(true);
                }}
              >
                Same look
              </button>
              <button
                className="button is-small"
                disabled={!canvas}
                onClick={() => {
                  if (!canvas) return;
                  const link = document.createElement('a');
                  link.href = canvas.toDataURL('image/png');
                  link.download = `${isGenericDressingRoom ? `Dressing-Room-${previewCareer}` : character.name}-gear-preview.png`;
                  link.click();
                }}
              >
                Export
              </button>
              <button
                className="button is-small"
                onClick={() => {
                  restoreOriginalCharacter();
                  setSpeed(1);
                  setBackdrop('dark');
                  setRotate(false);
                  setAnimate(true);
                  setActiveTab('looks');
                  requestAnimationFrame(() =>
                    requestAnimationFrame(() => fitRef.current?.()),
                  );
                }}
              >
                Reset look
              </button>
            </div>
          </header>
          <div className="gear-preview__room">
            <div className="gear-preview__room-layout">
              <div
                className="gear-preview__slots gear-preview__slots--left"
                aria-label="Event and armor slots"
              >
                {slots
                  .filter(({ equipSlot }) =>
                    paperDollLeftSlots.includes(equipSlot),
                  )
                  .map(({ equipSlot, item }) =>
                    renderGearSlot(equipSlot, item),
                  )}
              </div>
              <div className="gear-preview__center">
                {(modelId || wartoolPlayerBaseBody) && body ? (
                  <div
                    className="gear-preview__stage"
                    ref={stageRef}
                    style={{
                      background: backdrops[backdrop] ?? backdrops.dark,
                    }}
                  >
                    <div
                      className="gear-preview__scene-viewport"
                      data-renderer="wartool"
                    >
                      {characterPreparation ? (
                        <WartoolNpcModelView
                          snapshot={characterPreparation}
                          height="100%"
                          onAppearancePartError={markAppearancePartUnavailable}
                          onCanvasReady={setCanvas}
                          onTrophyPointsChange={setTrophyPoints}
                          fitRef={fitRef}
                          fitKey={`${id}:${previewCareer}:${lookGender}:${cameraFitVersion}`}
                          fitOnGeometryReady
                          platformGround={paperDollPlatform.ground}
                          platformVisible={backdrop === 'dark'}
                          modelPreloadRef={modelPreloadRef}
                        />
                      ) : (
                        <div role="status" className="gear-preview__loading">
                          Loading source-backed Wartool appearance data…
                        </div>
                      )}
                    </div>
                    <div className="gear-preview__hint">
                      {rotate ? 'Auto-rotate on · ' : ''}Drag to rotate · scroll
                      to zoom · zoom is limited
                    </div>
                    <button
                      className="button is-small gear-preview__fullscreen-exit"
                      type="button"
                      aria-label="Exit Full Screen"
                      onClick={() => void toggleStageFullscreen()}
                    >
                      Exit Full Screen
                    </button>
                  </div>
                ) : (
                  <div className="notification is-warning is-light">
                    No character body model is available for this race and body.
                  </div>
                )}
                <div
                  className="gear-preview__slots gear-preview__slots--bottom"
                  aria-label="Pocket and weapon slots"
                >
                  {slots
                    .filter(({ equipSlot }) =>
                      paperDollBottomSlots.includes(equipSlot),
                    )
                    .map(({ equipSlot, item }) =>
                      renderGearSlot(equipSlot, item),
                    )}
                </div>
                <div
                  className="gear-preview__paperdoll-tabs"
                  role="tablist"
                  aria-label="Character equipment display"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={paperDollMode === 'equipment'}
                    className={paperDollMode === 'equipment' ? 'is-active' : ''}
                    onClick={() => setPaperDollMode('equipment')}
                  >
                    Equipment
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={paperDollMode === 'appearance'}
                    className={
                      paperDollMode === 'appearance' ? 'is-active' : ''
                    }
                    onClick={() => setPaperDollMode('appearance')}
                  >
                    Appearance
                  </button>
                </div>
              </div>
              <div
                className="gear-preview__slots gear-preview__slots--right"
                aria-label="Jewelry and trophy slots"
              >
                {slots
                  .filter(({ equipSlot }) =>
                    paperDollRightSlots.includes(equipSlot),
                  )
                  .map(({ equipSlot, item }) =>
                    renderGearSlot(equipSlot, item),
                  )}
              </div>
            </div>
            {slotActionsOpen &&
              selectedSlotItem &&
              selectedSlotItem.id !== '0' &&
              createPortal(
                <div
                  className="gear-preview__slot-actions"
                  ref={slotActionsPopoverRef}
                  style={slotPopoverPosition}
                  role="dialog"
                  aria-label={`${slotLabels[selectedSlot] ?? selectedSlot} item actions`}
                >
                  <strong>{selectedSlotItem.name}</strong>
                  <small>
                    Appearance:{' '}
                    {selectedSlotAppearance?.name ?? 'Matches equipped item'}
                  </small>
                  <hr />
                  <button
                    className="gear-preview__slot-action"
                    type="button"
                    onClick={() => {
                      setItemPickerMode('equipment');
                      setSlotActionsOpen(false);
                      setItemPickerOpen(true);
                    }}
                  >
                    Change equipped item
                  </button>
                  {visibleSlots.has(selectedSlot) && (
                    <button
                      className="gear-preview__slot-action"
                      type="button"
                      onClick={() => {
                        setItemPickerMode('appearance');
                        setSlotActionsOpen(false);
                        setItemPickerOpen(true);
                      }}
                    >
                      Change appearance
                    </button>
                  )}
                  {selectedSlotAppearance && (
                    <button
                      className="gear-preview__slot-action"
                      type="button"
                      onClick={() => {
                        const sequence = ++appearanceUpdateSequence.current;
                        void preloadGearPreviewModels([
                          { item: selectedSlotItem, slot: selectedSlot },
                        ]).then(() => {
                          if (sequence !== appearanceUpdateSequence.current)
                            return;
                          startTransition(() =>
                            setAppearanceOverrides((current) => ({
                              ...current,
                              [selectedSlot]: null,
                            })),
                          );
                        });
                        closeSlotPopover();
                      }}
                    >
                      Reset appearance
                    </button>
                  )}
                  <hr />
                  {selectedSlot !== EquipSlot.Helm &&
                    selectedSlot !== EquipSlot.Back &&
                    (visibleSlots.has(selectedSlot) ||
                      trophySlots.includes(selectedSlot)) && (
                      <button
                        className="gear-preview__slot-action"
                        type="button"
                        onClick={() =>
                          setHidden((current) =>
                            current.includes(selectedSlot)
                              ? current.filter((slot) => slot !== selectedSlot)
                              : [...current, selectedSlot],
                          )
                        }
                      >
                        {hidden.includes(selectedSlot)
                          ? 'Show item'
                          : 'Hide item'}
                      </button>
                    )}
                  <button
                    className="gear-preview__slot-action is-danger"
                    type="button"
                    onClick={() => {
                      if (trophySlots.includes(selectedSlot)) {
                        setTrophyPlacements((current) => {
                          const next = { ...current };
                          delete next[selectedSlot];
                          return next;
                        });
                        setSelectedTrophy(undefined);
                      }
                      setOverrides((current) => ({
                        ...current,
                        [selectedSlot]: {
                          id: '0',
                          name: 'Empty',
                          iconUrl: emptySlotIcon(selectedSlot),
                          rarity: '',
                          description: '',
                          modelId: null,
                          slot: selectedSlot,
                          careerRestriction: [],
                          raceRestriction: [],
                        },
                      }));
                      setAppearanceOverrides((current) => ({
                        ...current,
                        [selectedSlot]: null,
                      }));
                      setHidden((current) =>
                        current.filter((slot) => slot !== selectedSlot),
                      );
                      if (heldSlots.includes(selectedSlot))
                        setSelectedStance('');
                      setSlotActionsOpen(false);
                    }}
                  >
                    Remove item
                  </button>
                </div>,
                document.body,
              )}
            {itemPickerOpen &&
              createPortal(
                <form
                  className="gear-preview__item-search"
                  ref={itemSearchPopoverRef}
                  style={slotPopoverPosition}
                  role="dialog"
                  aria-label={itemSearchTitle}
                  onSubmit={(event) => event.preventDefault()}
                >
                  <div className="gear-preview__picker-heading">
                    <strong>{itemSearchTitle}</strong>
                    <button
                      className="gear-preview__popover-dismiss"
                      type="button"
                      aria-label="Close item selection"
                      title="Close"
                      onClick={closeSlotPopover}
                    >
                      <span aria-hidden="true">×</span>
                    </button>
                  </div>
                  <div className="gear-preview__search-controls">
                    <input
                      id="gear-item-search"
                      autoFocus
                      className="input is-small"
                      type="search"
                      value={searchText}
                      onChange={(event) =>
                        setSearchText(event.currentTarget.value)
                      }
                      placeholder="Search compatible items"
                    />
                  </div>
                  {itemPickerMode === 'appearance' && (
                    <small>
                      Appearance only. Equipped item statistics and talismans
                      stay unchanged.
                    </small>
                  )}
                  {searchText.trim().length >= 2 && (
                    <div className="gear-preview__results">
                      {searchItems.loading ? (
                        <span className="has-text-grey-light">Searching…</span>
                      ) : careerItems.length ? (
                        careerItems.map((item) => (
                          <Tippy
                            key={item.id}
                            duration={0}
                            placement="auto"
                            appendTo={() => document.body}
                            maxWidth="none"
                            theme="gear-preview-item"
                            arrow={false}
                            content={
                              <CharacterItemPopup
                                item={item as unknown as ItemListEntryFragment}
                                talismans={[]}
                                itemsEquipped={itemsEquipped}
                                popupClassName="popup gear-preview__item-tooltip"
                              />
                            }
                          >
                            <button
                              className="gear-preview__result"
                              type="button"
                              onClick={() => {
                                const applySelection = () => {
                                  startTransition(() => {
                                    if (itemPickerMode === 'appearance')
                                      setAppearanceOverrides((current) => ({
                                        ...current,
                                        [selectedSlot]: item,
                                      }));
                                    else {
                                      setOverrides((current) => ({
                                        ...current,
                                        [selectedSlot]: item,
                                      }));
                                      setHidden((current) =>
                                        current.filter(
                                          (slot) => slot !== selectedSlot,
                                        ),
                                      );
                                      if (heldSlots.includes(selectedSlot))
                                        setSelectedStance('');
                                    }
                                  });
                                  setSearchText('');
                                  setItemPickerOpen(false);
                                  setSlotActionsOpen(false);
                                };
                                void preloadGearPreviewModels([
                                  { item, slot: selectedSlot },
                                ]).then(applySelection, applySelection);
                              }}
                            >
                              <span
                                className={`gear-preview__result-icon item-figure ${itemFigureClass(item as unknown as ItemListEntryFragment)}`}
                              >
                                <img src={item.iconUrl} alt="" />
                              </span>
                              <span>
                                <strong
                                  className={itemNameClass(
                                    item as unknown as ItemListEntryFragment,
                                  )}
                                >
                                  {item.name}
                                </strong>
                                <small>
                                  {itemRarityLabel(item.rarity)} ·{' '}
                                  {slotLabels[item.slot] ?? item.slot}
                                </small>
                                {item.description && (
                                  <small>{item.description}</small>
                                )}
                              </span>
                              <small>
                                {itemPickerMode === 'appearance'
                                  ? 'Appearance'
                                  : 'Equip'}
                              </small>
                            </button>
                          </Tippy>
                        ))
                      ) : (
                        <span className="has-text-grey-light">
                          No matching items usable by this career.
                        </span>
                      )}
                    </div>
                  )}
                </form>,
                document.body,
              )}
          </div>
          <p className="gear-preview__credit">
            3D character assets served by the public WarEmu client asset
            library.
          </p>
        </div>
        <aside
          className="gear-preview__customization-panel"
          id="gear-preview-customization-panel"
          aria-label="Customization"
        >
          <header className="gear-preview__panel-header">
            <strong>Customization</strong>
            <div className="gear-preview__panel-header-actions">
              <button
                className="button is-small gear-preview__randomize-button"
                type="button"
                onClick={randomizeAppearance}
                disabled={!appearanceArt || activeTab !== 'looks'}
              >
                Randomize
              </button>
            </div>
          </header>
          <nav
            className="tabs is-boxed warhammer-profile-tabs gear-preview__panel-tabs"
            role="tablist"
            aria-label="Customization views"
          >
            <ul>
              {(['looks', 'dyes'] as const).map((tab, index) => (
                <li className={activeTab === tab ? 'is-active' : ''} key={tab}>
                  <button
                    id={`gear-preview-${tab}-tab`}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === tab}
                    aria-controls={`gear-preview-${tab}-panel`}
                    tabIndex={activeTab === tab ? 0 : -1}
                    title={
                      tab === 'looks'
                        ? 'Appearance controls update the preview character. Equipment appearance overrides are selected from the paperdoll slot actions.'
                        : 'Left-click a dye for the primary channel; right-click for the secondary channel. Dye choices apply to the preview only.'
                    }
                    onClick={() => {
                      if (tab === 'dyes') setDyeAssetsRequested(true);
                      setActiveTab(tab);
                    }}
                    onKeyDown={(event) =>
                      handlePanelTabKeyDown(event, index, 2, (nextIndex) =>
                        setActiveTab((['looks', 'dyes'] as const)[nextIndex]),
                      )
                    }
                  >
                    <span className="warhammer-tab-label">
                      {tab === 'looks' ? 'Looks' : 'Dyes'}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </nav>
          <div className="gear-preview__customization-scroll">
            <section
              className="gear-preview__looks-panel"
              id="gear-preview-looks-panel"
              role="tabpanel"
              aria-labelledby="gear-preview-looks-tab"
              hidden={activeTab !== 'looks'}
              data-career={previewCareer}
              data-gender={lookGender}
              data-art-id={appearanceArt?.artId ?? ''}
            >
              {appearanceArt ? (
                <>
                  {unavailableAppearancePartKeys.size > 0 && (
                    <small className="gear-preview__looks-note" role="status">
                      An unavailable appearance model was skipped; a compatible
                      available option is selected.
                    </small>
                  )}
                  {faceGroup && (
                    <section className="gear-preview__look-group">
                      <strong>{faceFeature?.label}</strong>
                      <select
                        aria-label={faceFeature?.label ?? 'Face'}
                        value={String(faceChoice?.value ?? '')}
                        onChange={(event) => {
                          const option = faceGroup.options.find(
                            (choice) =>
                              String(choice.value) === event.target.value,
                          );
                          if (!option) return;
                          const head =
                            option.parts.find((part) =>
                              hasFigurePartKind(part, 'head'),
                            ) ?? '';
                          commitAppearanceAfterPreload(option.parts, () => {
                            setSelectedHead(head);
                            setSelectedFacialDetail('');
                          });
                        }}
                      >
                        {faceGroup.options.map((option) => (
                          <option
                            key={option.value}
                            value={option.value}
                            title={option.parts.join(', ')}
                          >
                            {optionName(
                              'Face',
                              option.value,
                              `Face ${option.value + 1}`,
                            )}
                          </option>
                        ))}
                      </select>
                    </section>
                  )}
                  {hairGroup && (
                    <section className="gear-preview__look-group">
                      <strong>{hairFeature?.label}</strong>
                      <select
                        aria-label={hairFeature?.label ?? 'Hair'}
                        value={String(hairChoice?.value ?? '')}
                        onChange={(event) => {
                          const option = hairGroup.options.find(
                            (choice) =>
                              String(choice.value) === event.target.value,
                          );
                          if (!option) return;
                          const hair =
                            option.parts.find((part) =>
                              hasFigurePartKind(part, 'hair'),
                            ) ?? 'none';
                          commitAppearanceAfterPreload(option.parts, () =>
                            setSelectedHair(hair),
                          );
                        }}
                      >
                        {hairGroup.options.map((option) => (
                          <option
                            key={option.value}
                            value={option.value}
                            title={option.parts.join(', ')}
                          >
                            {optionName(
                              'Hair',
                              option.value,
                              `Hair ${option.value + 1}`,
                            )}
                          </option>
                        ))}
                      </select>
                    </section>
                  )}
                  {beardGroup && (
                    <section className="gear-preview__look-group">
                      <strong>{beardFeature?.label}</strong>
                      <select
                        aria-label={beardFeature?.label ?? 'Beard'}
                        value={String(beardChoice?.value ?? '')}
                        onChange={(event) => {
                          const option = beardGroup.options.find(
                            (choice) =>
                              String(choice.value) === event.target.value,
                          );
                          if (!option) return;
                          commitAppearanceAfterPreload(option.parts, () =>
                            setSelectedBeard(String(option.value)),
                          );
                        }}
                      >
                        {beardGroup.options.map((option) => (
                          <option
                            key={option.value}
                            value={option.value}
                            title={option.parts.join(', ')}
                          >
                            {optionName(
                              'Beard',
                              option.value,
                              option.parts.length
                                ? `Beard ${option.value + 1}`
                                : 'None',
                            )}
                          </option>
                        ))}
                      </select>
                    </section>
                  )}
                  {detailGroups.map((group) => {
                    const detailChoice = selectedOption(group);
                    const partNames = group.options.flatMap(
                      (option) => option.parts,
                    );
                    const groupLabel =
                      creatorFeatures.find(
                        (feature) => feature.index === group.index,
                      )?.label ??
                      (partNames.some((part) => part.includes('ear'))
                        ? 'Ear adornment'
                        : partNames.some((part) => part.includes('hacc'))
                          ? 'Head adornment'
                          : partNames.some((part) => part.includes('jewelry'))
                            ? 'Facial adornment'
                            : `Appearance detail ${group.index + 1}`);
                    return (
                      <section
                        className="gear-preview__look-group"
                        key={group.index}
                      >
                        <strong>{displayFeatureLabel(groupLabel)}</strong>
                        <select
                          aria-label={displayFeatureLabel(groupLabel)}
                          value={String(detailChoice?.value ?? '')}
                          onChange={(event) => {
                            const option = group.options.find(
                              (choice) =>
                                String(choice.value) === event.target.value,
                            );
                            if (!option) return;
                            commitAppearanceAfterPreload(option.parts, () =>
                              setAppearanceSelections((current) => ({
                                ...current,
                                [group.index]: option.value,
                              })),
                            );
                          }}
                        >
                          {group.options.map((option) => (
                            <option
                              key={option.value}
                              value={option.value}
                              title={option.parts.join(', ')}
                            >
                              {optionName(
                                groupLabel,
                                option.value,
                                option.parts.length
                                  ? `${groupLabel} ${option.value + 1}`
                                  : 'None',
                              )}
                            </option>
                          ))}
                        </select>
                      </section>
                    );
                  })}
                  {creatorColorPanels.map(({ feature, palette }) => (
                    <section
                      className="gear-preview__look-group"
                      key={feature.index}
                    >
                      <strong>{displayFeatureLabel(feature.label)}</strong>
                      <div className="gear-preview__look-colors">
                        {palette.options
                          .filter((option) =>
                            Boolean(feature.optionNames[option.value]),
                          )
                          .map((option) => (
                            <button
                              type="button"
                              key={option.value}
                              disabled={
                                !manualPalettePreviewVerified ||
                                !option.availableAtCreation
                              }
                              aria-pressed={
                                creatorColorValue(feature) === option.value
                              }
                              aria-label={feature.optionNames[option.value]}
                              title={feature.optionNames[option.value]}
                              onClick={() => {
                                setAppearanceTintSetsRequested(true);
                                startTransition(() =>
                                  setCreatorColorValue(feature, option.value),
                                );
                              }}
                              style={{ backgroundColor: option.color }}
                            />
                          ))}
                      </div>
                      {feature.optionNames[creatorColorValue(feature)] && (
                        <small
                          className="gear-preview__selected-color-name"
                          aria-live="polite"
                        >
                          Selected color ·{' '}
                          {feature.optionNames[creatorColorValue(feature)]}
                        </small>
                      )}
                    </section>
                  ))}
                </>
              ) : (
                <p className="gear-preview__looks-note">
                  Sourced face, hair, beard and palette choices are currently
                  catalogued for Knight of the Blazing Sun. This character’s
                  current career/body does not have a local appearance-choice
                  record yet.
                </p>
              )}
            </section>
            <section
              className="gear-preview__dye-panel"
              id="gear-preview-dyes-panel"
              role="tabpanel"
              aria-labelledby="gear-preview-dyes-tab"
              hidden={activeTab !== 'dyes'}
            >
              <label className="gear-preview__dye-slot">
                Armor slot
                <select
                  aria-label="Armor slot to dye"
                  value={selectedDyeSlot}
                  onChange={(event) =>
                    setSelectedDyeSlot(event.target.value as EquipSlot)
                  }
                >
                  {armorSlots.map((slot) => (
                    <option value={slot} key={slot}>
                      {slotLabels[slot] ?? slot}
                    </option>
                  ))}
                </select>
              </label>
              <p
                className="gear-preview__dyes-note"
                title="Preview-only dyes use the game dye catalogue and masked material compositor. Existing player dyes come from the character equipment record."
              >
                Left-click for primary dye · right-click for secondary dye.
              </p>
              <div className="gear-preview__dye-channel">
                <strong>Primary dye · left-click</strong>
                <span>
                  {dyeChannelLabel(
                    selectedPreviewDyes?.primary,
                    selectedDyeProfile?.primaryDye,
                    selectedDyeItem?.basePrimaryDye,
                  )}
                </span>
              </div>
              <div className="gear-preview__dye-channel">
                <strong>Secondary dye · right-click</strong>
                <span>
                  {dyeChannelLabel(
                    selectedPreviewDyes?.secondary,
                    selectedDyeProfile?.secondaryDye,
                    selectedDyeItem?.baseSecondaryDye,
                  )}
                </span>
              </div>
              <div
                className="gear-preview__dye-actions"
                aria-label="Quick Actions"
              >
                <strong>Quick Actions</strong>
                <button
                  type="button"
                  className="gear-preview__dye-apply-all"
                  disabled={
                    !manualDyeSelections[selectedDyeSlot] || !canDyeSelectedSlot
                  }
                  onClick={() => {
                    const selected = manualDyeSelections[selectedDyeSlot];
                    if (!selected) return;
                    setManualDyeSelections((current) =>
                      Object.fromEntries(
                        armorSlots
                          .filter(
                            (slot) => dyeableSlots.has(slot) || current[slot],
                          )
                          .map((slot) => [
                            slot,
                            dyeableSlots.has(slot)
                              ? { ...current[slot], ...selected }
                              : current[slot],
                          ]),
                      ),
                    );
                  }}
                >
                  Apply selected dyes to all armor slots
                </button>
                <button
                  type="button"
                  className="gear-preview__dye-reset"
                  onClick={() =>
                    setManualDyeSelections((current) => {
                      const next = { ...current };
                      delete next[selectedDyeSlot];
                      return next;
                    })
                  }
                >
                  Reset both channels for this slot
                </button>
              </div>
              <label className="gear-preview__dye-search">
                Find a dye
                <input
                  type="search"
                  value={dyeSearch}
                  onChange={(event) => setDyeSearch(event.target.value)}
                  placeholder="Search game dyes"
                />
              </label>
              <div
                className="gear-preview__dye-palette"
                role="group"
                aria-label="Game dye palette"
              >
                {availableDyes.map((dye) => {
                  const selection = manualDyeSelections[selectedDyeSlot];
                  const primary = selection?.primary === dye.id;
                  const secondary = selection?.secondary === dye.id;
                  return (
                    <button
                      type="button"
                      disabled={!canDyeSelectedSlot}
                      aria-pressed={primary || secondary}
                      data-primary={primary}
                      data-secondary={secondary}
                      aria-label={`${dye.name}; left-click for primary dye, right-click for secondary dye`}
                      title={`${dye.name} · Left-click: primary · Right-click: secondary`}
                      key={dye.id}
                      onClick={() =>
                        setManualDyeSelections((current) => ({
                          ...current,
                          [selectedDyeSlot]: {
                            ...current[selectedDyeSlot],
                            primary: dye.id,
                          },
                        }))
                      }
                      onContextMenu={(event) => {
                        event.preventDefault();
                        if (!canDyeSelectedSlot) return;
                        setManualDyeSelections((current) => ({
                          ...current,
                          [selectedDyeSlot]: {
                            ...current[selectedDyeSlot],
                            secondary: dye.id,
                          },
                        }));
                      }}
                      style={{
                        backgroundColor: `rgb(${dye.diffuse[0]}, ${dye.diffuse[1]}, ${dye.diffuse[2]})`,
                      }}
                    />
                  );
                })}
                {!availableDyes.length && (
                  <span>No dyes match this search.</span>
                )}
              </div>
              {!dyeCatalog && (
                <small role="status">Loading the game dye palette…</small>
              )}
              {dyeAssetsRequested && !dyeAssetsReady && (
                <small role="status">
                  Loading game dye masks and material data…
                </small>
              )}
              {selectedDyeItem?.id === '0' && (
                <small>
                  Select or equip an armor item in this slot to preview its dye.
                </small>
              )}
              {dyeAssetsReady &&
                selectedDyeItem?.id !== '0' &&
                !canDyeSelectedSlot && (
                  <small>
                    This item or its visible armor has no supported dye
                    channels.
                  </small>
                )}
            </section>
          </div>
        </aside>
      </section>
      {sameLookOpen && (
        <div
          className="gear-preview__same-look-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setSameLookOpen(false);
              sameLookButtonRef.current?.focus();
            }
          }}
        >
          <section
            className="gear-preview__same-look-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="gear-preview-same-look-title"
            tabIndex={-1}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                event.preventDefault();
                setSameLookOpen(false);
                sameLookButtonRef.current?.focus();
              }
            }}
          >
            <header className="gear-preview__same-look-header">
              <div>
                <h2 id="gear-preview-same-look-title">Same look</h2>
                <p>{careerLabels[previewCareer] ?? previewCareer}</p>
              </div>
              <button
                type="button"
                ref={sameLookCloseRef}
                autoFocus
                onClick={() => {
                  setSameLookOpen(false);
                  sameLookButtonRef.current?.focus();
                }}
              >
                Close
              </button>
            </header>
            <div className="gear-preview__same-look-list">
              {!sameLookRequested && (
                <p>Choose Same look to compare this career's catalogue.</p>
              )}
              {sameLookRequested &&
                sameLookCatalog?.career !== previewCareer &&
                !sameLookCatalogError && (
                  <p role="status">Loading the look catalogue…</p>
                )}
              {sameLookRequested &&
                sameLookCatalog?.career !== previewCareer &&
                sameLookCatalogError && (
                  <p role="status">
                    The look catalogue could not be loaded. Try again after
                    refreshing.
                  </p>
                )}
              {sameLookCatalog?.career === previewCareer &&
                sameLookItemsLoading && (
                  <p role="status">Finding matching items…</p>
                )}
              {sameLookCatalog?.career === previewCareer &&
                sameLookItemsError && (
                  <p role="status">
                    Some matching item details could not be loaded. The
                    available results are shown.
                  </p>
                )}
              {sameLookCatalog?.career === previewCareer &&
                !sameLookSections.length && (
                  <p>Equip an item to find others with the same look.</p>
                )}
              {sameLookCatalog?.career === previewCareer &&
                sameLookSections.map(
                  ({ equipSlot, item, appearance, match, others }) => (
                    <section
                      key={equipSlot}
                      data-slot={equipSlot}
                      data-match-kind={match.kind}
                      data-match-value={String(match.value)}
                    >
                      <h3>
                        {slotLabels[equipSlot] ?? equipSlot} · {others.length}{' '}
                        other {others.length === 1 ? 'item' : 'items'} with this
                        look
                      </h3>
                      {appearance && appearance.id !== item.id && (
                        <p>Appearance: {appearance.name}</p>
                      )}
                      <ul>
                        <li className="gear-preview__same-look-worn">
                          {item.iconUrl && (
                            <img
                              src={item.iconUrl}
                              alt=""
                              width={36}
                              height={36}
                            />
                          )}
                          <strong>{item.name}</strong>
                          <span>
                            Worn · item {item.id} ·{' '}
                            {item.itemSet?.name ?? 'Set not indexed'}
                          </span>
                          <nav aria-label={`${item.name} links`}>
                            <a
                              href={`https://maartenson.net/ror_item_finder.html?id=${item.id}`}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              Item Finder
                            </a>
                            <a
                              href={`https://killboard.returnofreckoning.com/item/${item.id}`}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              Killboard
                            </a>
                          </nav>
                        </li>
                        {others.map((other) => (
                          <li key={other.id}>
                            {other.iconUrl && (
                              <img
                                src={other.iconUrl}
                                alt=""
                                width={36}
                                height={36}
                              />
                            )}
                            <strong>{other.name}</strong>
                            <span>
                              {other.itemSet?.name ?? 'Set not indexed'} · Item
                              level {other.itemLevel ?? 'unknown'} · Rank{' '}
                              {other.levelRequirement ?? 'unknown'}
                            </span>
                            <nav aria-label={`${other.name} links`}>
                              <a
                                href={`https://maartenson.net/ror_item_finder.html?id=${other.id}`}
                                target="_blank"
                                rel="noopener noreferrer"
                              >
                                Item Finder
                              </a>
                              <a
                                href={`https://killboard.returnofreckoning.com/item/${other.id}`}
                                target="_blank"
                                rel="noopener noreferrer"
                              >
                                Killboard
                              </a>
                            </nav>
                          </li>
                        ))}
                      </ul>
                    </section>
                  ),
                )}
            </div>
            <footer>
              <button
                type="button"
                disabled={sameLookItemsLoading || !sameLookSections.length}
                onClick={downloadSameLookList}
              >
                Download text
              </button>
            </footer>
          </section>
        </div>
      )}
    </>
  );
};
