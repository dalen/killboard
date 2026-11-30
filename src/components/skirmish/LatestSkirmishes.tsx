import { gql } from '@apollo/client';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { SkirmishList } from '@/components/skirmish/SkirmishList';
import {
  SkirmishFilters,
  getskirmishFilters,
} from '@/components/skirmish/SkirmishFilters';
import type { ReactElement } from 'react';

const LATEST_SKIRMISHES = gql`
  query GetLatestSkirmishes(
    $first: Int
    $last: Int
    $before: String
    $after: String
    $where: SkirmishFilterInput
  ) {
    skirmishes(
      first: $first
      last: $last
      before: $before
      after: $after
      where: $where
    ) {
      nodes {
        id
        scenario {
          id
          name
        }
        primaryZone {
          id
          name
        }
        primaryZoneArea {
          id
          name
        }
        startTime
        endTime
        topGuildsByPlayers {
          guild {
            id
            name
            realm
            heraldry {
              emblemDetails {
                id
              }
              patternDetails {
                id
              }
              primaryColor {
                id
              }
              secondaryColor {
                id
              }
              shape
            }
          }
          count
        }
        numberOfKills
        numberOfKillsOrder
        numberOfKillsDestruction
        numberOfPlayers
        numberOfPlayersOrder
        numberOfPlayersDestruction
      }
      pageInfo {
        hasNextPage
        endCursor
        hasPreviousPage
        startCursor
      }
    }
  }
`;

export const LatestSkirmishes = ({
  perPage = 25,
}: {
  perPage?: number;
}): ReactElement => {
  const { t } = useTranslation('components');
  const [search] = useSearchParams();

  return (
    <div>
      <div className="is-size-4 is-family-secondary is-uppercase">
        {t('latestSkirmishes.title')}
      </div>
      <SkirmishFilters />
      <SkirmishList
        query={LATEST_SKIRMISHES}
        queryOptions={{ variables: { where: getskirmishFilters(search) } }}
        perPage={perPage}
      />
    </div>
  );
};
