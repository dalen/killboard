import { gql } from '@apollo/client';
import type {
  GetZoneQuery,
  ZoneMapPointsFragment,
} from '@/__generated__/graphql';
import { Realm } from '@/__generated__/graphql';

/**
 * What a zone's map shows of each of its points (ZoneOverviewMap). On Zone
 * rather than MapPoint, an interface, which Apollo's cache can't match a
 * fragment on without being told its types.
 */
export const ZONE_MAP_POINTS = gql`
  fragment ZoneMapPoints on Zone {
    mapPoints {
      __typename
      index
      name
      position {
        zoneId
        x
        y
      }
      ... on ChapterMapPoint {
        chapterNumber
        realm
        rankMin
        rankMax
        mapIcon
      }
      ... on WarcampMapPoint {
        realm
        mapIcon
      }
      ... on PublicQuestMapPoint {
        id
        realm
        difficulty
        rankMin
        rankMax
        playersMin
        playersMax
        liveEvent {
          name
          startTime
          endTime
        }
      }
      ... on BattlefieldObjectiveMapPoint {
        mapIcon
        objective {
          id
          name
        }
      }
      ... on KeepMapPoint {
        mapIcon
        keep {
          id
          name
          realm
          currentRealm
        }
      }
      ... on LandmarkMapPoint {
        importance
        mapIcon
        liveEvent {
          name
          startTime
          endTime
        }
      }
      ... on ZoneTransitionMapPoint {
        toZone {
          id
          name
        }
      }
    }
  }
`;

export type ZoneData = NonNullable<GetZoneQuery['zone']>;
export type ZoneMapPoint = ZoneMapPointsFragment['mapPoints'][number];
export type ZoneJournalEntry = ZoneData['warJournalEntries'][number];

export type ChapterPoint = Extract<
  ZoneMapPoint,
  { __typename: 'ChapterMapPoint' }
>;
export type WarcampPoint = Extract<
  ZoneMapPoint,
  { __typename: 'WarcampMapPoint' }
>;
export type PublicQuestPoint = Extract<
  ZoneMapPoint,
  { __typename: 'PublicQuestMapPoint' }
>;
export type ObjectivePoint = Extract<
  ZoneMapPoint,
  { __typename: 'BattlefieldObjectiveMapPoint' }
>;
export type KeepPoint = Extract<ZoneMapPoint, { __typename: 'KeepMapPoint' }>;
export type LandmarkPoint = Extract<
  ZoneMapPoint,
  { __typename: 'LandmarkMapPoint' }
>;
export type ZoneExitPoint = Extract<
  ZoneMapPoint,
  { __typename: 'ZoneTransitionMapPoint' }
>;

export type ZoneLayerKey =
  | 'creatureSpawns'
  | 'chapters'
  | 'warcamps'
  | 'publicQuestsOrder'
  | 'publicQuestsDestruction'
  | 'publicQuestsNeutral'
  | 'objectives'
  | 'keeps'
  | 'landmarks'
  | 'services'
  | 'zoneExits';

export type PublicQuestLayerKey = Extract<
  ZoneLayerKey,
  'publicQuestsOrder' | 'publicQuestsDestruction' | 'publicQuestsNeutral'
>;

export const publicQuestLayerKey = (
  realm: Realm | null | undefined,
): PublicQuestLayerKey => {
  if (realm === Realm.Order) return 'publicQuestsOrder';
  if (realm === Realm.Destruction) return 'publicQuestsDestruction';
  return 'publicQuestsNeutral';
};

export type GroupedZonePoints = {
  chapters: ChapterPoint[];
  warcamps: WarcampPoint[];
  publicQuests: PublicQuestPoint[];
  objectives: ObjectivePoint[];
  keeps: KeepPoint[];
  landmarks: LandmarkPoint[];
  zoneExits: ZoneExitPoint[];
};

/** Stable key for a map point, shared by its marker and list entry. */
export const pointKey = (point: ZoneMapPoint): string =>
  `${point.__typename}-${point.index}`;

