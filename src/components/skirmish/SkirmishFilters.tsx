import { subDays, subHours } from 'date-fns';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import type { SkirmishFilterInput } from '@/__generated__/graphql';
import type { ReactElement } from 'react';
import {
  WarhammerFilterPanel,
  WarhammerResetFilters,
  WarhammerSelect,
} from '@/components/global/WarhammerFormControls';

const PERIODS = ['all', 'last24h', 'last7d', 'last30d'] as const;
const MIN_PLAYERS = ['all', '12', '48', '100'] as const;
const MIN_KILLS = ['all', '100', '500', '1000'] as const;
const LOCATION_TYPES = ['all', 'rvr', 'rvrt1', 'scenario'] as const;

type SkirmishPeriod = (typeof PERIODS)[number];

const getPeriodFilter = (search: URLSearchParams): SkirmishFilterInput => {
  const period = search.get('period') as SkirmishPeriod | null;
  const now = new Date();

  switch (period) {
    case 'last24h':
      return { startTime: { gte: subHours(now, 24).toISOString() } };
    case 'last7d':
      return { startTime: { gte: subDays(now, 7).toISOString() } };
    case 'last30d':
      return { startTime: { gte: subDays(now, 30).toISOString() } };
    default:
      return {};
  }
};

const getLocationTypeFilter = (
  search: URLSearchParams,
): SkirmishFilterInput => {
  const locationType = search.get('type');

  if (locationType === 'rvr') {
    return {
      and: [
        { primaryZoneId: { neq: 6 } },
        { primaryZoneId: { neq: 11 } },
        { primaryZoneId: { neq: 100 } },
        { primaryZoneId: { neq: 106 } },
        { primaryZoneId: { neq: 200 } },
        { primaryZoneId: { neq: 206 } },
      ],
      scenarioId: { eq: 0 },
    };
  }

  if (locationType === 'rvrt1') {
    return {
      or: [
        { primaryZoneId: { eq: 6 } },
        { primaryZoneId: { eq: 11 } },
        { primaryZoneId: { eq: 100 } },
        { primaryZoneId: { eq: 106 } },
        { primaryZoneId: { eq: 200 } },
        { primaryZoneId: { eq: 206 } },
      ],
      scenarioId: { eq: 0 },
    };
  }

  if (locationType === 'scenario') {
    return {
      scenarioId: { neq: 0 },
    };
  }

  return {};
};

const getMinPlayersFilter = (search: URLSearchParams): SkirmishFilterInput => {
  const minPlayers = search.get('minPlayers');

  if (!MIN_PLAYERS.includes(minPlayers as (typeof MIN_PLAYERS)[number])) {
    return {};
  }

  if (minPlayers === 'all') return {};

  return { numberOfPlayers: { gte: Number(minPlayers) } };
};

const getMinKillsFilter = (search: URLSearchParams): SkirmishFilterInput => {
  const minKills = search.get('minKills');

  if (!MIN_KILLS.includes(minKills as (typeof MIN_KILLS)[number])) return {};
  if (minKills === 'all') return {};

  return { numberOfKills: { gte: Number(minKills) } };
};

export const getskirmishFilters = (
  search: URLSearchParams,
): SkirmishFilterInput => ({
  ...getPeriodFilter(search),
  ...getLocationTypeFilter(search),
  ...getMinPlayersFilter(search),
  ...getMinKillsFilter(search),
});

export const SkirmishFilters = (): ReactElement => {
  const { t } = useTranslation('components');
  const [search, setSearch] = useSearchParams();

  const locationType = LOCATION_TYPES.includes(
    search.get('type') as (typeof LOCATION_TYPES)[number],
  )
    ? (search.get('type') as string)
    : 'all';
  const minPlayers = MIN_PLAYERS.includes(
    search.get('minPlayers') as (typeof MIN_PLAYERS)[number],
  )
    ? (search.get('minPlayers') as string)
    : 'all';
  const minKills = MIN_KILLS.includes(
    search.get('minKills') as (typeof MIN_KILLS)[number],
  )
    ? (search.get('minKills') as string)
    : 'all';
  const period = PERIODS.includes(
    search.get('period') as (typeof PERIODS)[number],
  )
    ? (search.get('period') as string)
    : 'all';

  const locationOptions = [
    { value: 'all', label: t('skirmishFilters.locationTypeAll') },
    { value: 'rvr', label: t('skirmishFilters.locationTypeRvr') },
    { value: 'rvrt1', label: t('skirmishFilters.locationTypeRvrT1') },
    { value: 'scenario', label: t('skirmishFilters.locationTypeScenario') },
  ];
  const minPlayerOptions = [
    { value: 'all', label: t('skirmishFilters.minPlayersAll') },
    { value: '12', label: t('skirmishFilters.minPlayers12') },
    { value: '48', label: t('skirmishFilters.minPlayers48') },
    { value: '100', label: t('skirmishFilters.minPlayers100') },
  ];
  const periodOptions = PERIODS.map((value) => ({
    value,
    label: t(`skirmishFilters.${value}`),
  }));
  const minKillOptions = MIN_KILLS.map((value) => ({
    value,
    label: t(
      `skirmishFilters.${value === 'all' ? 'killsAll' : `kills${value}`}`,
    ),
  }));

  const updateFilter = (
    key: 'type' | 'minPlayers' | 'period' | 'minKills',
    value: string,
  ): void => {
    const next = new URLSearchParams(search);
    if (value === 'all') next.delete(key);
    else next.set(key, value);
    setSearch(next);
  };

  const hasFilters =
    locationType !== 'all' ||
    minPlayers !== 'all' ||
    minKills !== 'all' ||
    period !== 'all';

  const resetFilters = (): void => {
    const next = new URLSearchParams(search);
    ['type', 'minPlayers', 'period', 'minKills', 'after', 'before'].forEach(
      (key) => next.delete(key),
    );
    setSearch(next);
  };

  return (
    <WarhammerFilterPanel className="character-filters skirmish-filters">
      <div className="warhammer-filter-grid skirmish-filter-grid">
        <WarhammerSelect
          id="skirmish-period"
          label={t('skirmishFilters.timePeriod')}
          value={period}
          options={periodOptions}
          onChange={(value) => updateFilter('period', value)}
        />
        <WarhammerSelect
          id="skirmish-location-type"
          label={t('skirmishFilters.locationType')}
          value={locationType}
          options={locationOptions}
          onChange={(value) => updateFilter('type', value)}
        />
        <WarhammerSelect
          id="skirmish-min-players"
          label={t('skirmishFilters.minPlayers')}
          value={minPlayers}
          options={minPlayerOptions}
          onChange={(value) => updateFilter('minPlayers', value)}
        />
        <WarhammerSelect
          id="skirmish-min-kills"
          label={t('skirmishFilters.minKills')}
          value={minKills}
          options={minKillOptions}
          onChange={(value) => updateFilter('minKills', value)}
        />
        <div className="skirmish-filter-actions">
          <WarhammerResetFilters
            disabled={!hasFilters}
            onClick={resetFilters}
          />
        </div>
      </div>
    </WarhammerFilterPanel>
  );
};
