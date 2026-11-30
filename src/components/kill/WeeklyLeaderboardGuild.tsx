import { getISOWeek, getISOWeekYear } from 'date-fns';
import { gql } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
import { useTranslation } from 'react-i18next';
import type { Query } from '@/__generated__/graphql';
import { LeaderboardGuildTable } from '@/components/kill/LeaderboardGuildTable';
import { ErrorMessage } from '@/components/global/ErrorMessage';
import type { ReactElement } from 'react';

const WEEKLY_LEADERBOARD_GUILD = gql`
  query GetWeeklyGuildLeaderboard($year: Int!, $week: Int!) {
    weeklyGuildKillLeaderboard(year: $year, week: $week) {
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
      rank
      kills
    }
  }
`;

export const WeeklyLeaderboardGuild = (): ReactElement => {
  const { t } = useTranslation(['common', 'components']);

  // To make sure we get the current week, even if local timezone differs.
  const now = new Date();
  const utcDate = new Date(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
  );

  const week = getISOWeek(utcDate);
  const year = getISOWeekYear(utcDate);

  const { loading, error, data } = useQuery<Query>(WEEKLY_LEADERBOARD_GUILD, {
    variables: { week, year },
  });

  if (loading) {
    return <progress className="progress" />;
  }
  if (error) {
    return <ErrorMessage name={error.name} message={error.message} />;
  }
  if (data?.weeklyGuildKillLeaderboard == null) {
    return <p>{t('common:error')}</p>;
  }

  return (
    <div>
      <div className="is-size-4 is-family-secondary is-uppercase">
        {t('components:leaderboardGuild.weeklyTitle')}
      </div>
      <LeaderboardGuildTable
        data={data.weeklyGuildKillLeaderboard.slice(0, 10)}
      />
    </div>
  );
};
