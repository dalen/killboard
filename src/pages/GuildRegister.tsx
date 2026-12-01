import { gql } from '@apollo/client';
import type { OperationVariables } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';
import { Realm, SortEnumType } from '@/__generated__/graphql';
import type {
  GuildFilterInput,
  GuildInfoSortInput,
  Query,
} from '@/__generated__/graphql';
import { GuildHeraldry } from '@/components/guild/GuildHeraldry';
import { ErrorMessage } from '@/components/global/ErrorMessage';
import { QueryPagination } from '@/components/global/QueryPagination';
import { WarhammerResetFilters } from '@/components/global/WarhammerFormControls';
import { WarhammerPanel } from '@/components/global/WarhammerPanel';
import useWindowDimensions from '@/hooks/useWindowDimensions';
import clsx from 'clsx';
import type { ReactElement } from 'react';

const GUILD_REGISTER = gql`
  query GuildRegister(
    $first: Int
    $after: String
    $before: String
    $last: Int
    $where: GuildFilterInput
    $order: [GuildInfoSortInput!]
  ) {
    guilds(
      first: $first
      after: $after
      before: $before
      last: $last
      where: $where
      order: $order
    ) {
      nodes {
        id
        name
        realm
        level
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
        leader {
          id
          name
        }
        members {
          totalCount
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

type GuildRegisterData = Pick<Query, 'guilds'>;
const DEFAULT_PER_PAGE = 25;
const PAGE_SIZES = [25, 50];
const GUILD_PAGINATION_KEYS = [
  'guildAfter',
  'guildBefore',
  'guildPage',
  'guildPerPage',
];

const validRealm = (value: string | null): Realm | undefined =>
  value === Realm.Order ||
  value === Realm.Destruction ||
  value === Realm.Neutral
    ? value
    : undefined;

const getFilters = (search: URLSearchParams): GuildFilterInput => {
  const where: GuildFilterInput = {};
  const name = search.get('name')?.trim();
  const realm = validRealm(search.get('realm'));
  const minLevel = Number(search.get('minLevel'));
  const maxLevel = Number(search.get('maxLevel'));
  if (name) where.name = { contains: name };
  if (realm) where.realm = { eq: realm };
  if (minLevel > 0 || maxLevel > 0) {
    where.level = {
      ...(minLevel > 0 ? { gte: minLevel } : {}),
      ...(maxLevel > 0 ? { lte: maxLevel } : {}),
    };
  }
  return where;
};

// How the API orders the guilds for each sort option; ties go by name.
const getOrder = (sort: string | null): GuildInfoSortInput[] => {
  const byName = { name: SortEnumType.Asc };
  switch (sort) {
    case 'name-desc':
      return [{ name: SortEnumType.Desc }];
    case 'level-desc':
      return [{ level: SortEnumType.Desc }, byName];
    case 'level-asc':
      return [{ level: SortEnumType.Asc }, byName];
    case 'members-desc':
      return [{ memberCount: SortEnumType.Desc }, byName];
    case 'members-asc':
      return [{ memberCount: SortEnumType.Asc }, byName];
    default:
      return [byName];
  }
};

export const GuildRegister = (): ReactElement => {
  const { t } = useTranslation(['common', 'pages']);
  const [search, setSearch] = useSearchParams();
  const searchKey = search.toString();
  const [draft, setDraft] = useState(() => new URLSearchParams(search));
  const requestedPerPage = Number(search.get('guildPerPage'));
  const perPage = PAGE_SIZES.includes(requestedPerPage)
    ? requestedPerPage
    : DEFAULT_PER_PAGE;
  const requestedPage = Number(search.get('guildPage'));
  const pageStart =
    Number.isSafeInteger(requestedPage) && requestedPage > 0
      ? requestedPage
      : 0;
  const { width } = useWindowDimensions();
  const isMobile = width <= 768;

  useEffect(() => {
    setDraft(new URLSearchParams(searchKey));
  }, [searchKey]);

  useEffect(() => {
    const params = new URLSearchParams(searchKey);
    if (!params.has('guildPerPage') || PAGE_SIZES.includes(requestedPerPage)) {
      return;
    }
    const next = new URLSearchParams(searchKey);
    next.delete('guildPerPage');
    GUILD_PAGINATION_KEYS.slice(0, 3).forEach((key) => next.delete(key));
    setSearch(next, { replace: true });
  }, [requestedPerPage, searchKey, setSearch]);

  const variables = useMemo(
    () => ({
      where: getFilters(search),
      order: getOrder(search.get('sort')),
      after: search.get('guildAfter') ?? undefined,
      before: search.get('guildBefore') ?? undefined,
    }),
    [searchKey, perPage],
  );
  const { loading, error, data, refetch } = useQuery<GuildRegisterData>(
    GUILD_REGISTER,
    { variables: { ...variables, first: perPage } },
  );

  const updateDraft = (key: string, value: string) => {
    setDraft((current) => {
      const next = new URLSearchParams(current);
      if (value && !(key === 'sort' && value === 'name-asc'))
        next.set(key, value);
      else next.delete(key);
      return next;
    });
  };

  const hasNonDefaultFilters = (params: URLSearchParams): boolean => {
    const requestedSize = Number(params.get('guildPerPage'));
    return (
      Boolean(params.get('name')?.trim()) ||
      (params.has('realm') && params.get('realm') !== '') ||
      (params.has('minLevel') && params.get('minLevel') !== '') ||
      (params.has('maxLevel') && params.get('maxLevel') !== '') ||
      (params.get('sort') ?? 'name-asc') !== 'name-asc' ||
      GUILD_PAGINATION_KEYS.slice(0, 3).some((key) => params.has(key)) ||
      (params.has('guildPerPage') && requestedSize !== DEFAULT_PER_PAGE)
    );
  };
  const filtersChanged =
    hasNonDefaultFilters(search) || hasNonDefaultFilters(draft);

  const resetFilters = (): void => {
    const next = new URLSearchParams(search);
    [
      'name',
      'realm',
      'minLevel',
      'maxLevel',
      'sort',
      ...GUILD_PAGINATION_KEYS,
    ].forEach((key) => next.delete(key));
    setDraft(new URLSearchParams(next));
    setSearch(next);
  };

  const applyFilters = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const next = new URLSearchParams(draft);
    GUILD_PAGINATION_KEYS.slice(0, 3).forEach((key) => next.delete(key));
    setSearch(next);
  };

  const changePage = (nextVariables?: Partial<OperationVariables>) => {
    const next = new URLSearchParams(search);
    const nextPageSize = Number(nextVariables?.first);
    if (PAGE_SIZES.includes(nextPageSize) && nextPageSize !== perPage) {
      if (nextPageSize === DEFAULT_PER_PAGE) next.delete('guildPerPage');
      else next.set('guildPerPage', String(nextPageSize));
      GUILD_PAGINATION_KEYS.slice(0, 3).forEach((key) => next.delete(key));
    } else if (nextVariables?.after) {
      next.set('guildAfter', String(nextVariables.after));
      next.delete('guildBefore');
      next.set('guildPage', String(pageStart + perPage));
    } else if (nextVariables?.before) {
      next.set('guildBefore', String(nextVariables.before));
      next.delete('guildAfter');
      const previousStart = Math.max(0, pageStart - perPage);
      if (previousStart === 0) next.delete('guildPage');
      else next.set('guildPage', String(previousStart));
    } else {
      GUILD_PAGINATION_KEYS.slice(0, 3).forEach((key) => next.delete(key));
    }
    setSearch(next);
    return refetch(nextVariables);
  };

  if (error) return <ErrorMessage name={error.name} message={error.message} />;

  const guilds = data?.guilds?.nodes ?? [];
  const pageInfo = data?.guilds?.pageInfo;

  return (
    <div className="container is-max-widescreen mt-2">
      <nav className="breadcrumb" aria-label="breadcrumbs">
        <ul>
          <li>
            <Link to="/">{t('common:home')}</Link>
          </li>
          <li>
            <Link to="/guilds">{t('pages:guildRegister.guilds')}</Link>
          </li>
          <li className="is-active">
            <span>{t('pages:guildRegister.title')}</span>
          </li>
        </ul>
      </nav>

      <WarhammerPanel
        heading={t('pages:guildRegister.title')}
        headingLevel="h1"
        className="guild-register-filters-panel mb-4"
      >
        <p className="has-text-grey mb-2">
          {t('pages:guildRegister.description')}
        </p>
        <p className="has-text-grey is-size-7 mb-4">
          {t('pages:guildRegister.sortNote')}
        </p>
        <form onSubmit={applyFilters}>
          <div className="columns is-multiline is-align-items-flex-end">
            <div className="column is-5">
              <label className="label" htmlFor="guild-register-name">
                {t('pages:guildRegister.name')}
              </label>
              <input
                id="guild-register-name"
                className="input"
                type="search"
                value={draft.get('name') ?? ''}
                onChange={(event) => updateDraft('name', event.target.value)}
              />
            </div>
            <div className="column is-3">
              <label className="label" htmlFor="guild-register-realm">
                {t('pages:guildRegister.realm')}
              </label>
              <div className="select is-fullwidth">
                <select
                  id="guild-register-realm"
                  value={draft.get('realm') ?? ''}
                  onChange={(event) => updateDraft('realm', event.target.value)}
                >
                  <option value="">{t('pages:guildRegister.allRealms')}</option>
                  <option value="ORDER">
                    {t('pages:guildRegister.order')}
                  </option>
                  <option value="DESTRUCTION">
                    {t('pages:guildRegister.destruction')}
                  </option>
                  <option value="NEUTRAL">
                    {t('pages:guildRegister.neutral')}
                  </option>
                </select>
              </div>
            </div>
            <div className="column is-2">
              <label className="label" htmlFor="guild-register-min-level">
                {t('pages:guildRegister.minLevel')}
              </label>
              <input
                id="guild-register-min-level"
                className="input"
                type="number"
                min="1"
                max="40"
                value={draft.get('minLevel') ?? ''}
                onChange={(event) =>
                  updateDraft('minLevel', event.target.value)
                }
              />
            </div>
            <div className="column is-2">
              <label className="label" htmlFor="guild-register-max-level">
                {t('pages:guildRegister.maxLevel')}
              </label>
              <input
                id="guild-register-max-level"
                className="input"
                type="number"
                min="1"
                max="40"
                value={draft.get('maxLevel') ?? ''}
                onChange={(event) =>
                  updateDraft('maxLevel', event.target.value)
                }
              />
            </div>
            <div className="column is-3">
              <label className="label" htmlFor="guild-register-sort">
                {t('pages:guildRegister.sortBy')}
              </label>
              <div className="select is-fullwidth">
                <select
                  id="guild-register-sort"
                  value={draft.get('sort') ?? 'name-asc'}
                  onChange={(event) => updateDraft('sort', event.target.value)}
                >
                  <option value="name-asc">
                    {t('pages:guildRegister.nameAsc')}
                  </option>
                  <option value="name-desc">
                    {t('pages:guildRegister.nameDesc')}
                  </option>
                  <option value="level-desc">
                    {t('pages:guildRegister.levelDesc')}
                  </option>
                  <option value="level-asc">
                    {t('pages:guildRegister.levelAsc')}
                  </option>
                  <option value="members-desc">
                    {t('pages:guildRegister.membersDesc')}
                  </option>
                  <option value="members-asc">
                    {t('pages:guildRegister.membersAsc')}
                  </option>
                </select>
              </div>
            </div>
            <div className="column is-9">
              <div className="is-flex is-justify-content-flex-end is-align-items-center is-flex-wrap-wrap gap-2">
                <WarhammerResetFilters
                  disabled={!filtersChanged}
                  onClick={resetFilters}
                />
                <button className="button is-primary" type="submit">
                  {t('pages:guildRegister.applyFilters')}
                </button>
              </div>
            </div>
          </div>
        </form>
      </WarhammerPanel>

      <WarhammerPanel className="guild-register-results-panel">
        {loading && <progress className="progress" />}
        {!loading && guilds.length === 0 && (
          <p className="notification">{t('pages:guildRegister.noResults')}</p>
        )}
        {!loading && guilds.length > 0 && (
          <div className="table-container">
            <table
              className={clsx(
                'table is-striped is-hoverable',
                isMobile ? 'is-narrow' : 'is-fullwidth',
              )}
            >
              <thead>
                <tr>
                  <th>{t('pages:guildRegister.guild')}</th>
                  <th>{t('pages:guildRegister.realm')}</th>
                  <th>{t('pages:guildRegister.level')}</th>
                  <th>{t('pages:guildRegister.members')}</th>
                  <th>{t('pages:guildRegister.leader')}</th>
                </tr>
              </thead>
              <tbody>
                {guilds.map((guild) => (
                  <tr key={guild.id}>
                    <td>
                      <div className="is-flex is-align-items-center">
                        <span className="mr-2">
                          <GuildHeraldry
                            size="32"
                            heraldry={guild.heraldry}
                            realm={guild.realm}
                          />
                        </span>
                        <Link to={`/guild/${guild.id}`}>{guild.name}</Link>
                      </div>
                    </td>
                    <td>
                      {guild.realm === Realm.Order
                        ? t('pages:guildRegister.order')
                        : guild.realm === Realm.Destruction
                          ? t('pages:guildRegister.destruction')
                          : t('common:realmNeutral')}
                    </td>
                    <td>{guild.level}</td>
                    <td>{guild.members?.totalCount ?? '—'}</td>
                    <td>
                      {guild.leader ? (
                        <Link to={`/character/${guild.leader.id}`}>
                          {guild.leader.name}
                        </Link>
                      ) : (
                        '—'
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {pageInfo && (
          <QueryPagination
            layout="footer"
            pageInfo={pageInfo}
            perPage={perPage}
            onPerPageChange={() => undefined}
            refetch={changePage}
          />
        )}
      </WarhammerPanel>
    </div>
  );
};
