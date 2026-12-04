import { describe, expect, it } from 'vitest';
import {
  getGuildOverviewCountChange,
  getGuildOverviewDateWindows,
  getGuildOverviewPeriod,
  withGuildOverviewPeriod,
} from './guildOverviewPeriod';

describe('Guild Overview period URL state', () => {
  it.each([
    ['period=7', 7],
    ['period=30', 30],
    ['period=90', 90],
  ])('reads %s', (query, expected) => {
    expect(getGuildOverviewPeriod(new URLSearchParams(query))).toBe(expected);
  });

  it.each([new URLSearchParams(), new URLSearchParams('period=all')])(
    'defaults invalid or missing periods to 30 days',
    (search) => {
      expect(getGuildOverviewPeriod(search)).toBe(30);
    },
  );

  it('updates the period while preserving other URL parameters', () => {
    const current = new URLSearchParams('period=7&sort=name&tab=overview');

    const next = withGuildOverviewPeriod(current, 90);

    expect(next.get('period')).toBe('90');
    expect(next.get('sort')).toBe('name');
    expect(next.get('tab')).toBe('overview');
    expect(current.get('period')).toBe('7');
  });
});

describe('Guild Overview previous-period comparison', () => {
  it.each([
    [7, '2026-11-18T12:00:00.000Z', '2026-11-25T12:00:00.000Z'],
    [30, '2026-10-03T12:00:00.000Z', '2026-11-02T12:00:00.000Z'],
    [90, '2026-06-05T12:00:00.000Z', '2026-09-03T12:00:00.000Z'],
  ] as const)(
    'builds adjoining %i-day windows ending at the supplied time',
    (period, previousFrom, from) => {
      expect(
        getGuildOverviewDateWindows(
          period,
          new Date('2026-12-02T12:00:00.000Z'),
        ),
      ).toEqual({
        previousFrom,
        from,
        to: '2026-12-02T12:00:00.000Z',
      });
    },
  );

  it.each([
    [15, 10, '+5'],
    [10, 15, '-5'],
    [10, 10, '0'],
  ])(
    'formats the signed change from %i to %i',
    (current, previous, expected) => {
      expect(getGuildOverviewCountChange(current, previous)).toBe(expected);
    },
  );
});
