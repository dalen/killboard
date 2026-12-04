import { describe, expect, it } from 'vitest';
import {
  MAP_SIZE,
  heatmapCellToLatLng,
  worldToLatLng,
} from '@/components/map/coordinates';
import {
  activityJournalLinks,
  chapterJournalLink,
  exitDirection,
  groupZonePoints,
  isLiveEventActive,
  publicQuestLayerKey,
  splitObjectiveName,
} from '@/components/zone/zonePoints';
import type {
  ChapterPoint,
  ObjectivePoint,
  ZoneJournalEntry,
  ZoneMapPoint,
} from '@/components/zone/zonePoints';
import {
  LandmarkImportance,
  PublicQuestDifficulty,
  Realm,
} from '@/__generated__/graphql';

const fullZone = {
  nwCornerX: 0,
  nwCornerY: 0,
  seCornerX: 65535,
  seCornerY: 65535,
};

describe('worldToLatLng', () => {
  it('maps the zone corners to the map corners', () => {
    expect(worldToLatLng(0, 0, fullZone)).toEqual([-0, 0]);
    expect(worldToLatLng(65535, 65535, fullZone)).toEqual([
      -MAP_SIZE,
      MAP_SIZE,
    ]);
  });

  it('accounts for the map setup offset', () => {
    const setup = {
      nwCornerX: 1000,
      nwCornerY: 2000,
      seCornerX: 3000,
      seCornerY: 4000,
    };
    expect(worldToLatLng(2000, 3000, setup)).toEqual([
      -MAP_SIZE / 2,
      MAP_SIZE / 2,
    ]);
  });

  it('does not divide by zero for an empty map setup', () => {
    const [lat, lng] = worldToLatLng(5, 5, {
      nwCornerX: 0,
      nwCornerY: 0,
      seCornerX: 0,
      seCornerY: 0,
    });
    expect(Number.isFinite(lat) && Number.isFinite(lng)).toBe(true);
  });
});

describe('Public Quest map layers', () => {
  it.each([
    [Realm.Order, 'publicQuestsOrder'],
    [Realm.Destruction, 'publicQuestsDestruction'],
    [Realm.Neutral, 'publicQuestsNeutral'],
    [null, 'publicQuestsNeutral'],
    [undefined, 'publicQuestsNeutral'],
  ] as const)('groups %s into %s', (realm, expected) => {
    expect(publicQuestLayerKey(realm)).toBe(expected);
  });
});

describe('heatmapCellToLatLng', () => {
  it('returns the centre of the grid cell', () => {
    expect(heatmapCellToLatLng(0, 0)).toEqual([-2, 2]);
    expect(heatmapCellToLatLng(63, 63)).toEqual([-254, 254]);
  });
});

const entries: ZoneJournalEntry[] = [
  {
    id: '421',
    name: 'Kazad Gromar',
    title: 'Chapter 15',
    area: { name: 'Kazad Gromar' },
    storyline: { id: '4', name: 'Dwarf Storyline' },
    activities: [
      { id: '333', name: 'Plague Mist Vale', activityType: 'Public Quest' },
    ],
  },
  {
    id: '429',
    name: "Gharvin's Brace Warcamp",
    title: 'Warcamp',
    area: { name: "Gharvin's Brace Warcamp" },
    storyline: { id: '4', name: 'Dwarf Storyline' },
    activities: [
      { id: '334', name: 'Hardwater Falls', activityType: 'Objective' },
    ],
  },
  {
    id: '129',
    name: "Krung's Scrappin' Spot",
    title: 'Warcamp',
    area: { name: "Krung's Scrappin' Spot Warcamp" },
    storyline: { id: '1', name: 'Greenskin Storyline' },
    activities: [
      { id: '82', name: 'Hardwater Falls', activityType: 'Objective' },
    ],
  },
];

const position = { zoneId: 208, x: 100, y: 100 };

describe('journal links', () => {
  it('links a chapter hub to its war journal entry by area name', () => {
    const chapter = {
      __typename: 'ChapterMapPoint',
      index: 0,
      name: 'Kazad Gromar',
      position,
      chapterNumber: 15,
      realm: Realm.Order,
      rankMin: 30,
      rankMax: 31,
      mapIcon: 1003,
    } satisfies ChapterPoint;
    expect(chapterJournalLink(entries, chapter)).toEqual({
      to: '/storylines/4/421',
      storyline: 'Dwarf Storyline',
    });
  });

  it("links an objective to each realm's warcamp activity", () => {
    expect(
      activityJournalLinks(entries, 'Objective', 'Hardwater Falls'),
    ).toEqual([
      { to: '/storylines/4/429/334', storyline: 'Dwarf Storyline' },
      { to: '/storylines/1/129/82', storyline: 'Greenskin Storyline' },
    ]);
  });

  it('only matches activities of the requested type', () => {
    expect(
      activityJournalLinks(entries, 'Objective', 'Plague Mist Vale'),
    ).toEqual([]);
  });
});

