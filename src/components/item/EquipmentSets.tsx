import { gql } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, type SetURLSearchParams } from 'react-router';
import { Stat } from '@/__generated__/graphql';
import type { Career, EquipSlot, ItemRarity } from '@/__generated__/graphql';
import { ErrorMessage } from '@/components/global/ErrorMessage';
import {
  WarhammerFilterPanel,
  WarhammerResetFilters,
  WarhammerSelect,
} from '@/components/global/WarhammerFormControls';
import { itemNameClass } from '@/itemUtils';
import {
  aggregateEquipmentStats,
  type EquipmentStatsItem,
  type EquipmentStatTotal,
} from './equipmentStats';
import catalogue from '@/data/armorSetCatalogue.json';
import './EquipmentSets.scss';

const SET_DISCOVERY = gql`
  query EquipmentSetDiscovery($ids: [ID!]!, $first: Int!) {
    items(where: { id: { in: $ids } }, first: $first) {
      nodes {
        id
        name
        careerRestriction
        levelRequirement
        renownRankRequirement
        itemSet {
          id
          name
        }
      }
    }
  }
`;

const SET_DETAIL_FIELDS = gql`
  fragment EquipmentSetItemDetails on Item {
    id
    name
    iconUrl
    armor
    slot
    rarity
    careerRestriction
    raceRestriction
    levelRequirement
    renownRankRequirement
    stats {
      stat
      value
      percentage
    }
    itemSet {
      id
      name
      items {
        id
        careerRestriction
      }
      bonuses {
        itemsRequired
        bonus {
          __typename
          ... on ItemStat {
            stat
            value
            percentage
          }
          ... on Ability {
            description
          }
        }
      }
    }
  }
`;

const SET_DETAILS = gql`
  query EquipmentSetDetails($ids: [ID!]!, $first: Int!) {
    items(where: { id: { in: $ids } }, first: $first) {
      nodes {
        ...EquipmentSetItemDetails
      }
    }
  }
  ${SET_DETAIL_FIELDS}
`;

const SET_EXTRA_DETAILS = gql`
  query EquipmentSetExtraDetails($ids: [ID!]!, $first: Int!) {
    items(where: { id: { in: $ids } }, first: $first) {
      nodes {
        id
        name
        iconUrl
        armor
        slot
        rarity
        careerRestriction
        raceRestriction
        levelRequirement
        renownRankRequirement
        stats {
          stat
          value
          percentage
        }
        itemSet {
          id
          name
          bonuses {
            itemsRequired
            bonus {
              __typename
              ... on ItemStat {
                stat
                value
                percentage
              }
              ... on Ability {
                description
              }
            }
          }
        }
      }
    }
  }
`;

type SetCatalogueRow = {
  id: number;
  tier: number;
  itemIdsByCareer: Partial<Record<Career, string[]>>;
};
type DiscoveryItem = {
  id: string;
  name: string;
  careerRestriction: Career[];
  levelRequirement: number;
  renownRankRequirement: number;
  itemSet?: { id: string; name: string } | null;
};
type SetBonus = {
  itemsRequired: number;
  bonus:
    | { __typename: 'ItemStat'; stat: Stat; value: number; percentage: boolean }
    | { __typename: 'Ability'; description: string };
};
type SetItem = Omit<EquipmentStatsItem, 'itemSet'> & {
  id: string;
  name: string;
  iconUrl: string;
  armor: number;
  slot: EquipSlot;
  rarity: ItemRarity;
  careerRestriction: Career[];
  raceRestriction: string[];
  levelRequirement: number;
  renownRankRequirement: number;
  itemSet?: {
    id: string;
    name: string;
    items?: { id: string; careerRestriction: Career[] }[];
    bonuses: SetBonus[];
  } | null;
};
type ItemsResult<T> = { items?: { nodes?: T[] | null } | null };
type Candidate = {
  catalog: SetCatalogueRow;
  apiId: string;
  name: string;
  expectedIds: string[];
  missingIds: string[];
  incompatibleIds: string[];
  conflictingSetIds: string[];
  levelRequirement: number;
  renownRankRequirement: number;
};

