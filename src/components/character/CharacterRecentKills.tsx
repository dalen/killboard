import { gql } from '@apollo/client';
import { useTranslation } from 'react-i18next';
import { KillsList } from '@/components/kill/KillsList';
import type { ReactElement } from 'react';

const RECENT_KILLS = gql`
  query GetLatestCharacterKills(
    $id: ID!
    $first: Int
    $last: Int
    $before: String
    $after: String
    $time: DateTimeOperationFilterInput
    $soloOnly: Boolean
  ) {
    kills(
      where: { killerCharacterId: { eq: $id }, time: $time }
      first: $first
      last: $last
      before: $before
      after: $after
      soloOnly: $soloOnly
    ) {
      totalCount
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
          damagePercent
        }
        victim {
          level
          renownRank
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

export const CharacterRecentKills = ({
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
      title={t('characterRecentKills.title')}
      query={RECENT_KILLS}
      queryOptions={{
        variables: { id, time: {} },
      }}
      perPage={perPage}
      onPerPageChange={onPerPageChange}
      paginationId="character-kills"
      paginationTargetId="character-kills-pagination-slot"
      paginationClassName="character-kill-pagination-item"
      showTime={false}
      showKiller={false}
      mobileCards
      feudPlayerId={id}
    />
  );
};
