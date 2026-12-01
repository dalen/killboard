import { describe, expect, it } from 'vitest';
import {
  groupZonePoints,
  hasZonePoints,
  journalEntryPoints,
} from '@/components/zone/zonePoints';
import type { ZoneMapPoint } from '@/components/zone/zonePoints';
import { PublicQuestDifficulty, Realm } from '@/__generated__/graphql';

const position = { zoneId: 9, x: 100, y: 100 };

const chapter = (
  index: number,
  name: string,
  chapterNumber: number,
): ZoneMapPoint => ({
  __typename: 'ChapterMapPoint',
  index,
  name,
  position,
  chapterNumber,
  realm: Realm.Order,
  rankMin: 30,
  rankMax: 31,
  mapIcon: 1003,
});

const publicQuest = (index: number, name: string): ZoneMapPoint => ({
  __typename: 'PublicQuestMapPoint',
  index,
  name,
  position,
  id: String(index),
  realm: Realm.Order,
  difficulty: PublicQuestDifficulty.Easy,
  rankMin: 30,
  rankMax: 31,
  playersMin: 2,
  playersMax: 3,
  liveEvent: null,
});

const zonePoints = groupZonePoints(
  [
    chapter(0, 'Kazad Gromar', 15),
    chapter(1, 'Hungry Troll Pub', 16),
    {
      __typename: 'WarcampMapPoint',
      index: 2,
      name: "Gharvin's Brace",
      position,
      realm: null,
      mapIcon: 1051,
    },
    publicQuest(3, 'Plague Mist Vale'),
    publicQuest(4, 'Ambush Pass'),
    publicQuest(5, 'The Sealed Tower'),
    {
      __typename: 'BattlefieldObjectiveMapPoint',
      index: 6,
      name: "Hardwater Falls: Artisan's Gift",
      position,
      mapIcon: null,
      objective: { id: '153', name: 'Hardwater Falls' },
    },
    {
      __typename: 'KeepMapPoint',
      index: 7,
      name: 'Karaz Drengi',
      position,
      mapIcon: null,
      keep: {
        id: '5',
        name: 'Karaz Drengi',
        realm: Realm.Order,
        currentRealm: Realm.Order,
      },
    },
  ],
  '9',
);

const names = (points: { name: string }[]): string[] =>
  points.map((p) => p.name);

describe('journalEntryPoints', () => {
  it("finds a chapter's hub and its public quests", () => {
    const points = journalEntryPoints(zonePoints, {
      name: 'Kazad Gromar',
      title: 'Chapter 15',
      area: { name: 'Kazad Gromar' },
      activities: [
        { name: 'Plague Mist Vale', activityType: 'Public Quest' },
        { name: 'Ambush Pass', activityType: 'Public Quest' },
      ],
    });
    expect(names(points.chapters)).toEqual(['Kazad Gromar']);
    expect(names(points.publicQuests)).toEqual([
      'Ambush Pass',
      'Plague Mist Vale',
    ]);
    expect(points.warcamps).toEqual([]);
    expect(points.objectives).toEqual([]);
  });

  it('falls back to a unique chapter number when the area name differs', () => {
    const points = journalEntryPoints(zonePoints, {
      name: 'The Conquest of Grung Grimaz',
      title: 'Chapter 16',
      area: { name: 'Somewhere else' },
      activities: [],
    });
    expect(names(points.chapters)).toEqual(['Hungry Troll Pub']);
  });

  it('finds a warcamp and its objectives and keeps', () => {
    const points = journalEntryPoints(zonePoints, {
      name: "Gharvin's Brace Warcamp",
      title: 'Warcamp',
      area: { name: "Gharvin's Brace Warcamp" },
      activities: [
        { name: 'Hardwater Falls', activityType: 'Objective' },
        { name: 'Karaz Drengi', activityType: 'Objective' },
      ],
    });
    expect(names(points.warcamps)).toEqual(["Gharvin's Brace"]);
    expect(names(points.objectives)).toEqual([
      "Hardwater Falls: Artisan's Gift",
    ]);
    expect(names(points.keeps)).toEqual(['Karaz Drengi']);
    expect(points.chapters).toEqual([]);
  });

  it('finds nothing for an entry without places on the map', () => {
    const points = journalEntryPoints(zonePoints, {
      name: 'Kadrin Valley, Thunder Mountain & Black Crag',
      title: 'Open RvR - Tier 4',
      area: { name: 'ORvR' },
      activities: [],
    });
    expect(hasZonePoints(points)).toBe(false);
    expect(hasZonePoints(zonePoints)).toBe(true);
  });
});
