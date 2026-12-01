import { Link, useSearchParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { gql } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
import useWindowDimensions from '@/hooks/useWindowDimensions';
import type { GetQuestsQuery, QuestFilterInput } from '@/__generated__/graphql';
import {
  QuestRepeatableType,
  Realm,
  SortEnumType,
} from '@/__generated__/schema-types';
import type { QuestSortInput } from '@/__generated__/schema-types';
import { ErrorMessage } from '@/components/global/ErrorMessage';
import { GoldPrice } from '@/components/GoldPrice';
import { ItemPopupTrigger } from '@/components/item/ItemPopupTrigger';
import { questTypeIcon } from '../utils';
import { QueryPagination } from '@/components/global/QueryPagination';
import { type FormEvent, type ReactElement, useEffect, useState } from 'react';
import clsx from 'clsx';
import {
  WarhammerFilterPanel,
  WarhammerResetFilters,
  WarhammerSelect,
  WarhammerTextInput,
} from '@/components/global/WarhammerFormControls';

const QUEST_FILTER_KEYS = [
  'name',
  'minLevel',
  'maxLevel',
  'type',
  'repeatability',
  'realm',
] as const;

const hasQuestFilters = (search: URLSearchParams): boolean =>
  QUEST_FILTER_KEYS.some((key) => Boolean(search.get(key))) ||
  Boolean(search.get('after')) ||
  Boolean(search.get('before'));

const formatQuestNumber = new Intl.NumberFormat('en-US');

const QUESTS = gql`
  query GetQuests(
    $first: Int
    $last: Int
    $before: String
    $after: String
    $where: QuestFilterInput
    $order: [QuestSortInput!]
  ) {
    quests(
      first: $first
      last: $last
      before: $before
      after: $after
      where: $where
      order: $order
    ) {
      nodes {
        id
        name
        minLevel
        type {
          isGroup
          isTravel
          isTome
          isRvR
          isPlayerKill
          isEpic
        }
        repeatableType
        xp
        gold
        choiceCount
        rewardsChoice {
          count
          item {
            id
            iconUrl
            name
          }
        }
        rewardsGiven {
          count
          item {
            id
            iconUrl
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

const getQuestNameFilter = (search: URLSearchParams): QuestFilterInput => {
  const name = search.get('name');

  if (!name) {
    return {};
  }

  return { name: { contains: name } };
};

const getQuestMinLevelFilter = (search: URLSearchParams): QuestFilterInput => {
  const minLevel = search.get('minLevel');
  const maxLevel = search.get('maxLevel');
  const parsedMinLevel =
    minLevel === null || minLevel === '' ? undefined : Number(minLevel);
  const parsedMaxLevel =
    maxLevel === null || maxLevel === '' ? undefined : Number(maxLevel);
  const validMinLevel =
    parsedMinLevel !== undefined &&
    Number.isInteger(parsedMinLevel) &&
    parsedMinLevel >= 0 &&
    parsedMinLevel <= 40;
  const validMaxLevel =
    parsedMaxLevel !== undefined &&
    Number.isInteger(parsedMaxLevel) &&
    parsedMaxLevel >= 0 &&
    parsedMaxLevel <= 40;

  if (!validMinLevel && !validMaxLevel) {
    return {};
  }

  return {
    minLevel: {
      ...(validMinLevel ? { gte: parsedMinLevel } : {}),
      ...(validMaxLevel ? { lte: parsedMaxLevel } : {}),
    },
  };
};

const questTypeFlags = {
  epic: 'isEpic',
  group: 'isGroup',
  playerKill: 'isPlayerKill',
  rvr: 'isRvR',
  tome: 'isTome',
  travel: 'isTravel',
} as const;

const getQuestTypeFilter = (search: URLSearchParams): QuestFilterInput => {
  const type = search.get('type');
  if (!type || !(type in questTypeFlags)) {
    return {};
  }
  const flag = questTypeFlags[type as keyof typeof questTypeFlags];
  return { type: { eq: { [flag]: true } } };
};

const getQuestRepeatabilityFilter = (
  search: URLSearchParams,
): QuestFilterInput => {
  const repeatability = search.get('repeatability');
  if (
    !Object.values(QuestRepeatableType).includes(
      repeatability as QuestRepeatableType,
    )
  ) {
    return {};
  }
  return { repeatableType: { eq: repeatability as QuestRepeatableType } };
};

const getQuestRealmFilter = (search: URLSearchParams): QuestFilterInput => {
  const realm = search.get('realm');
  if (!Object.values(Realm).includes(realm as Realm)) return {};
  return { realm: { eq: realm as Realm } };
};

const getSort = (search: URLSearchParams): QuestSortInput[] => {
  const field = search.get('sort');
  if (field !== 'minLevel' && field !== 'xp' && field !== 'gold') {
    return [];
  }
  const direction =
    search.get('direction') === 'DESC' ? SortEnumType.Desc : SortEnumType.Asc;
  return [{ [field]: direction }];
};

const getAriaSort = (search: URLSearchParams, field: string) => {
  if (search.get('sort') !== field) {
    return 'none' as const;
  }
  return search.get('direction') === 'DESC'
    ? ('descending' as const)
    : ('ascending' as const);
};

const getFilters = (search: URLSearchParams): QuestFilterInput => ({
  ...getQuestNameFilter(search),
  ...getQuestMinLevelFilter(search),
  ...getQuestTypeFilter(search),
  ...getQuestRepeatabilityFilter(search),
  ...getQuestRealmFilter(search),
});

export const Quests = (): ReactElement => {
  const [search, setSearch] = useSearchParams();
  const [perPage, setPerPage] = useState(25);
  const [draftSearch, setDraftSearch] = useState(
    () => new URLSearchParams(search),
  );
  const { t } = useTranslation(['common', 'components', 'pages', 'enums']);

  useEffect(() => {
    setDraftSearch(new URLSearchParams(search));
  }, [search]);

  const { loading, error, data, refetch } = useQuery<GetQuestsQuery>(QUESTS, {
    variables: {
      first: perPage,
      where: getFilters(search),
      order: getSort(search),
    },
  });
  const { width } = useWindowDimensions();
  const isMobile = width <= 768;

  const updateDraftFilters = (updates: Record<string, string>) => {
    const nextSearch = new URLSearchParams(draftSearch);
    for (const [key, value] of Object.entries(updates)) {
      if (value === '' || value === 'all') {
        nextSearch.delete(key);
      } else {
        nextSearch.set(key, value);
      }
    }
    setDraftSearch(nextSearch);
  };

  const applyFilters = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextSearch = new URLSearchParams(draftSearch);
    const filtersChanged = QUEST_FILTER_KEYS.some(
      (key) => (nextSearch.get(key) ?? '') !== (search.get(key) ?? ''),
    );
    if (filtersChanged) {
      nextSearch.delete('after');
      nextSearch.delete('before');
    }
    setSearch(nextSearch);
    if (filtersChanged) {
      void refetch({
        first: perPage,
        last: undefined,
        after: undefined,
        before: undefined,
        where: getFilters(nextSearch),
        order: getSort(nextSearch),
      });
    }
  };

  const resetFilters = (): void => {
    const nextSearch = new URLSearchParams(search);
    [...QUEST_FILTER_KEYS, 'after', 'before'].forEach((key) =>
      nextSearch.delete(key),
    );
    setDraftSearch(new URLSearchParams(nextSearch));
    setSearch(nextSearch);
    void refetch({
      first: perPage,
      last: undefined,
      after: undefined,
      before: undefined,
      where: getFilters(nextSearch),
      order: getSort(nextSearch),
    });
  };

  const updateSort = (field: 'minLevel' | 'xp' | 'gold') => {
    const active = search.get('sort') === field;
    let direction = 'ASC';
    if (active && search.get('direction') !== 'ASC') {
      direction = 'ASC';
    } else if (active) {
      direction = 'DESC';
    }
    const nextSearch = new URLSearchParams(search);
    nextSearch.set('sort', field);
    nextSearch.set('direction', direction);
    setSearch(nextSearch);
  };

  const sortHeader = (field: 'minLevel' | 'xp' | 'gold', label: string) => {
    const active = search.get('sort') === field;
    const direction = active ? (search.get('direction') ?? 'ASC') : undefined;
    return (
      <button
        className="button is-ghost p-0 has-text-weight-bold"
        type="button"
        aria-label={`${label}${direction ? `, ${direction === 'ASC' ? 'ascending' : 'descending'}` : ''}`}
        onClick={() => updateSort(field)}
      >
        {label}
        {active && (
          <span className="ml-1">{direction === 'ASC' ? '▲' : '▼'}</span>
        )}
      </button>
    );
  };

  if (loading) {
    return <progress className="progress" />;
  }
  if (error) {
    return <ErrorMessage name={error.name} message={error.message} />;
  }
  if (data?.quests?.nodes == null) {
    return <ErrorMessage customText={t('common:notFound')} />;
  }

  const entries = data.quests.nodes;
  const { pageInfo } = data.quests;
  return (
    <div className="container is-max-widescreen mt-2">
      <nav className="breadcrumb" aria-label="breadcrumbs">
        <ul>
          <li>
            <Link to="/">{t('common:home')}</Link>
          </li>
          <li className="is-active">
            <div className="ml-2">{t('pages:quests.title')}</div>
          </li>
        </ul>
      </nav>

      <form onSubmit={applyFilters}>
        <WarhammerFilterPanel className="quest-filter-panel">
          <div className="quest-filter-grid">
            <WarhammerTextInput
              id="quest-search"
              label={t('pages:quests.search')}
              type="search"
              inputMode="search"
              placeholder={t('components:searchBox.placeholder')}
              value={draftSearch.get('name') ?? ''}
              onChange={(value) => updateDraftFilters({ name: value })}
            />
            <WarhammerTextInput
              id="quest-min-level"
              label={t('pages:quests.minLevel')}
              inputMode="numeric"
              value={draftSearch.get('minLevel') ?? ''}
              onChange={(value) => {
                const parsedValue = Number(value);
                if (
                  value === '' ||
                  (Number.isInteger(parsedValue) &&
                    parsedValue >= 0 &&
                    parsedValue <= 40)
                ) {
                  updateDraftFilters({ minLevel: value });
                }
              }}
            />
            <WarhammerTextInput
              id="quest-max-level"
              label={t('pages:quests.maxLevel')}
              inputMode="numeric"
              value={draftSearch.get('maxLevel') ?? ''}
              onChange={(value) => {
                const parsedValue = Number(value);
                if (
                  value === '' ||
                  (Number.isInteger(parsedValue) &&
                    parsedValue >= 0 &&
                    parsedValue <= 40)
                ) {
                  updateDraftFilters({ maxLevel: value });
                }
              }}
            />
            <WarhammerSelect
              id="quest-type"
              label={t('pages:quests.type')}
              value={draftSearch.get('type') ?? 'all'}
              options={[
                { value: 'all', label: t('pages:quests.allTypes') },
                ...(
                  [
                    'group',
                    'travel',
                    'tome',
                    'rvr',
                    'playerKill',
                    'epic',
                  ] as const
                ).map((type) => ({
                  value: type,
                  label: t(`pages:quests.typeOptions.${type}`),
                })),
              ]}
              onChange={(value) => updateDraftFilters({ type: value })}
            />
            <WarhammerSelect
              id="quest-repeatability"
              label={t('pages:quests.repeatability')}
              value={draftSearch.get('repeatability') ?? 'all'}
              options={[
                { value: 'all', label: t('pages:quests.allRepeatability') },
                {
                  value: QuestRepeatableType.None,
                  label: t('pages:quests.repeatabilityOptions.none'),
                },
                {
                  value: QuestRepeatableType.Done,
                  label: t('pages:quests.repeatabilityOptions.done'),
                },
                {
                  value: QuestRepeatableType.Weekly,
                  label: t('pages:quests.repeatabilityOptions.weekly'),
                },
              ]}
              onChange={(value) => updateDraftFilters({ repeatability: value })}
            />
            <WarhammerSelect
              id="quest-realm"
              label={t('pages:quests.realm')}
              value={draftSearch.get('realm') ?? 'all'}
              options={[
                { value: 'all', label: t('pages:quests.allRealms') },
                { value: Realm.Order, label: t('common:realmOrder') },
                {
                  value: Realm.Destruction,
                  label: t('common:realmDestruction'),
                },
                { value: Realm.Neutral, label: t('common:realmNeutral') },
              ]}
              onChange={(value) => updateDraftFilters({ realm: value })}
            />
          </div>
          <p className="quest-realm-note">{t('pages:quests.realmNote')}</p>
          <div className="quest-filter-actions">
            <WarhammerResetFilters
              disabled={
                !hasQuestFilters(search) && !hasQuestFilters(draftSearch)
              }
              onClick={resetFilters}
            />
            <button className="button is-small" type="submit">
              {t('pages:items.applyFilters')}
            </button>
          </div>
        </WarhammerFilterPanel>
      </form>

      <div className="table-container">
        <table
          className={clsx(
            'table',
            'is-striped',
            'is-hoverable',
            isMobile ? 'is-narrow' : 'is-fullwidth',
            'quest-results-table',
          )}
        >
          <thead>
            <tr>
              <th>{t('pages:quests.name')}</th>
              <th aria-sort={getAriaSort(search, 'minLevel')}>
                {sortHeader('minLevel', t('pages:quests.minLevel'))}
              </th>
              <th align="right" aria-sort={getAriaSort(search, 'xp')}>
                {sortHeader('xp', t('pages:quests.xp'))}
              </th>
              <th
                align="right"
                id="table_gold"
                aria-sort={getAriaSort(search, 'gold')}
              >
                {sortHeader('gold', t('pages:quests.gold'))}
              </th>
              <th>{t('pages:quests.given')}</th>
              <th>{t('pages:quests.choice')}</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((quest) => (
              <tr key={quest.id}>
                <td>
                  <Link to={`/quest/${quest.id}`}>
                    <div className="icon-text">
                      <span className="icon has-text-info">
                        <img
                          src={`/images/icons/${questTypeIcon(
                            quest.type,
                            quest.repeatableType,
                          )}`}
                          alt="Quest Type"
                        />
                      </span>
                      <span>{quest.name}</span>
                    </div>
                  </Link>
                </td>
                <td>{formatQuestNumber.format(quest.minLevel)}</td>
                <td align="right">{formatQuestNumber.format(quest.xp)}</td>
                <td align="right" aria-labelledby="table_gold">
                  <GoldPrice price={quest.gold} />
                </td>
                <td>
                  <div className="mb-2 is-flex">
                    {quest.rewardsGiven.slice(0, 5).map((reward) => (
                      <div key={`${quest.id}-${reward.item.id}`}>
                        <ItemPopupTrigger
                          itemId={reward.item.id}
                          placement="top-start"
                        >
                          <div>
                            <Link to={`/item/${reward.item.id}`}>
                              <figure className="image is-32x32">
                                <div style={{ position: 'relative' }}>
                                  <img
                                    style={{
                                      left: 0,
                                      position: 'absolute',
                                      top: 0,
                                    }}
                                    src={reward.item.iconUrl}
                                    alt={reward.item.name}
                                  />
                                  {reward.count > 1 && (
                                    <div
                                      className="has-text-white"
                                      style={{
                                        position: 'absolute',
                                        right: 4,
                                        top: 0,
                                      }}
                                    >
                                      {reward.count}
                                    </div>
                                  )}
                                </div>
                              </figure>
                            </Link>
                          </div>
                        </ItemPopupTrigger>
                      </div>
                    ))}
                  </div>
                  {quest.rewardsGiven.length > 5 && (
                    <div>{quest.rewardsGiven.length - 5} other items</div>
                  )}
                </td>
                <td>
                  {quest.choiceCount > 0 && quest.rewardsChoice.length > 0 && (
                    <div>Choose {quest.choiceCount}</div>
                  )}

                  <div className="mb-2 is-flex">
                    {quest.rewardsChoice.slice(0, 5).map((reward) => (
                      <div key={`${quest.id}-${reward.item.id}`}>
                        <ItemPopupTrigger
                          itemId={reward.item.id}
                          placement="top-start"
                        >
                          <div>
                            <Link to={`/item/${reward.item.id}`}>
                              <figure className="image is-32x32">
                                <div style={{ position: 'relative' }}>
                                  <img
                                    style={{
                                      left: 0,
                                      position: 'absolute',
                                      top: 0,
                                    }}
                                    src={reward.item.iconUrl}
                                    alt={reward.item.name}
                                  />
                                  {reward.count > 1 && (
                                    <div
                                      className="has-text-white"
                                      style={{
                                        position: 'absolute',
                                        right: 4,
                                        top: 0,
                                      }}
                                    >
                                      {reward.count}
                                    </div>
                                  )}
                                </div>
                              </figure>
                            </Link>
                          </div>
                        </ItemPopupTrigger>
                      </div>
                    ))}
                  </div>
                  {quest.rewardsChoice.length > 5 && (
                    <div>{quest.rewardsChoice.length - 5} other items</div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <QueryPagination
        layout="footer"
        pageInfo={pageInfo}
        perPage={perPage}
        onPerPageChange={setPerPage}
        refetch={refetch}
      />
    </div>
  );
};
