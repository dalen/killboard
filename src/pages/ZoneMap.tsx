import { gql } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams, useSearchParams } from 'react-router';
import { ErrorMessage } from '@/components/global/ErrorMessage';
import { ZoneHeatmap } from '@/components/ZoneHeatmap';
import {
  WarhammerCheckbox,
  WarhammerFilterPanel,
  WarhammerResetFilters,
  WarhammerSelect,
  WarhammerTextInput,
} from '@/components/global/WarhammerFormControls';
import type { FormEvent, ReactElement } from 'react';
import type { GetZoneHeatmapQuery } from '@/__generated__/graphql';
import './ZoneMap.scss';

const ZONE_HEATMAP = gql`
  query GetZoneHeatmap(
    $id: ID
    $from: Long
    $to: Long
    $killerId: ID
    $victimId: ID
    $killerGuildId: ID
    $victimGuildId: ID
    $instanceId: ID
    $soloOnly: Boolean
  ) {
    killsHeatmap(
      zoneId: $id
      from: $from
      to: $to
      killerId: $killerId
      victimId: $victimId
      killerGuildId: $killerGuildId
      victimGuildId: $victimGuildId
      instanceId: $instanceId
      soloOnly: $soloOnly
    ) {
      x
      y
      count
    }
  }
`;

const PERIOD_OPTIONS = ['last24h', 'last7d', 'last30d'] as const;
type HeatmapPeriod = (typeof PERIOD_OPTIONS)[number];
type HeatmapFilters = {
  period: HeatmapPeriod;
  killerId: string;
  victimId: string;
  killerGuildId: string;
  victimGuildId: string;
  instanceId: string;
  soloOnly: boolean;
};

const FILTER_KEYS = [
  'killerId',
  'victimId',
  'killerGuildId',
  'victimGuildId',
  'instanceId',
] as const;

const getFiltersFromSearch = (search: URLSearchParams): HeatmapFilters => {
  const period = search.get('period');
  return {
    period: PERIOD_OPTIONS.includes(period as HeatmapPeriod)
      ? (period as HeatmapPeriod)
      : 'last30d',
    killerId: search.get('killerId') ?? '',
    victimId: search.get('victimId') ?? '',
    killerGuildId: search.get('killerGuildId') ?? '',
    victimGuildId: search.get('victimGuildId') ?? '',
    instanceId: search.get('instanceId') ?? '',
    soloOnly: search.get('soloOnly') === 'true',
  };
};

const isValidId = (value: string): boolean =>
  value.trim() === '' || /^\d+$/.test(value.trim());

const filtersEqual = (left: HeatmapFilters, right: HeatmapFilters): boolean =>
  left.period === right.period &&
  FILTER_KEYS.every((key) => left[key] === right[key]) &&
  left.soloOnly === right.soloOnly;

const getPeriodStart = (period: HeatmapPeriod): number => {
  const rangeSeconds = {
    last24h: 24 * 60 * 60,
    last7d: 7 * 24 * 60 * 60,
    last30d: 30 * 24 * 60 * 60,
  }[period];
  return Math.floor(Date.now() / 1000) - rangeSeconds;
};

