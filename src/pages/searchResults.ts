import type { SearchQuery } from '@/__generated__/graphql';

export type SearchResult = NonNullable<
  NonNullable<SearchQuery['search']>['nodes']
>[number];

export type ResultZone = { id: string; name: string } | null | undefined;

// The zone for searchable map points that have no dedicated detail route.
export const getSearchResultZone = (result: SearchResult): ResultZone => {
  switch (result.__typename) {
    case 'Keep':
    case 'BattlefieldObjective':
    case 'PublicQuest':
    case 'LandmarkMapPoint':
    case 'WarcampMapPoint':
      return result.position.zone;
    case 'Instance':
      return result.zone;
    default:
      return null;
  }
};

export const getSearchResultLink = (result: SearchResult): string | null => {
  switch (result.__typename) {
    case 'Character':
      return `/character/${result.id}`;
    case 'Guild':
      return `/guild/${result.id}`;
    case 'Item':
      return `/item/${result.id}`;
    case 'Quest':
      return `/quest/${result.id}`;
    case 'Creature':
      return `/creature/${result.id}`;
    case 'Instance':
      return `/instance/${result.id}`;
    case 'LiveEvent':
      return '/events';
    case 'WarJournalStoryline':
      return `/storylines/${result.id}`;
    case 'WarJournalEntry':
      return `/storylines/${result.storyline.id}/${result.id}`;
    case 'Zone':
      return `/zone/${result.id}`;
    case 'Keep':
    case 'BattlefieldObjective':
    case 'PublicQuest':
    case 'LandmarkMapPoint':
    case 'WarcampMapPoint': {
      const zone = getSearchResultZone(result);
      return zone ? `/zone/${zone.id}` : null;
    }
    case 'GameObject':
      return `/gameobject/${result.id}`;
    default:
      return null;
  }
};

export const getSearchResultIcon = (
  result: SearchResult,
): string | undefined => {
  const icons: Partial<Record<SearchResult['__typename'], string>> = {
    Instance: 'fa-solid fa-dungeon',
    LandmarkMapPoint: 'fa-solid fa-map-pin',
    LiveEvent: 'fa-solid fa-calendar-days',
    WarJournalEntry: 'fa-solid fa-book-open',
    WarJournalStoryline: 'fa-solid fa-book-open',
    WarcampMapPoint: 'fa-solid fa-flag',
  };
  return icons[result.__typename];
};
