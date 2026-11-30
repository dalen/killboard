import { describe, expect, it } from 'vitest';
import { print } from 'graphql';
import { SEARCH } from '@/pages/Search';
import {
  getSearchResultIcon,
  getSearchResultLink,
  type SearchResult,
} from '@/pages/searchResults';

const result = (
  __typename: string,
  extra: Record<string, unknown> = {},
): SearchResult =>
  ({ id: '42', name: 'Example', __typename, ...extra }) as SearchResult;

describe('search result navigation', () => {
  it('opens a matching existing instance page', () => {
    expect(getSearchResultLink(result('Instance'))).toBe('/instance/42');
  });

  it('opens a War Journal entry within its storyline', () => {
    expect(
      getSearchResultLink(
        result('WarJournalEntry', { storyline: { id: '7' } }),
      ),
    ).toBe('/storylines/7/42');
  });

  it('opens a War Journal storyline directly', () => {
    expect(getSearchResultLink(result('WarJournalStoryline'))).toBe(
      '/storylines/42',
    );
  });

  it('opens the existing event calendar for a live event result', () => {
    expect(getSearchResultLink(result('LiveEvent'))).toBe('/events');
  });

  it.each(['LandmarkMapPoint', 'WarcampMapPoint'])(
    'opens the containing zone for a %s result',
    (type) => {
      expect(
        getSearchResultLink(
          result(type, { position: { zone: { id: '105', name: 'Praag' } } }),
        ),
      ).toBe('/zone/105');
    },
  );

  it('leaves a map point unlinked when its zone is missing', () => {
    expect(
      getSearchResultLink(
        result('LandmarkMapPoint', { position: { zone: null } }),
      ),
    ).toBeNull();
  });
});

describe('new searchable result categories', () => {
  it.each([
    ['Instance', 'Instance'],
    ['LandmarkMapPoint', 'Landmark'],
    ['LiveEvent', 'Live event'],
    ['WarJournalEntry', 'War Journal entry'],
    ['WarJournalStoryline', 'War Journal storyline'],
    ['WarcampMapPoint', 'War camp'],
  ])('provides an icon for %s', (type) => {
    expect(getSearchResultIcon(result(type))).toBeTruthy();
  });

  it('does not request the broken LiveEvent ID resolver for every result', () => {
    const query = print(SEARCH);
    expect(query).not.toMatch(/nodes\s*\{\s*__typename\s+id\b/);
    expect(query).not.toMatch(/\.\.\. on LiveEvent\s*\{\s*id\b/);
  });
});
