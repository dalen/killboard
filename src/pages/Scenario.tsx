import { gql } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
import { formatDuration, intervalToDuration } from 'date-fns';

import { useTranslation } from 'react-i18next';
import { Link, useParams, useSearchParams } from 'react-router';
import { ErrorMessage } from '@/components/global/ErrorMessage';
import {
  type KillTimeZoneMode,
  formatKillTime,
} from '@/components/kill/killTime';
import { ScenarioKills } from '@/components/scenario/ScenarioKills';
import { ScenarioScoreboard } from '@/components/scenario/ScenarioScoreboard';
import { ScenarioHeatmap } from '@/components/scenario/ScenarioHeatmap';
import { ScenarioSkirmishes } from '@/components/scenario/ScenarioSkirmishes';
import { WarhammerSelect } from '@/components/global/WarhammerFormControls';
import { WarhammerPanel } from '@/components/global/WarhammerPanel';
import type { ReactElement } from 'react';
import type { GetScenarioInfoQuery } from '@/__generated__/graphql';
import './Scenario.scss';

export const SCENARIO_SCOREBOARD_FRAGMENT = gql`
  fragment ScenarioScoreboardEntry on ScenarioScoreboardEntry {
    character {
      id
      name
      career
    }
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
    team
    premadeGroup
    premadeSize
    premadeWarband
    level
    renownRank
    quitter
    protection
    kills
    deathBlows
    deaths
    damage
    healing
    objectiveScore
    killsSolo
    killDamage
    healingSelf
    healingOthers
    protectionSelf
    protectionOthers
    damageReceived
    resurrectionsDone
    healingReceived
    protectionReceived
  }
`;

const SCENARIO_INFO = gql`
  query GetScenarioInfo($id: ID!) {
    scenario(id: $id) {
      id
      scenario {
        id
        name
        zone {
          id
        }
      }
      tier
      startTime
      endTime
      winner
      points
      queueType
      wasSurrender
      scoreboardEntries {
        ...ScenarioScoreboardEntry
      }
    }
  }

  ${SCENARIO_SCOREBOARD_FRAGMENT}
`;

const ScenarioQueueTypes: Record<number, string> = {
  0: 'Standard',
  1: 'Group Ranked',
  2: 'Discordant Skirmish',
  3: 'Unused',
  4: 'City Siege',
  5: 'Solo Ranked',
  6: 'Group Challenge',
};