type LiveEventWindow =
  | { startTime: string; endTime: string }
  | null
  | undefined;

/** Live event points are only shown while their event is running. */
export const isLiveEventActive = (
  liveEvent: LiveEventWindow,
  now: Date = new Date(),
): boolean =>
  liveEvent == null ||
  (new Date(liveEvent.startTime) <= now && new Date(liveEvent.endTime) >= now);

const byName = <T extends { name: string }>(a: T, b: T): number =>
  a.name.localeCompare(b.name);

/**
 * A zone map's points by layer. A tier 2 or 3 zone's map also lists its pair
 * zone's keeps and objectives, in that zone's coordinates; the game places
 * them past the map's edge, so they are left out here too.
 */
export const groupZonePoints = (
  points: readonly ZoneMapPoint[],
  zoneId: string,
  now: Date = new Date(),
): GroupedZonePoints => {
  const grouped: GroupedZonePoints = {
    chapters: [],
    warcamps: [],
    publicQuests: [],
    objectives: [],
    keeps: [],
    landmarks: [],
    zoneExits: [],
  };
  for (const point of points) {
    if (String(point.position.zoneId) !== zoneId) continue;
    switch (point.__typename) {
      case 'ChapterMapPoint':
        grouped.chapters.push(point);
        break;
      case 'WarcampMapPoint':
        grouped.warcamps.push(point);
        break;
      case 'PublicQuestMapPoint':
        if (isLiveEventActive(point.liveEvent, now)) {
          grouped.publicQuests.push(point);
        }
        break;
      case 'BattlefieldObjectiveMapPoint':
        grouped.objectives.push(point);
        break;
      case 'KeepMapPoint':
        grouped.keeps.push(point);
        break;
      case 'LandmarkMapPoint':
        if (isLiveEventActive(point.liveEvent, now)) {
          grouped.landmarks.push(point);
        }
        break;
      case 'ZoneTransitionMapPoint':
        grouped.zoneExits.push(point);
        break;
      default:
        break;
    }
  }
  grouped.chapters.sort((a, b) => a.chapterNumber - b.chapterNumber);
  grouped.publicQuests.sort(
    (a, b) => a.rankMin - b.rankMin || a.name.localeCompare(b.name),
  );
  grouped.warcamps.sort(byName);
  grouped.objectives.sort(byName);
  grouped.keeps.sort(byName);
  grouped.landmarks.sort(
    (a, b) =>
      // Major landmarks first
      a.importance.localeCompare(b.importance) || a.name.localeCompare(b.name),
  );
  return grouped;
};

/** "30–31", or just "38" when the range is a single rank. */
export const formatRankRange = (
  min: number,
  max: number | null | undefined,
): string => (max == null || max === min ? `${min}` : `${min}–${max}`);

export type JournalLink = {
  /** Route to the storyline entry or activity. */
  to: string;
  /** Name of the storyline it belongs to, e.g. "Dwarf Storyline". */
  storyline: string;
};

const entryLink = (entry: ZoneJournalEntry): JournalLink => ({
  to: `/storylines/${entry.storyline.id}/${entry.id}`,
  storyline: entry.storyline.name,
});

/** War journal entry for a chapter hub on the map. */
export const chapterJournalLink = (
  entries: readonly ZoneJournalEntry[],
  point: ChapterPoint,
): JournalLink | undefined => {
  const entry =
    entries.find((e) => e.area?.name === point.name) ??
    entries.find((e) => e.title === `Chapter ${point.chapterNumber}`);
  return entry ? entryLink(entry) : undefined;
};

/** War journal entry for a warcamp on the map. */
export const warcampJournalLink = (
  entries: readonly ZoneJournalEntry[],
  point: WarcampPoint,
): JournalLink | undefined => {
  const entry = entries.find(
    (e) =>
      e.title === 'Warcamp' &&
      (e.area?.name?.startsWith(point.name) || e.name.startsWith(point.name)),
  );
  return entry ? entryLink(entry) : undefined;
};

