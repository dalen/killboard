import { Link, useParams, useSearchParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { gql } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
import { ErrorMessage } from '@/components/global/ErrorMessage';
import { GUILD_INFO_FRAGMENT, GuildInfo } from '@/components/guild/GuildInfo';
import { GuildFeud } from '@/components/guild/GuildFeud';
import {
  WarhammerFilterPanel,
  WarhammerResetFilters,
  WarhammerSelect,
} from '@/components/global/WarhammerFormControls';
import './GuildFeudPage.scss';
import type {
  DateTimeOperationFilterInput,
  GetGuildFeudInfoQuery,
} from '../__generated__/graphql';
import type { ReactElement } from 'react';
import { useMemo } from 'react';

type GuildFeudInfoData = Pick<
  GetGuildFeudInfoQuery,
  'guild1' | 'guild2' | 'guild1kills' | 'guild2kills'
>;

interface GuildFeudInfoVariables {
  guildId1: string;
  guildId2: string;
  time?: DateTimeOperationFilterInput;
}

const PERIODS = ['7', '30', '90', 'all'] as const;

const GUILD_FEUD_INFO = gql`
  query GetGuildFeudInfo(
    $guildId1: ID!
    $guildId2: ID!
    $time: DateTimeOperationFilterInput
  ) {
    guild1: guild(id: $guildId1) {
      ...GuildInfo
    }

    guild2: guild(id: $guildId2) {
      ...GuildInfo
    }

    guild1kills: kills(
      first: 0
      where: {
        killerGuildId: { eq: $guildId1 }
        victimGuildId: { eq: $guildId2 }
        time: $time
      }
    ) {
      totalCount
    }

    guild2kills: kills(
      first: 0
      where: {
        killerGuildId: { eq: $guildId2 }
        victimGuildId: { eq: $guildId1 }
        time: $time
      }
    ) {
      totalCount
    }
  }

  ${GUILD_INFO_FRAGMENT}
`;

export const GuildFeudPage = (): ReactElement => {
  const { t } = useTranslation(['common', 'pages']);

  const { guildId1, guildId2 } = useParams();
  const [search, setSearch] = useSearchParams();
  const requestedPeriod = search.get('period') ?? '30';
  const period = PERIODS.includes(requestedPeriod as (typeof PERIODS)[number])
    ? requestedPeriod
    : '30';
  const hasChangedPeriod =
    period !== '30' ||
    (search.get('period') !== null && search.get('period') !== '30');
  const time = useMemo(() => {
    if (period === 'all') {
      return undefined;
    }
    return {
      gte: new Date(
        Date.now() - Number(period) * 24 * 60 * 60 * 1000,
      ).toISOString(),
    };
  }, [period]);

  const { loading, error, data } = useQuery<
    GuildFeudInfoData,
    GuildFeudInfoVariables
  >(GUILD_FEUD_INFO, {
    variables: {
      guildId1: guildId1 ?? '',
      guildId2: guildId2 ?? '',
      time,
    },
  });

  if (loading) {
    return <progress className="progress" />;
  }
  if (error) {
    return <ErrorMessage name={error.name} message={error.message} />;
  }

  if (data?.guild1 == null || data?.guild2 == null) {
    return <ErrorMessage customText={t('common:notFound')} />;
  }

  const guild1Kills = data.guild1kills?.totalCount ?? 0;
  const guild2Kills = data.guild2kills?.totalCount ?? 0;
  const killDifference = Math.abs(guild1Kills - guild2Kills);
  const periodOptions = [
    { value: '7', label: t('pages:guildFeud.lastDays', { count: 7 }) },
    { value: '30', label: t('pages:guildFeud.lastDays', { count: 30 }) },
    { value: '90', label: t('pages:guildFeud.lastDays', { count: 90 }) },
    { value: 'all', label: t('pages:guildFeud.allTime') },
  ];

  const updatePeriod = (nextPeriod: string): void => {
    const next = new URLSearchParams(search);
    next.set('period', nextPeriod);
    setSearch(next);
  };

  const resetFilters = (): void => {
    const next = new URLSearchParams(search);
    next.delete('period');
    setSearch(next);
  };

  return (
    <div className="container is-max-widescreen mt-2">
      <nav className="breadcrumb" aria-label="breadcrumbs">
        <ul>
          <li>
            <Link to="/">{t('common:home')}</Link>
          </li>
          <li className="is-active">
            <Link to={`/guild/${guildId1}/feud/${guildId2}`}>
              {t('pages:guildFeud.guildFeudId', {
                guildId1,
                guildId2,
              })}
            </Link>
          </li>
        </ul>
      </nav>
      <div className="columns is-desktop guild-feud-comparison">
        <div className="column is-5">
          <GuildInfo guild={data.guild1} />
        </div>
        <div className="column">
          <div className="container is-flex is-justify-content-center">
            <figure className="image is-128x128 mt-2">
              <img
                src="/images/corner_icons/swordhammer.png"
                alt="Guild Feud"
              />
            </figure>
          </div>
        </div>
        <div className="column is-5">
          <GuildInfo guild={data.guild2} />
        </div>
      </div>
      <WarhammerFilterPanel className="guild-feud-filter-panel">
        <div className="guild-feud-filter-controls">
          <WarhammerSelect
            id="guild-feud-period"
            label={t('pages:guildFeud.periodLabel')}
            value={period}
            options={periodOptions}
            onChange={updatePeriod}
          />
          <WarhammerResetFilters
            disabled={!hasChangedPeriod}
            onClick={resetFilters}
          />
        </div>
        <div
          className="guild-feud-kill-counts"
          aria-live="polite"
          aria-label={t('pages:guildFeud.recordedKills')}
        >
          <div>
            <span>
              {t('pages:guildFeud.directionCount', {
                guild1: data.guild1.name,
                guild2: data.guild2.name,
              })}
            </span>
            <strong>{guild1Kills.toLocaleString()}</strong>
          </div>
          <div>
            <span>
              {t('pages:guildFeud.directionCount', {
                guild1: data.guild2.name,
                guild2: data.guild1.name,
              })}
            </span>
            <strong>{guild2Kills.toLocaleString()}</strong>
          </div>
          <div>
            <span>{t('pages:guildFeud.killDifference')}</span>
            <strong>{killDifference.toLocaleString()}</strong>
          </div>
        </div>
      </WarhammerFilterPanel>
      <GuildFeud guild1={guildId1 || ''} guild2={guildId2 || ''} time={time} />
    </div>
  );
};