export const Scenario = ({
  tab,
}: {
  tab: 'scoreboard' | 'kills' | 'skirmishes' | 'map';
}): ReactElement => {
  const { t } = useTranslation(['common', 'pages', 'components']);
  const { id } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const timeZoneMode: KillTimeZoneMode =
    searchParams.get('timeZone') === 'local' ? 'local' : 'altdorf';

  const { loading, error, data } = useQuery<GetScenarioInfoQuery>(
    SCENARIO_INFO,
    {
      variables: { id },
    },
  );

  if (loading) {
    return <progress className="progress" />;
  }
  if (error) {
    return <ErrorMessage name={error.name} message={error.message} />;
  }
  if (data?.scenario == null) {
    return <ErrorMessage customText={t('common:notFound')} />;
  }

  const { scenario } = data;
  const startDate = new Date(scenario.startTime);
  const endDate = new Date(scenario.endTime);
  const duration = formatDuration(
    intervalToDuration({
      end: endDate,
      start: startDate,
    }),
  );
  const mostKillsByTeam = ([0, 1] as const).map((team) =>
    Math.max(
      0,
      ...(scenario.scoreboardEntries ?? [])
        .filter((entry) => entry.team === team)
        .map((entry) => Number(entry.kills)),
    ),
  );

  return (
    <div className="container is-max-widescreen mt-2">
      <nav className="breadcrumb scenario-breadcrumb" aria-label="breadcrumbs">
        <ul>
          <li>
            <Link to="/">{t('common:home')}</Link>
          </li>
          <li>
            <Link to="/scenarios">{t('common:scenarios')}</Link>
          </li>
          <li className="is-active">
            <Link to={`/scenario/${id}`}>
              {t('pages:scenarioPage.scenarioId', { scenarioId: id })}
            </Link>
          </li>
        </ul>
      </nav>
      <WarhammerPanel
        className="scenario-match-header"
        aria-label={scenario.scenario.name}
        heading={scenario.scenario.name}
        headingLevel="h1"
        headingClassName="scenario-match-name"
        headingContent={
          <dl className="scenario-match-facts">
            <div>
              <dt>{t('pages:scenarioPage.date')}</dt>
              <dd>{formatKillTime(startDate, timeZoneMode, 'date')}</dd>
            </div>
            <div>
              <dt>{t('pages:scenarioPage.time')}</dt>
              <dd>{formatKillTime(startDate, timeZoneMode, 'time')}</dd>
            </div>
            <div className="scenario-match-time-zone">
              <dt className="is-sr-only">
                {t('components:killsFilters.timeZone')}
              </dt>
              <dd>
                <WarhammerSelect
                  id="scenario-time-zone"
                  label={t('components:killsFilters.timeZone') ?? ''}
                  value={timeZoneMode}
                  options={[
                    {
                      value: 'altdorf',
                      label: t('components:killsFilters.altdorfTime') ?? '',
                    },
                    {
                      value: 'local',
                      label: t('components:killsFilters.computerTime') ?? '',
                    },
                  ]}
                  onChange={(value) => {
                    const nextSearchParams = new URLSearchParams(searchParams);
                    if (value === 'local')
                      nextSearchParams.set('timeZone', 'local');
                    else nextSearchParams.delete('timeZone');
                    setSearchParams(nextSearchParams, { replace: true });
                  }}
                />
              </dd>
            </div>
            <div>
              <dt>{t('pages:scenarioPage.duration')}</dt>
              <dd>{duration}</dd>
            </div>
            <div>
              <dt>{t('pages:scenarioPage.type')}</dt>
              <dd>{ScenarioQueueTypes[scenario.queueType]}</dd>
            </div>
            <div>
              <dt>{t('pages:scenarioPage.tier')}</dt>
              <dd>{scenario.tier}</dd>
            </div>
          </dl>
        }
      >
        <div
          className="scenario-match-results"
          role="group"
          aria-label={t('pages:scenarioPage.score') ?? 'Scenario score'}
        >
          <div className="scenario-result-card scenario-result-card--order">
            <img
              src="/images/icons/scenario/order.png"
              width={42}
              height={42}
              alt=""
            />
            <div>
              <span className="scenario-result-realm">
                {t('pages:scenarioPage.order')}
              </span>
              <strong className="scenario-score-order">
                {scenario.points?.[0]}
              </strong>
              <span className="scenario-most-kills scenario-most-kills--order">
                {t('components:scenarioScoreboard.mostKills')}:{' '}
                {mostKillsByTeam[0]}
              </span>
            </div>
            {scenario.wasSurrender &&
              scenario.points[1] > scenario.points[0] && (
                <img
                  className="scenario-surrender-mark"
                  src="/images/icons/scenario/surrender.png"
                  width={28}
                  height={28}
                  title={t('pages:scenarioPage.surrender') ?? ''}
                  alt={t('pages:scenarioPage.surrender') ?? ''}
                />
              )}
          </div>
          <div className="scenario-result-card scenario-result-card--destruction">
            <img
              src="/images/icons/scenario/destruction.png"
              width={42}
              height={42}
              alt=""
            />
            <div>
              <span className="scenario-result-realm">
                {t('pages:scenarioPage.destruction')}
              </span>
              <strong className="scenario-score-destruction">
                {scenario.points?.[1]}
              </strong>
              <span className="scenario-most-kills scenario-most-kills--destruction">
                {t('components:scenarioScoreboard.mostKills')}:{' '}
                {mostKillsByTeam[1]}
              </span>
            </div>
            {scenario.wasSurrender &&
              scenario.points[0] > scenario.points[1] && (
                <img
                  className="scenario-surrender-mark"
                  src="/images/icons/scenario/surrender.png"
                  width={28}
                  height={28}
                  title={t('pages:scenarioPage.surrender') ?? ''}
                  alt={t('pages:scenarioPage.surrender') ?? ''}
                />
              )}
          </div>
        </div>
      </WarhammerPanel>
      <nav
        className="tabs is-boxed warhammer-profile-tabs scenario-detail-tabs"
        aria-label={t('common:scenarioNavigation') ?? t('common:scenarios')}
      >
        <ul>
          <li className={tab === 'scoreboard' ? 'is-active' : ''}>
            <Link
              to={`/scenario/${id}`}
              aria-current={tab === 'scoreboard' ? 'page' : undefined}
            >
              <span className="warhammer-tab-label">
                {t('pages:scenarioPage.scoreboard')}
              </span>
            </Link>
          </li>
          <li className={tab === 'kills' ? 'is-active' : ''}>
            <Link
              to={`/scenario/${id}/kills`}
              aria-current={tab === 'kills' ? 'page' : undefined}
            >
              <span className="warhammer-tab-label">
                {t('pages:scenarioPage.kills')}
              </span>
            </Link>
          </li>
          <li className={tab === 'skirmishes' ? 'is-active' : ''}>
            <Link
              to={`/scenario/${id}/skirmishes`}
              aria-current={tab === 'skirmishes' ? 'page' : undefined}
            >
              <span className="warhammer-tab-label">
                {t('pages:scenarioPage.skirmishes')}
              </span>
            </Link>
          </li>
          <li className={tab === 'map' ? 'is-active' : ''}>
            <Link
              to={`/scenario/${id}/map`}
              aria-current={tab === 'map' ? 'page' : undefined}
            >
              <span className="warhammer-tab-label">
                {t('pages:scenarioPage.map')}
              </span>
            </Link>
          </li>
        </ul>
      </nav>
      {tab === 'scoreboard' && (
        <WarhammerPanel
          className="scenario-scoreboard-panel"
          aria-label={t('pages:scenarioPage.scoreboard')}
        >
          <ScenarioScoreboard entries={scenario.scoreboardEntries} />
        </WarhammerPanel>
      )}
      {tab === 'kills' && <ScenarioKills id={id || ''} />}
      {tab === 'skirmishes' && <ScenarioSkirmishes id={id || ''} />}
      {tab === 'map' && (
        <ScenarioHeatmap zoneId={scenario.scenario.zone.id} id={id || ''} />
      )}
    </div>
  );
};
