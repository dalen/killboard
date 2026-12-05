import { EquipSlot } from '@/__generated__/graphql';
import { describe, expect, it } from 'vitest';
import { nextTrophyPoint, placePreviewTrophies } from './trophyPlacement';

const points = [0, 1, 2, 3].map((index) => ({ location: 1, index }));

describe('Gear Preview trophy placement', () => {
  it('preserves recorded positions before assigning newly equipped trophies', () => {
    const placements = placePreviewTrophies(
      [
        { slot: EquipSlot.Trophy1, autoPlace: true },
        { slot: EquipSlot.Trophy2, point: points[0], autoPlace: false },
        { slot: EquipSlot.Trophy3, autoPlace: true },
      ],
      points,
    );
    expect(placements.get(EquipSlot.Trophy1)).toEqual(points[1]);
    expect(placements.get(EquipSlot.Trophy2)).toEqual(points[0]);
    expect(placements.get(EquipSlot.Trophy3)).toEqual(points[2]);
  });

  it('wraps in either direction across the supplied unoccupied sockets', () => {
    const options = [points[0], points[3]];
    expect(nextTrophyPoint(options, points[2], 1)).toEqual(points[3]);
    expect(nextTrophyPoint(options, points[2], -1)).toEqual(points[0]);
    expect(nextTrophyPoint(options, points[3], 1)).toEqual(points[0]);
    expect(nextTrophyPoint(options, points[0], -1)).toEqual(points[3]);
    expect(nextTrophyPoint([], points[0], 1)).toBeUndefined();
  });
});
