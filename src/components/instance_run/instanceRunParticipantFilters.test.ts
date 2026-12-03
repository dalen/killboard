import { describe, expect, it } from 'vitest';
import {
  getInstanceRunParticipantCountFilters,
  getParticipantCountBounds,
  hasInvalidParticipantCountRange,
} from './instanceRunParticipantFilters';

describe('Instance Runs recorded participant filters', () => {
  it('filters to a minimum participant count', () => {
    expect(
      getInstanceRunParticipantCountFilters(
        new URLSearchParams('participantsMin=4'),
      ),
    ).toEqual({ scoreboardEntryCount: { gte: 4 } });
  });

  it('filters to a maximum participant count', () => {
    expect(
      getInstanceRunParticipantCountFilters(
        new URLSearchParams('participantsMax=6'),
      ),
    ).toEqual({ scoreboardEntryCount: { lte: 6 } });
  });

  it('combines both bounds without changing unrelated URL parameters', () => {
    const search = new URLSearchParams(
      'period=30&participantsMin=2&participantsMax=6',
    );

    expect(getParticipantCountBounds(search)).toEqual({
      minimum: 2,
      maximum: 6,
    });
    expect(getInstanceRunParticipantCountFilters(search)).toEqual({
      scoreboardEntryCount: { gte: 2, lte: 6 },
    });
    expect(search.get('period')).toBe('30');
  });

  it.each(['0', '-1', '2.5', 'many'])('rejects invalid minimum %s', (value) => {
    const search = new URLSearchParams(`participantsMin=${value}`);
    expect(hasInvalidParticipantCountRange(search)).toBe(true);
    expect(getInstanceRunParticipantCountFilters(search)).toEqual({});
  });

  it('rejects a minimum above the maximum', () => {
    const search = new URLSearchParams('participantsMin=7&participantsMax=3');

    expect(hasInvalidParticipantCountRange(search)).toBe(true);
    expect(getInstanceRunParticipantCountFilters(search)).toEqual({});
  });

  it('omits the server filter when both bounds are empty', () => {
    expect(
      getInstanceRunParticipantCountFilters(new URLSearchParams()),
    ).toEqual({});
  });
});
