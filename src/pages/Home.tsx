import { LatestKills } from '@/components/kill/LatestKills';
import { WeeklyLeaderboard } from '@/components/kill/WeeklyLeaderboard';
import { SearchBox } from '@/components/global/SearchBox';
import { MonthlyLeaderboard } from '@/components/kill/MonthlyLeaderboard';
import { MonthlyGuildLeaderboard } from '@/components/kill/MonthlyLeaderboard.Guild';
import { WeeklyLeaderboardGuild } from '@/components/kill/WeeklyLeaderboardGuild';
import { ScenarioFilters } from '@/components/scenario/ScenarioFilters';
import { ScenarioList } from '@/components/scenario/ScenarioList';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { LatestSkirmishes } from '@/components/skirmish/LatestSkirmishes';
import { TopSkirmishes } from '@/components/skirmish/TopSkirmishes';
import type { ReactElement } from 'react';
import './Home.scss';

export const Home = ({
  tab,
}: {
  tab: 'players' | 'guilds' | 'scenarios' | 'skirmishes';
}): ReactElement => {
  const { t } = useTranslation(['pages']);
  return (
    <div className="container is-mobile mt-2">
      {tab === 'scenarios' && (
        <>
          <ScenarioFilters />
          <ScenarioList perPage={25} />
        </>
      )}
      {tab === 'players' && (
        <>
          <SearchBox scope="players" />
          <div className="columns home-leaderboard-columns">
            <div className="column is-6">
              <MonthlyLeaderboard />
            </div>
            <div className="column is-6">
              <WeeklyLeaderboard />
            </div>
          </div>
          <LatestKills />
        </>
      )}
      {tab === 'guilds' && (
        <>
          <SearchBox scope="guilds" />
          <div
            className="is-flex is-justify-content-flex-end is-flex-wrap-wrap mb-4"
            style={{ gap: '0.5rem' }}
          >
            <Link className="button is-outlined" to="/guild-feud">
              {t('pages:guildFeud.navButton')}
            </Link>
            <Link className="button is-outlined" to="/guild-register">
              {t('pages:guildRegister.browse')}
            </Link>
          </div>
          <div className="columns home-leaderboard-columns">
            <div className="column is-6">
              <MonthlyGuildLeaderboard />
            </div>
            <div className="column is-6">
              <WeeklyLeaderboardGuild />
            </div>
          </div>
          <LatestKills />
        </>
      )}
      {tab === 'skirmishes' && (
        <>
          <TopSkirmishes />
          <LatestSkirmishes />
        </>
      )}
    </div>
  );
};
