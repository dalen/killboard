import { gql } from '@apollo/client';
import { useTranslation } from 'react-i18next';
import { KillsList } from '@/components/kill/KillsList';
import type { ReactElement } from 'react';

const RECENT_DEATHS = gql`
  query GetLatestCharacterDeaths(
    $id: ID!
    $first: Int
    $last: Int
    $before: String
    $after: String
    $time: DateTimeOperationFilterInput
    $soloOnly: Boolean
  ) {
    kills(
      where: { victimCharacterId: { eq: $id }, time: $time }
      first: $first
      last: $last
      before: $before
      after: $after
      soloOnly: $soloOnly
    ) {
      nodes {
        id
        time
        position {
          zone {
            id
            name
          }
        }
        scenario {
          id
          name
        }
        attackers {
          level
          renownRank
          damagePercent
          character {
            id
            career
            name
          }
          guild {
            id
            name
          }
        }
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

export const CharacterRecentDeaths = ({
  id,
  perPage,
  onPerPageChange,
}: {
  id: number;
  perPage: number;
  onPerPageChange: (perPage: number) => void;
}): ReactElement => {
  const { t } = useTranslation('components');

  return (
    <KillsList
      title={t('characterRecentDeaths.title')}
      query={RECENT_DEATHS}
      queryOptions={{
        variables: { id, time: {} },
      }}
      perPage={perPage}
      onPerPageChange={onPerPageChange}
      showPageSize={false}
      paginationId="character-deaths"
      paginationTargetId="character-deaths-pagination-slot"
      paginationClassName="character-kill-pagination-item"
      showTime={false}
      showVictim={false}
      mobileCards
      feudPlayerId={id}
    />
  );
};