const objective = (name: string, objectiveName?: string): ObjectivePoint => ({
  __typename: 'BattlefieldObjectiveMapPoint',
  index: 1,
  name,
  position,
  mapIcon: null,
  objective: objectiveName ? { id: '1', name: objectiveName } : null,
});

describe('splitObjectiveName', () => {
  it('separates the objective from its bonus', () => {
    expect(
      splitObjectiveName(
        objective("Hardwater Falls: Artisan's Gift", 'Hardwater Falls'),
      ),
    ).toEqual({ name: 'Hardwater Falls', bonus: "Artisan's Gift" });
  });

  it('falls back to the map point name', () => {
    expect(
      splitObjectiveName(objective('Gromril Junction: Healing Boon')),
    ).toEqual({
      name: 'Gromril Junction',
      bonus: 'Healing Boon',
    });
    expect(splitObjectiveName(objective('Mandred'))).toEqual({
      name: 'Mandred',
      bonus: undefined,
    });
  });
});

const keep = (index: number, name: string, zoneId: number): ZoneMapPoint => ({
  __typename: 'KeepMapPoint',
  index,
  name,
  position: { ...position, zoneId },
  mapIcon: null,
  keep: {
    id: String(index),
    name,
    realm: Realm.Order,
    currentRealm: Realm.Order,
  },
});

describe('groupZonePoints', () => {
  const now = new Date('2026-06-01T00:00:00Z');
  const points: ZoneMapPoint[] = [
    {
      __typename: 'PublicQuestMapPoint',
      index: 1,
      name: 'Running Event PQ',
      position,
      id: '1',
      realm: null,
      difficulty: PublicQuestDifficulty.Easy,
      rankMin: 1,
      rankMax: 40,
      playersMin: 1,
      playersMax: 6,
      liveEvent: {
        name: 'Event',
        startTime: '2026-05-01T00:00:00Z',
        endTime: '2026-07-01T00:00:00Z',
      },
    },
    {
      __typename: 'LandmarkMapPoint',
      index: 2,
      name: 'Old Event Landmark',
      position,
      importance: LandmarkImportance.Minor,
      mapIcon: 1005,
      liveEvent: {
        name: 'Old Event',
        startTime: '2025-01-01T00:00:00Z',
        endTime: '2025-02-01T00:00:00Z',
      },
    },
    {
      __typename: 'ZoneTransitionMapPoint',
      index: 3,
      name: 'To Stonewatch',
      position,
      toZone: { id: '10', name: 'Stonewatch' },
    },
    {
      __typename: 'ZoneTransitionMapPoint',
      index: 4,
      name: 'To Stonewatch',
      position,
      toZone: { id: '10', name: 'Stonewatch' },
    },
  ];

  it('hides points for live events that are not running', () => {
    const grouped = groupZonePoints(points, '208', now);
    expect(grouped.publicQuests.map((p) => p.name)).toEqual([
      'Running Event PQ',
    ]);
    expect(grouped.landmarks).toEqual([]);
  });

  it('keeps every exit, as the game draws an arrow for each', () => {
    expect(groupZonePoints(points, '208', now).zoneExits).toHaveLength(2);
  });

  it("leaves out the pair zone's points, which lie in that zone", () => {
    const grouped = groupZonePoints(
      [keep(32, 'Well of Qhaysh', 208), keep(35, "Ghrond's Sacristy", 202)],
      '208',
      now,
    );
    expect(grouped.keeps.map((p) => p.name)).toEqual(['Well of Qhaysh']);
  });

  it('treats points without a live event as always active', () => {
    expect(isLiveEventActive(null, now)).toBe(true);
  });
});

describe('exitDirection', () => {
  it('points past the map edge the exit lies on', () => {
    expect(exitDirection({ x: 0, y: 30000 })).toBe('west');
    expect(exitDirection({ x: 65535, y: 30000 })).toBe('east');
    expect(exitDirection({ x: 30000, y: 0 })).toBe('north');
    expect(exitDirection({ x: 30000, y: 65535 })).toBe('south');
  });

  it('points north from inside the map, as the game does', () => {
    expect(exitDirection({ x: 1600, y: 29800 })).toBe('north');
  });
});
