import { Link, useParams, useSearchParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { gql } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
import { ErrorMessage } from '@/components/global/ErrorMessage';
import { GUILD_INFO_FRAGMENT, GuildInfo } from '@/components/guild/GuildInfo';
import { GuildFeud } from '@/components/guild/GuildFeud';
import {
  WarhammerFilterPanel,
  WarhammerDateInput,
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

const getLocalDate = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const getValidDate = (value: string | null): string => {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return '';
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
    ? value
    : '';
};

const getDateBoundary = (value: string, nextDay = false): string => {
  const [year, month, day] = value.split('-').map(Number);
  const boundary = new Date(year, month - 1, day);
  if (nextDay) boundary.setDate(boundary.getDate() + 1);
  return boundary.toISOString();
};

const PAGINATION_KEYS = ['after', 'before', 'cursor', 'page', 'perPage'];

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
  const hasCustomRange =
    search.get('period') === 'custom' ||
    search.has('from') ||
    search.has('through');
  let period = '30';
  if (hasCustomRange) {
    period = 'custom';
  } else if (PERIODS.includes(requestedPeriod as (typeof PERIODS)[number])) {
    period = requestedPeriod;
  }
  const from = getValidDate(search.get('from'));
  const through = getValidDate(search.get('through'));
  const hasChangedPeriod =
    period !== '30' ||
    (search.get('period') !== null && search.get('period') !== '30');
  const time = useMemo(() => {
    if (period === 'custom') {
      const range: DateTimeOperationFilterInput = {};
      if (from) range.gte = getDateBoundary(from);
      if (through) range.lt = getDateBoundary(through, true);
      return Object.keys(range).length ? range : undefined;
    }
    if (period === 'all') {
      return undefined;
    }
    return {
      gte: new Date(
        Date.now() - Number(period) * 24 * 60 * 60 * 1000,
      ).toISOString(),
    };
  }, [from, period, through]);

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
    { value: 'custom', label: t('pages:guildFeud.customRange') },
  ];

  const updatePeriod = (nextPeriod: string): void => {
    const next = new URLSearchParams(search);
    PAGINATION_KEYS.forEach((key) => next.delete(key));
    if (nextPeriod === 'custom') {
      const today = new Date();
      const start = new Date(today);
      start.setDate(start.getDate() - 29);
      next.set('period', 'custom');
      next.set('from', getLocalDate(start));
      next.set('through', getLocalDate(today));
    } else {
      next.set('period', nextPeriod);
      next.delete('from');
      next.delete('through');
    }
    setSearch(next);
  };

  const updateDate = (key: 'from' | 'through', value: string): void => {
    const next = new URLSearchParams(search);
    PAGINATION_KEYS.forEach((param) => next.delete(param));
    next.set('period', 'custom');
    if (value) next.set(key, value);
    else next.delete(key);
    setSearch(next);
  };

  const changeGuildsUrl = `/guild-feud?${new URLSearchParams({
    guild1: guildId1 ?? '',
    guild2: guildId2 ?? '',
  }).toString()}`;

  const resetFilters = (): void => {
    const next = new URLSearchParams(search);
    ['period', 'from', 'through', ...PAGINATION_KEYS].forEach((key) =>
      next.delete(key),
    );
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
      <div className="has-text-right mb-2">
        <Link
          className="button is-outlined guild-feud-change-action"
          to={changeGuildsUrl}
        >
          {t('pages:guildFeud.changeGuilds')}
        </Link>
      </div>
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
          {period === 'custom' && (
            <div className="guild-feud-date-controls">
              <WarhammerDateInput
                id="guild-feud-start-date"
                label={t('pages:guildFeud.startDate')}
                value={from}
                max={through || undefined}
                onChange={(value) => updateDate('from', value)}
              />
              <WarhammerDateInput
                id="guild-feud-end-date"
                label={t('pages:guildFeud.endDate')}
                value={through}
                min={from || undefined}
                max={getLocalDate(new Date())}
                onChange={(value) => updateDate('through', value)}
              />
            </div>
          )}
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
