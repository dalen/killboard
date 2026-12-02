import { describe, expect, it } from 'vitest';
import {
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
