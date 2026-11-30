import { describe, expect, it } from 'vitest';
import {
  getActivityChartPoints,
  isDailyPeakRange,
} from './killActivityData';

type Point = {
  hour: string;
  order: number;
  destruction: number;
  total: number;
};

describe('Kill Activity chart aggregation', () => {
  it('keeps ranges up to 24 hours hourly', () => {
    expect(isDailyPeakRange(24 * 60 * 60 * 1000)).toBe(false);
    expect(isDailyPeakRange(24 * 60 * 60 * 1000 + 1)).toBe(true);

    const points: Point[] = [
      { hour: '2026-11-29T10:00:00.000Z', order: 3, destruction: 4, total: 8 },
      { hour: '2026-11-29T11:00:00.000Z', order: 1, destruction: 2, total: 4 },
    ];

    expect(getActivityChartPoints(points, false, (point) => point.hour)).toEqual(
      points,
    );
  });

  it('keeps the whole hourly point with the highest total for each display date', () => {
    const points: Point[] = [
      { hour: '2026-11-29T10:00:00.000Z', order: 3, destruction: 4, total: 8 },
      { hour: '2026-11-29T11:00:00.000Z', order: 1, destruction: 2, total: 9 },
      { hour: '2026-11-30T10:00:00.000Z', order: 5, destruction: 1, total: 7 },
      { hour: '2026-11-30T11:00:00.000Z', order: 1, destruction: 1, total: 3 },
    ];

    const peaks = getActivityChartPoints(
      points,
      true,
      (point) => point.hour.slice(0, 10),
    );

    expect(peaks).toEqual([points[1], points[2]]);
    expect(peaks[0]).toMatchObject({
      hour: '2026-11-29T11:00:00.000Z',
      order: 1,
      destruction: 2,
      total: 9,
    });
    expect(peaks[1]).toMatchObject({
      hour: '2026-11-30T10:00:00.000Z',
      order: 5,
      destruction: 1,
      total: 7,
    });
  });

  it('groups by the client supplied display date and keeps the first point on ties', () => {
    const points: Point[] = [
      { hour: '2026-11-29T23:00:00.000Z', order: 1, destruction: 2, total: 5 },
      { hour: '2026-11-30T00:00:00.000Z', order: 2, destruction: 3, total: 5 },
      { hour: '2026-11-30T01:00:00.000Z', order: 1, destruction: 1, total: 2 },
    ];

    const localDateKeys: Record<string, string> = {
      '2026-11-29T23:00:00.000Z': '2026-11-30',
      '2026-11-30T00:00:00.000Z': '2026-11-30',
      '2026-11-30T01:00:00.000Z': '2026-11-30',
    };

    expect(
      getActivityChartPoints(
        points,
        true,
        (point) => localDateKeys[point.hour],
      ),
    ).toEqual([points[0]]);
    expect(points).toHaveLength(3);
  });
});