export const ZoneMap = (): ReactElement => {
  const { t } = useTranslation(['common', 'pages']);
  const { id } = useParams();
  const [search, setSearch] = useSearchParams();
  const appliedFilters = getFiltersFromSearch(search);
  const [draftFilters, setDraftFilters] = useState(appliedFilters);
  const [filterValidationError, setFilterValidationError] = useState(false);
  useEffect(() => {
    setDraftFilters(getFiltersFromSearch(search));
    setFilterValidationError(false);
  }, [search]);

  const size = 500;
  const from = useMemo(
    () => getPeriodStart(appliedFilters.period),
    [appliedFilters.period],
  );
  const to = useMemo(
    () => Math.floor(Date.now() / 1000),
    [appliedFilters.period, search],
  );

  const { loading, error, data } = useQuery<GetZoneHeatmapQuery>(ZONE_HEATMAP, {
    variables: {
      from,
      to,
      id,
      killerId: appliedFilters.killerId || undefined,
      victimId: appliedFilters.victimId || undefined,
      killerGuildId: appliedFilters.killerGuildId || undefined,
      victimGuildId: appliedFilters.victimGuildId || undefined,
      instanceId: appliedFilters.instanceId || undefined,
      soloOnly: appliedFilters.soloOnly,
    },
  });

  const heatmapData = data?.killsHeatmap ?? [];
  const filtersChanged = !filtersEqual(draftFilters, appliedFilters);
  const hasActiveFilters = !filtersEqual(appliedFilters, {
    period: 'last30d',
    killerId: '',
    victimId: '',
    killerGuildId: '',
    victimGuildId: '',
    instanceId: '',
    soloOnly: false,
  });
  const idsValid = FILTER_KEYS.every((key) => isValidId(draftFilters[key]));

  const applyFilters = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (!idsValid) {
      setFilterValidationError(true);
      return;
    }
    const next = new URLSearchParams(search);
    if (draftFilters.period === 'last30d') next.delete('period');
    else next.set('period', draftFilters.period);
    for (const key of FILTER_KEYS) {
      const value = draftFilters[key].trim();
      if (value) next.set(key, value);
      else next.delete(key);
    }
    if (draftFilters.soloOnly) next.set('soloOnly', 'true');
    else next.delete('soloOnly');
    setSearch(next, { replace: true });
  };

  const resetFilters = (): void => {
    const next = new URLSearchParams(search);
    next.delete('period');
    for (const key of FILTER_KEYS) next.delete(key);
    next.delete('soloOnly');
    setSearch(next, { replace: true });
    setDraftFilters(getFiltersFromSearch(next));
    setFilterValidationError(false);
  };

  return (
    <div className="container is-max-widescreen mt-2">
      <nav className="breadcrumb" aria-label="breadcrumbs">
        <ul>
          <li>
            <Link to="/">{t('common:home')}</Link>
          </li>
          <li>
            <Link to="/zones">{t('pages:zonesPage.title')}</Link>
          </li>
          <li>
            <Link to={`/zone/${id}`}>
              {t('pages:mapPage.zoneId', { zoneId: id })}
            </Link>
          </li>
          <li className="is-active">
            <Link to={`/zone_heatmap/${id}`}>{t('pages:mapPage.title')}</Link>
          </li>
        </ul>
      </nav>
      <WarhammerFilterPanel className="zone-heatmap-controls">
        <div className="zone-heatmap-heading">
          <div>
            <h1 className="title is-4">{t('pages:mapPage.title')}</h1>
            <p className="has-text-grey is-size-7">
              {t('pages:mapPage.description')}
            </p>
          </div>
        </div>
        <form onSubmit={applyFilters}>
          <div className="zone-heatmap-filter-grid">
            <WarhammerSelect
              id="zone-heatmap-period"
              label={t('pages:mapPage.period')}
              value={draftFilters.period}
              options={PERIOD_OPTIONS.map((option) => ({
                value: option,
                label: t(`components:killsFilters.${option}`),
              }))}
              onChange={(period) =>
                setDraftFilters((current) => ({
                  ...current,
                  period: period as HeatmapPeriod,
                }))
              }
            />
            <WarhammerTextInput
              id="zone-heatmap-killer"
              label={t('pages:mapPage.killerCharacter')}
              value={draftFilters.killerId}
              inputMode="numeric"
              onChange={(killerId) =>
                setDraftFilters((current) => ({ ...current, killerId }))
              }
            />
            <WarhammerTextInput
              id="zone-heatmap-victim"
              label={t('pages:mapPage.victimCharacter')}
              value={draftFilters.victimId}
              inputMode="numeric"
              onChange={(victimId) =>
                setDraftFilters((current) => ({ ...current, victimId }))
              }
            />
            <WarhammerTextInput
              id="zone-heatmap-killer-guild"
              label={t('pages:mapPage.killerGuild')}
              value={draftFilters.killerGuildId}
              inputMode="numeric"
              onChange={(killerGuildId) =>
                setDraftFilters((current) => ({ ...current, killerGuildId }))
              }
            />
            <WarhammerTextInput
              id="zone-heatmap-victim-guild"
              label={t('pages:mapPage.victimGuild')}
              value={draftFilters.victimGuildId}
              inputMode="numeric"
              onChange={(victimGuildId) =>
                setDraftFilters((current) => ({ ...current, victimGuildId }))
              }
            />
            <WarhammerTextInput
              id="zone-heatmap-instance"
              label={t('pages:mapPage.instance')}
              value={draftFilters.instanceId}
              inputMode="numeric"
              onChange={(instanceId) =>
                setDraftFilters((current) => ({ ...current, instanceId }))
              }
            />
          </div>
          <p className="help zone-heatmap-filter-help">
            {t('pages:mapPage.filterHelp')}
          </p>
          {filterValidationError && !idsValid && (
            <p className="help is-danger" role="alert">
              {t('pages:mapPage.invalidFilter')}
            </p>
          )}
          <div className="zone-heatmap-filter-actions">
            <WarhammerCheckbox
              id="zone-heatmap-solo-only"
              checked={draftFilters.soloOnly}
              onChange={(soloOnly) =>
                setDraftFilters((current) => ({ ...current, soloOnly }))
              }
            >
              {t('pages:mapPage.soloOnly')}
            </WarhammerCheckbox>
            <div className="buttons are-small mb-0">
              <button
                className="button is-small"
                type="submit"
                disabled={!filtersChanged}
              >
                {t('pages:mapPage.applyFilters')}
              </button>
              <WarhammerResetFilters
                disabled={!hasActiveFilters && !filtersChanged}
                onClick={resetFilters}
              />
            </div>
          </div>
        </form>
      </WarhammerFilterPanel>
      <p className="mb-4">
        <Link
          to={`/kills?period=${appliedFilters.period}&zoneId=${encodeURIComponent(id || '')}`}
        >
          {t('pages:mapPage.viewZoneKills')}
        </Link>
        {' · '}
        <Link
          to={`/zone-comparison?zoneA=${encodeURIComponent(id || '')}&period=${appliedFilters.period}`}
        >
          {t('pages:mapPage.compareZone')}
        </Link>
      </p>
      {loading ? (
        <progress className="progress" aria-label={t('common:loading')} />
      ) : error ? (
        <ErrorMessage name={error.name} message={error.message} />
      ) : heatmapData.length === 0 ? (
        <ErrorMessage customText={t('pages:mapPage.noResults')} />
      ) : (
        <ZoneHeatmap
          zoneId={Number(id).toString()}
          points={heatmapData}
          size={size}
        />
      )}
    </div>
  );
};