const compactSetName = (name: string): string => {
  const suffix = name.match(/\bof\s+(?:the\s+)?(.+)$/i)?.[1]?.trim();
  if (suffix) return suffix;

  const armorPattern =
    /\b(?:High Mage(?:['’]s)? (?:Robes|Kit)|Firecaller(?:['’]s)? Robes)$/i;
  const armorName = armorPattern.exec(name);
  if (armorName) {
    const prefix = name
      .slice(0, armorName.index)
      .trim()
      .replace(/['’]s$/i, '');
    if (prefix) return prefix;
  }

  return name;
};
const compatibleWithCareer = (
  restrictions: Career[],
  career: Career,
): boolean => restrictions.length === 0 || restrictions.includes(career);

const updateParam = (
  search: URLSearchParams,
  setSearch: SetURLSearchParams,
  key: string,
  value: string,
): void => {
  const next = new URLSearchParams(search);
  if (value) next.set(key, value);
  else next.delete(key);
  if (key === 'setA' || key === 'setB') {
    [...next.keys()]
      .filter(
        (param) =>
          param.startsWith('loadoutA_') || param.startsWith('loadoutB_'),
      )
      .forEach((param) => next.delete(param));
  }
  next.delete('after');
  next.delete('before');
  setSearch(next, { replace: true });
};

const statText = (total: EquipmentStatTotal | undefined): string => {
  if (!total) return '—';
  const flat = total.flat ? `${total.flat > 0 ? '+' : ''}${total.flat}` : '';
  const percent = total.percent
    ? `${total.percent > 0 ? '+' : ''}${total.percent}%`
    : '';
  return [flat, percent].filter(Boolean).join(' · ') || '—';
};

export const EquipmentSets = ({
  career,
  search,
  setSearch,
}: {
  career?: Career;
  search: URLSearchParams;
  setSearch: SetURLSearchParams;
}): ReactElement => {
  const { t } = useTranslation(['common', 'enums', 'pages']);
  const setCatalogue = catalogue.sets as SetCatalogueRow[];
  const careerIds = career
    ? [
        ...new Set(
          setCatalogue.flatMap((set) => set.itemIdsByCareer[career] ?? []),
        ),
      ]
    : [];
  const discoveryChunks = [
    careerIds.slice(0, 50),
    careerIds.slice(50, 100),
    careerIds.slice(100, 150),
    careerIds.slice(150, 200),
    careerIds.slice(200, 250),
  ];
  const discoveryFirst = useQuery<ItemsResult<DiscoveryItem>>(SET_DISCOVERY, {
    variables: { ids: discoveryChunks[0], first: discoveryChunks[0].length },
    skip: !career || discoveryChunks[0].length === 0,
  });
  const discoverySecond = useQuery<ItemsResult<DiscoveryItem>>(SET_DISCOVERY, {
    variables: { ids: discoveryChunks[1], first: discoveryChunks[1].length },
    skip: !career || discoveryChunks[1].length === 0,
  });
  const discoveryThird = useQuery<ItemsResult<DiscoveryItem>>(SET_DISCOVERY, {
    variables: { ids: discoveryChunks[2], first: discoveryChunks[2].length },
    skip: !career || discoveryChunks[2].length === 0,
  });
  const discoveryFourth = useQuery<ItemsResult<DiscoveryItem>>(SET_DISCOVERY, {
    variables: { ids: discoveryChunks[3], first: discoveryChunks[3].length },
    skip: !career || discoveryChunks[3].length === 0,
  });
  const discoveryFifth = useQuery<ItemsResult<DiscoveryItem>>(SET_DISCOVERY, {
    variables: { ids: discoveryChunks[4], first: discoveryChunks[4].length },
    skip: !career || discoveryChunks[4].length === 0,
  });
  const discoveryQueries = [
    discoveryFirst,
    discoverySecond,
    discoveryThird,
    discoveryFourth,
    discoveryFifth,
  ];
  const loading = discoveryQueries.some((query) => query.loading);
  const error = discoveryQueries.find((query) => query.error)?.error;
  const discovered = discoveryQueries.flatMap(
    (query) => query.data?.items?.nodes ?? [],
  );
  const byId = new Map(discovered.map((item) => [item.id, item]));
  const unmatchedCatalogueSets = new Set<number>();
  const candidates: Candidate[] = (
    career
      ? setCatalogue.flatMap((set) => {
          const expectedIds = set.itemIdsByCareer[career] ?? [];
          if (expectedIds.length === 0) return [];
          const resolved = expectedIds
            .map((id) => byId.get(id))
            .filter((item): item is DiscoveryItem =>
              Boolean(
                item?.itemSet &&
                compatibleWithCareer(item.careerRestriction, career),
              ),
            );
          const apiIds = [...new Set(resolved.map((item) => item.itemSet!.id))];
          if (apiIds.length === 0) {
            unmatchedCatalogueSets.add(set.id);
            return [];
          }
          const apiId = apiIds[0];
          const missingIds = expectedIds.filter(
            (id) => byId.get(id)?.itemSet?.id !== apiId,
          );
          const incompatibleIds = expectedIds.filter((id) => {
            const item = byId.get(id);
            return Boolean(
              item?.itemSet &&
              item.itemSet.id === apiId &&
              !compatibleWithCareer(item.careerRestriction, career),
            );
          });
          return [
            {
              catalog: set,
              apiId,
              name: compactSetName(
                resolved.find((item) => item.itemSet?.id === apiId)?.itemSet
                  ?.name ?? `Set ${set.id}`,
              ),
              expectedIds,
              missingIds,
              incompatibleIds,
              conflictingSetIds: apiIds.slice(1),
              levelRequirement: Math.max(
                ...resolved.map((item) => item.levelRequirement),
              ),
              renownRankRequirement: Math.max(
                ...resolved.map((item) => item.renownRankRequirement),
              ),
            },
          ];
        })
      : []
  ).toSorted(
    (left, right) =>
      left.levelRequirement - right.levelRequirement ||
      left.renownRankRequirement - right.renownRankRequirement ||
      left.catalog.tier - right.catalog.tier ||
      left.name.localeCompare(right.name),
  );

  const firstId = search.get('setA') ?? '';
  const secondId = search.get('setB') ?? '';
  const first = candidates.find(
    (candidate) => String(candidate.catalog.id) === firstId,
  );
  const second = candidates.find(
    (candidate) => String(candidate.catalog.id) === secondId,
  );
  const unmatchedCatalogueSetCount = unmatchedCatalogueSets.size;
  const selectedIds = [
    ...new Set([...(first?.expectedIds ?? []), ...(second?.expectedIds ?? [])]),
  ];
  const detailQuery = useQuery<ItemsResult<SetItem>>(SET_DETAILS, {
    variables: { ids: selectedIds, first: selectedIds.length },
    skip: !first || !second || selectedIds.length === 0,
  });
  const detailItems = detailQuery.data?.items?.nodes ?? [];
  const candidatesForDetails = [first, second].filter(
    (candidate): candidate is Candidate => Boolean(candidate),
  );
  const catalogueIdsByApiSet = new Map<string, Set<string>>();
  for (const candidate of candidatesForDetails) {
    const ids = catalogueIdsByApiSet.get(candidate.apiId) ?? new Set<string>();
    candidate.expectedIds.forEach((id) => ids.add(id));
    catalogueIdsByApiSet.set(candidate.apiId, ids);
  }
  const extraIds = [
    ...new Set(
      detailItems.flatMap(
        (item) =>
          item.itemSet?.items
            ?.filter(
              (member) =>
                career &&
                compatibleWithCareer(member.careerRestriction, career),
            )
            .filter(
              (member) =>
                !catalogueIdsByApiSet.get(item.itemSet!.id)?.has(member.id),
            )
            .map((member) => member.id) ?? [],
      ),
    ),
  ].slice(0, 40);
  const extrasQuery = useQuery<ItemsResult<SetItem>>(SET_EXTRA_DETAILS, {
    variables: { ids: extraIds, first: extraIds.length },
    skip: extraIds.length === 0,
  });
  const allItems = new Map<string, SetItem>([
    ...detailItems.map((item) => [item.id, item] as const),
    ...(extrasQuery.data?.items?.nodes ?? []).map(
      (item) => [item.id, item] as const,
    ),
  ]);

  if (!career) {
    return (
      <WarhammerFilterPanel className="equipment-sets-empty">
        <p>{t('pages:equipment.selectCareerForSets')}</p>
      </WarhammerFilterPanel>
    );
  }
  if (loading) return <progress className="progress" />;
  if (error)
    return (
      <ErrorMessage customText={t('pages:equipment.setDataUnavailable')} />
    );
  if (careerIds.length > 0 && discovered.length === 0) {
    return (
      <ErrorMessage customText={t('pages:equipment.setDataUnavailable')} />
    );
  }

  const setOptions = [
    { value: '', label: t('pages:equipment.chooseSet') },
    ...candidates.map((candidate) => ({
      value: String(candidate.catalog.id),
      label: `${
        candidate.missingIds.length ||
        candidate.incompatibleIds.length ||
        candidate.conflictingSetIds.length
          ? t('pages:equipment.indexedPieceCount', {
              name: candidate.name,
              count: Math.max(
                candidate.expectedIds.length -
                  candidate.missingIds.length -
                  candidate.incompatibleIds.length,
                0,
              ),
              total: candidate.expectedIds.length,
            })
          : candidate.name
      } · ${t('pages:equipment.setRequirementSummary', {
        level: candidate.levelRequirement,
        rankSuffix:
          candidate.renownRankRequirement > 0
            ? ` · RR ${candidate.renownRankRequirement}`
            : '',
      })}`,
    })),
  ];
  const resetComparison = (): void => {
    const next = new URLSearchParams(search);
    [...next.keys()]
      .filter(
        (param) =>
          param === 'setA' ||
          param === 'setB' ||
          param.startsWith('loadoutA_') ||
          param.startsWith('loadoutB_'),
      )
      .forEach((param) => next.delete(param));
    next.delete('after');
    next.delete('before');
    setSearch(next, { replace: true });
  };
  const getPieces = (candidate?: Candidate): SetItem[] => {
    if (!candidate) return [];
    return [...allItems.values()]
      .filter((item) => item.itemSet?.id === candidate.apiId)
      .filter((item) => compatibleWithCareer(item.careerRestriction, career))
      .sort(
        (left, right) =>
          left.slot.localeCompare(right.slot) ||
          left.name.localeCompare(right.name),
      );
  };
  const firstPieces = getPieces(first);
  const secondPieces = getPieces(second);
  const hasDetail = detailItems.length > 0;
  const piecePool = [
    ...new Map(
      [...firstPieces, ...secondPieces].map((item) => [item.id, item]),
    ).values(),
  ];
  const slots = [...new Set(piecePool.map((item) => item.slot))].sort((a, b) =>
    a.localeCompare(b),
  );
  const getLoadout = (side: 'A' | 'B', basePieces: SetItem[]): SetItem[] =>
    slots.flatMap((slot) => {
      const baseItem = basePieces.find((item) => item.slot === slot);
      const override = search.get(`loadout${side}_${slot}`);
      if (override === 'none') return [];
      if (override) {
        const selected = piecePool.find(
          (item) => item.slot === slot && item.id === override,
        );
        if (selected) return [selected];
      }
      return baseItem ? [baseItem] : [];
    });
  const loadoutA = getLoadout('A', firstPieces);
  const loadoutB = getLoadout('B', secondPieces);
  const firstStats = aggregateEquipmentStats(loadoutA as EquipmentStatsItem[]);
  const secondStats = aggregateEquipmentStats(loadoutB as EquipmentStatsItem[]);
  for (const [items, totals] of [
    [loadoutA, firstStats],
    [loadoutB, secondStats],
  ] as const) {
    const recordedArmor = items.reduce((total, item) => total + item.armor, 0);
    if (recordedArmor > 0) {
      const existingArmor = totals.get(Stat.Armor) ?? { flat: 0, percent: 0 };
      totals.set(Stat.Armor, {
        ...existingArmor,
        flat: existingArmor.flat + recordedArmor,
      });
    }
  }
  const statKeys = [
    ...new Set([...firstStats.keys(), ...secondStats.keys()]),
  ].sort((left, right) =>
    t(`enums:stat.${left}`).localeCompare(t(`enums:stat.${right}`)),
  );
  const getDifference = (
    left: EquipmentStatTotal | undefined,
    right: EquipmentStatTotal | undefined,
  ): EquipmentStatTotal => ({
    flat: (right?.flat ?? 0) - (left?.flat ?? 0),
    percent: (right?.percent ?? 0) - (left?.percent ?? 0),
  });
  const formatDifference = (
    left: EquipmentStatTotal | undefined,
    right: EquipmentStatTotal | undefined,
  ): string => {
    const difference = getDifference(left, right);
    const text = statText(difference);
    return text === '—' ? '0' : text;
  };
  const getLoadoutSets = (items: SetItem[]) => [
    ...new Map(
      items.flatMap((item) =>
        item.itemSet
          ? [
              [
                item.itemSet.id,
                {
                  name: compactSetName(item.itemSet.name),
                  count: items.filter(
                    (entry) => entry.itemSet?.id === item.itemSet?.id,
                  ).length,
                  bonuses: item.itemSet.bonuses,
                } as const,
              ],
            ]
          : [],
      ),
    ).values(),
  ];
  const loadoutSetsA = getLoadoutSets(loadoutA);
  const loadoutSetsB = getLoadoutSets(loadoutB);
  const liveMemberIds = (candidate: Candidate | undefined): Set<string> =>
    new Set(
      detailItems
        .filter((item) => item.itemSet?.id === candidate?.apiId)
        .flatMap((item) => item.itemSet?.items ?? [])
        .filter((member) =>
          compatibleWithCareer(member.careerRestriction, career),
        )
        .map((member) => member.id),
    );
  const firstLiveIds = liveMemberIds(first);
  const secondLiveIds = liveMemberIds(second);
  const firstCatalogueMissing =
    first?.expectedIds.filter((id) => !firstLiveIds.has(id)) ?? [];
  const secondCatalogueMissing =
    second?.expectedIds.filter((id) => !secondLiveIds.has(id)) ?? [];
  const firstUnfetchedIds = [...firstLiveIds].filter((id) => !allItems.has(id));
  const secondUnfetchedIds = [...secondLiveIds].filter(
    (id) => !allItems.has(id),
  );
  const allLiveMemberIds = new Set([...firstLiveIds, ...secondLiveIds]);
  const allCatalogueIds = new Set([
    ...(first?.expectedIds ?? []),
    ...(second?.expectedIds ?? []),
  ]);
  const additionalLiveItems = [...allLiveMemberIds].filter(
    (id) => !allCatalogueIds.has(id),
  );
  const unqueriedExtraCount = Math.max(
    additionalLiveItems.length - extraIds.length,
    0,
  );
  const catalogueMismatch = Boolean(
    firstCatalogueMissing.length ||
    secondCatalogueMissing.length ||
    (first &&
      [...firstLiveIds].some((id) => !first.expectedIds.includes(id))) ||
    (second &&
      [...secondLiveIds].some((id) => !second.expectedIds.includes(id))),
  );
  const comparisonIncomplete = Boolean(
    firstUnfetchedIds.length ||
    secondUnfetchedIds.length ||
    unqueriedExtraCount ||
    first?.conflictingSetIds.length ||
    second?.conflictingSetIds.length ||
    detailQuery.error ||
    extrasQuery.error,
  );
  const renderSetPieces = (
    candidate: Candidate | undefined,
    basePieces: SetItem[],
    loadout: SetItem[],
    side: 'A' | 'B',
  ) => (
    <section className="equipment-set-column">
      <h2>
        {t(
          side === 'A'
            ? 'pages:equipment.loadoutA'
            : 'pages:equipment.loadoutB',
          { name: candidate?.name ?? t('pages:equipment.chooseSet') },
        )}
      </h2>
      {piecePool.length === 0 ? (
        <p className="equipment-set-muted">{t('pages:equipment.chooseSet')}</p>
      ) : (
        <ul className="equipment-set-piece-list">
          {slots.map((slot) => {
            const baseItem = basePieces.find((item) => item.slot === slot);
            const item = loadout.find((entry) => entry.slot === slot);
            const slotOptions = piecePool.filter(
              (entry) => entry.slot === slot,
            );
            return (
              <li key={`${side}-${slot}`}>
                {item ? (
                  <Link
                    to={`/item/${item.id}`}
                    className="equipment-set-piece-icon"
                    aria-label={item.name}
                  >
                    <img src={item.iconUrl} alt="" loading="lazy" />
                  </Link>
                ) : (
                  <span
                    className="equipment-set-piece-icon equipment-set-piece-empty"
                    aria-hidden="true"
                  />
                )}
                <div className="equipment-set-piece-copy">
                  <span className="equipment-set-piece-slot">
                    {t(`enums:itemSlot.${slot}`)}
                  </span>
                  {item ? (
                    <>
                      <Link
                        to={`/item/${item.id}`}
                        className={itemNameClass(item)}
                      >
                        {item.name}
                      </Link>
                      {candidate &&
                        !(
                          candidate.catalog.itemIdsByCareer[career] ?? []
                        ).includes(item.id) && (
                          <span className="equipment-set-unindexed">
                            {t('pages:equipment.notInSourceIndex')}
                          </span>
                        )}
                      <span className="equipment-set-requirements">
                        {item.levelRequirement > 0 &&
                          t('pages:equipment.levelRequirement', {
                            level: item.levelRequirement,
                          })}
                        {item.levelRequirement > 0 &&
                          item.renownRankRequirement > 0 &&
                          ' · '}
                        {item.renownRankRequirement > 0 &&
                          t('pages:equipment.renownRequirement', {
                            rank: item.renownRankRequirement,
                          })}
                      </span>
                      {item.raceRestriction.length > 0 && (
                        <span className="equipment-set-requirements">
                          {t('pages:equipment.raceRestriction', {
                            races: item.raceRestriction
                              .map((race) => t(`enums:race.${race}`))
                              .join(', '),
                          })}
                        </span>
                      )}
                    </>
                  ) : (
                    <span className="equipment-set-muted">
                      {t('pages:equipment.unequipped')}
                    </span>
                  )}
                  {slotOptions.length > 1 && (
                    <WarhammerSelect
                      id={`loadout-${side}-${slot}`}
                      label={t('pages:equipment.choosePiece', {
                        slot: t(`enums:itemSlot.${slot}`),
                      })}
                      value={item?.id ?? 'none'}
                      options={[
                        {
                          value: 'none',
                          label: t('pages:equipment.unequipped'),
                        },
                        ...slotOptions.map((option) => ({
                          value: option.id,
                          label: `${option.name}${option.levelRequirement > 0 ? ` · ${t('pages:equipment.setRequirementSummary', { level: option.levelRequirement, rankSuffix: '' })}` : ''}`,
                        })),
                      ]}
                      onChange={(value) => {
                        const next = new URLSearchParams(search);
                        const param = `loadout${side}_${slot}`;
                        if (
                          value === baseItem?.id ||
                          (value === 'none' && !baseItem)
                        )
                          next.delete(param);
                        else next.set(param, value);
                        setSearch(next, { replace: true });
                      }}
                    />
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {candidate &&
        ((candidate === first && firstCatalogueMissing.length > 0) ||
          (candidate === second && secondCatalogueMissing.length > 0)) && (
          <p className="equipment-set-warning">
            {t('pages:equipment.catalogueSetMismatch', {
              count:
                candidate === first
                  ? firstCatalogueMissing.length
                  : secondCatalogueMissing.length,
            })}
          </p>
        )}
    </section>
  );

  return (
    <>
      <WarhammerFilterPanel className="equipment-set-filter-panel">
        <div className="equipment-set-picker-grid">
          <WarhammerSelect
            id="equipment-set-first"
            label={t('pages:equipment.firstSet')}
            value={firstId}
            options={setOptions.filter(
              (option) =>
                !secondId || option.value !== secondId || option.value === '',
            )}
            onChange={(value) => updateParam(search, setSearch, 'setA', value)}
          />
          <WarhammerSelect
            id="equipment-set-second"
            label={t('pages:equipment.secondSet')}
            value={secondId}
            options={setOptions.filter(
              (option) =>
                !firstId || option.value !== firstId || option.value === '',
            )}
            onChange={(value) => updateParam(search, setSearch, 'setB', value)}
          />
        </div>
        <div className="equipment-set-reset-row">
          <WarhammerResetFilters
            disabled={!firstId && !secondId}
            onClick={resetComparison}
          />
        </div>
        {candidates.length === 0 && (
          <p className="equipment-set-warning">
            {t('pages:equipment.noCompatibleSets')}
          </p>
        )}
        {unmatchedCatalogueSetCount > 0 && (
          <p className="equipment-set-data-note" role="status">
            {t('pages:equipment.unmatchedCatalogueSetCount', {
              count: unmatchedCatalogueSetCount,
            })}
          </p>
        )}
        {candidates.some(
          (candidate) =>
            candidate.missingIds.length > 0 ||
            candidate.incompatibleIds.length > 0 ||
            candidate.conflictingSetIds.length > 0,
        ) && (
          <p className="equipment-set-data-note">
            {t('pages:equipment.catalogueCoverageNote')}
          </p>
        )}
      </WarhammerFilterPanel>

      {firstId && secondId && firstId === secondId && (
        <p className="equipment-set-warning" role="status">
          {t('pages:equipment.chooseDifferentSets')}
        </p>
      )}
      {first &&
        second &&
        firstId !== secondId &&
        (detailQuery.loading || extrasQuery.loading) && (
          <progress className="progress" />
        )}
      {first && second && firstId !== secondId && detailQuery.error && (
        <ErrorMessage
          name={detailQuery.error.name}
          message={detailQuery.error.message}
        />
      )}
      {first && second && firstId !== secondId && hasDetail && (
        <>
          {catalogueMismatch && (
            <div className="equipment-set-warning" role="status">
              {t('pages:equipment.catalogueComparisonWarning')}
            </div>
          )}
          {comparisonIncomplete && (
            <div className="equipment-set-warning" role="status">
              {t('pages:equipment.partialComparisonWarning')}
            </div>
          )}
          {(loadoutA.length !== loadoutB.length ||
            slots.some(
              (slot) =>
                loadoutA.some((item) => item.slot === slot) !==
                loadoutB.some((item) => item.slot === slot),
            )) && (
            <div className="equipment-set-warning" role="status">
              {t('pages:equipment.loadoutCoverageDiffers')}
            </div>
          )}
          <div className="equipment-set-pieces-grid">
            {renderSetPieces(first, firstPieces, loadoutA, 'A')}
            {renderSetPieces(second, secondPieces, loadoutB, 'B')}
          </div>
          <WarhammerFilterPanel className="equipment-set-comparison-panel">
            <h2>{t('pages:equipment.statisticsComparison')}</h2>
            <div className="table-container">
              <table className="table is-fullwidth is-striped equipment-set-stats-table">
                <thead>
                  <tr>
                    <th>{t('pages:itemCompare.stats')}</th>
                    <th>
                      {t('pages:equipment.loadoutName', { name: first.name })} (
                      {loadoutA.length})
                    </th>
                    <th>
                      {t('pages:equipment.loadoutName', { name: second.name })}{' '}
                      ({loadoutB.length})
                    </th>
                    <th>{t('pages:itemCompare.difference')}</th>
                  </tr>
                </thead>
                <tbody>
                  {statKeys.map((stat) => {
                    const left = firstStats.get(stat);
                    const right = secondStats.get(stat);
                    const difference = formatDifference(left, right);
                    const gained =
                      (right?.flat ?? 0) > (left?.flat ?? 0) ||
                      (right?.percent ?? 0) > (left?.percent ?? 0);
                    const lost =
                      (right?.flat ?? 0) < (left?.flat ?? 0) ||
                      (right?.percent ?? 0) < (left?.percent ?? 0);
                    return (
                      <tr key={stat}>
                        <th>{t(`enums:stat.${stat}`)}</th>
                        <td>{statText(left)}</td>
                        <td>{statText(right)}</td>
                        <td
                          className={
                            gained
                              ? 'has-text-success'
                              : lost
                                ? 'has-text-danger'
                                : undefined
                          }
                        >
                          {difference}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="equipment-set-bonuses-grid">
              {[
                {
                  label: t('pages:equipment.loadoutName', { name: first.name }),
                  sets: loadoutSetsA,
                },
                {
                  label: t('pages:equipment.loadoutName', {
                    name: second.name,
                  }),
                  sets: loadoutSetsB,
                },
              ].map((loadout) => (
                <section key={loadout.label}>
                  <h3>
                    {t('pages:equipment.loadoutBonuses', {
                      name: loadout.label,
                    })}
                  </h3>
                  {loadout.sets.length === 0 ? (
                    <p>{t('pages:equipment.noSetBonuses')}</p>
                  ) : (
                    loadout.sets.map((set) => (
                      <div
                        key={set.name}
                        className="equipment-loadout-bonus-set"
                      >
                        <h4>
                          {set.name} ·{' '}
                          {t('pages:equipment.pieceCount', {
                            count: set.count,
                          })}
                        </h4>
                        {set.bonuses.length === 0 ? (
                          <p>{t('pages:equipment.noSetBonuses')}</p>
                        ) : (
                          <ul>
                            {set.bonuses.map((bonus, index) => (
                              <li
                                key={`${set.name}-${bonus.itemsRequired}-${index}`}
                              >
                                <strong>
                                  {t('pages:equipment.pieceThreshold', {
                                    count: bonus.itemsRequired,
                                  })}
                                </strong>{' '}
                                {bonus.bonus.__typename === 'ItemStat' ? (
                                  <span>
                                    <span className="equipment-set-bonus-type">
                                      {t('pages:equipment.statBonus')}:
                                    </span>{' '}
                                    {t(`enums:stat.${bonus.bonus.stat}`)}{' '}
                                    {bonus.bonus.value > 0 ? '+' : ''}
                                    {bonus.bonus.value}
                                    {bonus.bonus.percentage ? '%' : ''}
                                  </span>
                                ) : (
                                  <span>
                                    <span className="equipment-set-bonus-type">
                                      {t('pages:equipment.conditionalEffect')}:
                                    </span>{' '}
                                    {bonus.bonus.description}
                                  </span>
                                )}
                                {set.count >= bonus.itemsRequired && (
                                  <span className="equipment-set-active">
                                    {t('pages:equipment.active')}
                                  </span>
                                )}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    ))
                  )}
                </section>
              ))}
            </div>
            <div className="equipment-set-delta-summary">
              <section>
                <h3>{t('pages:equipment.higherRecordedLoadoutValues')}</h3>
                <ul>
                  {statKeys
                    .filter((stat) => {
                      const delta = getDifference(
                        firstStats.get(stat),
                        secondStats.get(stat),
                      );
                      return delta.flat > 0 || delta.percent > 0;
                    })
                    .map((stat) => (
                      <li key={stat}>
                        {t(`enums:stat.${stat}`)}{' '}
                        <strong>
                          {formatDifference(
                            firstStats.get(stat),
                            secondStats.get(stat),
                          )}
                        </strong>
                      </li>
                    ))}
                </ul>
              </section>
              <section>
                <h3>{t('pages:equipment.lowerRecordedLoadoutValues')}</h3>
                <ul>
                  {statKeys
                    .filter((stat) => {
                      const delta = getDifference(
                        firstStats.get(stat),
                        secondStats.get(stat),
                      );
                      return delta.flat < 0 || delta.percent < 0;
                    })
                    .map((stat) => (
                      <li key={stat}>
                        {t(`enums:stat.${stat}`)}{' '}
                        <strong>
                          {formatDifference(
                            firstStats.get(stat),
                            secondStats.get(stat),
                          )}
                        </strong>
                      </li>
                    ))}
                </ul>
              </section>
            </div>
            <p className="equipment-set-comparison-footnote">
              {t('pages:equipment.loadoutComparisonMethodNote')}
            </p>
          </WarhammerFilterPanel>
        </>
      )}
    </>
  );
};
