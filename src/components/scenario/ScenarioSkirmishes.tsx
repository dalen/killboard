import { gql } from '@apollo/client';
import { SkirmishList } from '@/components/skirmish/SkirmishList';
import type { ReactElement } from 'react';

const SKIRMISHES = gql`
  query GetScenarioSkirmishes(
    $instanceId: ID
    $first: Int
    $last: Int
    $before: String
    $after: String
  ) {
    skirmishes(
      where: { instanceId: { eq: $instanceId } }
      first: $first
      last: $last
      before: $before
      after: $after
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

export const ScenarioSkirmishes = ({
  id,
  perPage = 25,
}: {
  id: string;
  perPage?: number;
}): ReactElement => (
  <SkirmishList
    query={SKIRMISHES}
    queryOptions={{ variables: { instanceId: id } }}
    perPage={perPage}
  />
);