/**
 * War journal activities with the given type and name. Battlefield
 * objectives and keeps are listed once in each realm's warcamp entry, so
 * this can return one link per storyline.
 */
export const activityJournalLinks = (
  entries: readonly ZoneJournalEntry[],
  activityType: 'Public Quest' | 'Objective',
  name: string,
): JournalLink[] =>
  entries.flatMap((entry) =>
    entry.activities
      .filter((a) => a.activityType === activityType && a.name === name)
      .map((activity) => ({
        to: `/storylines/${entry.storyline.id}/${entry.id}/${activity.id}`,
        storyline: entry.storyline.name,
      })),
  );

/** What journalEntryPoints needs of a war journal entry. */
export type JournalEntryForMap = {
  name: string;
  title?: string | null;
  area?: { name?: string | null } | null;
  activities: readonly { name: string; activityType: string }[];
};

/**
 * The points on a zone's map that a war journal entry is about: its chapter
 * hub or warcamp, and the public quests, battlefield objectives and keeps its
 * activities name. Matched by name, as the zone page links them the other way.
 */
export const journalEntryPoints = (
  points: GroupedZonePoints,
  entry: JournalEntryForMap,
): GroupedZonePoints => {
  const activityNames = (type: string): Set<string> =>
    new Set(
      entry.activities
        .filter((a) => a.activityType === type)
        .map((a) => a.name),
    );
  const publicQuests = activityNames('Public Quest');
  const objectives = activityNames('Objective');
  const areaName = entry.area?.name;

  let chapters = points.chapters.filter((point) => point.name === areaName);
  // Chapter numbers can repeat between the realms in a zone, so the number is
  // only used when it picks out a single hub.
  const chapterNumber = /^Chapter (\d+)$/.exec(entry.title ?? '')?.[1];
  if (chapters.length === 0 && chapterNumber != null) {
    const byNumber = points.chapters.filter(
      (point) => point.chapterNumber === Number(chapterNumber),
    );
    if (byNumber.length === 1) chapters = byNumber;
  }

  return {
    chapters,
    warcamps:
      entry.title === 'Warcamp'
        ? points.warcamps.filter(
            (point) =>
              areaName?.startsWith(point.name) ||
              entry.name.startsWith(point.name),
          )
        : [],
    publicQuests: points.publicQuests.filter((point) =>
      publicQuests.has(point.name),
    ),
    objectives: points.objectives.filter((point) =>
      objectives.has(splitObjectiveName(point).name),
    ),
    keeps: points.keeps.filter((point) =>
      objectives.has(point.keep?.name ?? point.name),
    ),
    landmarks: [],
    zoneExits: [],
  };
};

export const hasZonePoints = (points: GroupedZonePoints): boolean =>
  Object.values(points).some((layer) => layer.length > 0);

/** "Hardwater Falls: Artisan's Gift" → objective "Hardwater Falls", buff "Artisan's Gift". */
export const splitObjectiveName = (
  point: ObjectivePoint,
): { name: string; bonus?: string } => {
  const name = point.objective?.name ?? point.name.split(':')[0].trim();
  const bonus = point.name.startsWith(`${name}:`)
    ? point.name.slice(name.length + 1).trim()
    : undefined;
  return { name, bonus: bonus || undefined };
};

export type ExitDirection = 'west' | 'east' | 'north' | 'south';

/**
 * Which way a zone exit's arrow points, as the game's world map picks it
 * (EA_Window_WorldMap.CreateZoneTransitionPoints): by the map edge the exit
 * lies on, and north for one inside the map.
 */
export const exitDirection = ({
  x,
  y,
}: {
  x: number;
  y: number;
}): ExitDirection => {
  if (x === 0) return 'west';
  if (x === 65535) return 'east';
  if (y === 65535) return 'south';
  return 'north';
};
