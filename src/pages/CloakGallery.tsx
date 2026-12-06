import { gql } from '@apollo/client';
import { useApolloClient, useQuery } from '@apollo/client/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import {
  WarhammerFilterPanel,
  WarhammerSelect,
} from '@/components/global/WarhammerFormControls';
import {
  Career,
  type CloakGalleryPageQuery,
  type CloakGalleryPageQueryVariables,
  type CloakGallerySourcesQuery,
  type CloakGallerySourcesQueryVariables,
  Gender,
  ItemRarity,
  Race,
  Realm,
} from '@/__generated__/graphql';
import cloakGalleryReferenceScope from '@/data/cloakGalleryReferenceScope.json';
import type { WarhammerOption } from '@/components/global/WarhammerFormControls';
import { vendorCreatureWithRecordedLocation } from '@/components/item/vendorCreature';
import { getCareerRealm } from '@/components/kill/careerRealm';
import { careerIcon } from '@/utils';
import { itemNameClass } from '@/itemUtils';
import './CloakGallery.scss';

const CLOAKS = gql`
  query CloakGalleryPage($itemIds: [ID!]!, $first: Int!, $after: String) {
    items(where: { id: { in: $itemIds } }, first: $first, after: $after) {
      nodes {
        id
        name
        rarity
        modelId
        dyeable
        basePrimaryDye {
          id
        }
        baseSecondaryDye {
          id
        }
      }
      pageInfo {
        hasNextPage
        endCursor
      }
    }
  }
`;

const CLOAK_SOURCES = gql`
  query CloakGallerySources($itemIds: [ID!]!, $first: Int!) {
    items(where: { id: { in: $itemIds } }, first: $first) {
      nodes {
        id
        rewardedFromQuests(first: 3) {
          totalCount
          nodes {
            id
            name
            raceRestriction
            careerRestriction
            starterCreatures {
              id
              name
              realm
            }
          }
        }
        rewardedFromChapters(first: 3) {
          totalCount
          nodes {
            id
            name
            rewards {
              realm
              item {
                id
              }
            }
          }
        }
        soldByVendors(first: 3) {
          totalCount
          nodes {
            creatures {
              id
              name
              realm
              spawns {
                id
              }
            }
          }
        }
      }
    }
  }
`;

const CLOAK_VENDOR_LIST = gql`
  query CloakGalleryVendorList($itemId: ID!, $first: Int!, $after: String) {
    item(id: $itemId) {
      id
      soldByVendors(first: $first, after: $after) {
        nodes {
          creatures {
            id
            name
            realm
            spawns {
              id
            }
          }
        }
        pageInfo {
          hasNextPage
          endCursor
        }
      }
    }
  }
`;

const raceChoices: readonly [Race, string, Career, readonly Gender[]][] = [
  [Race.Dwarf, 'Dwarf', Career.IronBreaker, [Gender.Male, Gender.Female]],
  [
    Race.Empire,
    'Empire',
    Career.KnightOfTheBlazingSun,
    [Gender.Male, Gender.Female],
  ],
  [Race.HighElf, 'High Elf', Career.SwordMaster, [Gender.Male, Gender.Female]],
  [Race.Orc, 'Orc', Career.BlackOrc, [Gender.Male]],
  [Race.Goblin, 'Goblin', Career.Shaman, [Gender.Male]],
  [Race.Chaos, 'Chaos', Career.Magus, [Gender.Male, Gender.Female]],
  [Race.DarkElf, 'Dark Elf', Career.Sorcerer, [Gender.Male, Gender.Female]],
];

const bodyCodeByRaceGender: Record<string, CloakBody> = {
  [`${Race.Dwarf}:${Gender.Male}`]: 'dwm',
  [`${Race.Dwarf}:${Gender.Female}`]: 'dwf',
  [`${Race.Empire}:${Gender.Male}`]: 'emm',
  [`${Race.Empire}:${Gender.Female}`]: 'emf',
  [`${Race.HighElf}:${Gender.Male}`]: 'hem',
  [`${Race.HighElf}:${Gender.Female}`]: 'hef',
  [`${Race.Orc}:${Gender.Male}`]: 'orm',
  [`${Race.Goblin}:${Gender.Male}`]: 'gom',
  [`${Race.Chaos}:${Gender.Male}`]: 'cmm',
  [`${Race.Chaos}:${Gender.Female}`]: 'cmf',
  [`${Race.DarkElf}:${Gender.Male}`]: 'dem',
  [`${Race.DarkElf}:${Gender.Female}`]: 'def',
};

type CloakItem = NonNullable<
  NonNullable<CloakGalleryPageQuery['items']>['nodes']
>[number];
type CloakBody = keyof typeof cloakGalleryReferenceScope.bodies;
type CloakSources = NonNullable<
  NonNullable<CloakGallerySourcesQuery['items']>['nodes']
>[number];
type CloakVendor = {
  id: string;
  name: string;
  realm: Realm | null;
  spawns: Array<{ id: string }>;
};
type CloakGalleryCard = {
  key: string;
  item: CloakItem;
  identicalItems: CloakItem[];
  origins: string[];
};
type CloakGallerySort =
  | 'name-asc'
  | 'name-desc'
  | 'source'
  | 'rarity-desc'
  | 'rarity-asc'
  | 'dyeable-first';
type CloakGalleryRenderManifest = {
  schemaVersion: 1;
  background: '#252522';
  images: Array<{
    key: string;
    renderKey?: string;
    appearanceKey?: string;
    race?: Race;
    gender?: Gender;
    image: string;
    view: 'rear';
    background: '#252522';
    transparent: false;
  }>;
};

const cloakAppearanceKey = (item: CloakItem) =>
  item.modelId == null
    ? `item:${item.id}`
    : `model:${item.modelId}:dye:${item.dyeable}:primary:${item.basePrimaryDye?.id ?? 'none'}:secondary:${item.baseSecondaryDye?.id ?? 'none'}`;
const uniqueCloakAppearanceCount = (items: CloakItem[]) =>
  new Set(items.map(cloakAppearanceKey)).size;
const formatCatalogueOrigin = (origin: string) =>
  origin
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((word) => `${word[0].toLocaleUpperCase()}${word.slice(1)}`)
    .join(' ');

type CloakVendorListResult = {
  item?: {
    soldByVendors?: {
      nodes?: Array<{ creatures: CloakVendor[] }> | null;
      pageInfo: { hasNextPage: boolean; endCursor: string | null };
    } | null;
  } | null;
};

const CloakVendorDetails = ({
  itemId,
  previewVendors,
  previewReady,
  selectedRealm,
}: {
  itemId: string;
  previewVendors: CloakVendor[];
  previewReady: boolean;
  selectedRealm: Realm;
}) => {
  const client = useApolloClient();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [vendorRecords, setVendorRecords] = useState<CloakVendor[] | null>(
    null,
  );
  const [failed, setFailed] = useState(false);
  const loadVendors = async () => {
    setLoading(true);
    setFailed(false);
    try {
      const all: CloakVendor[] = [];
      let after: string | null = null;
      let hasNextPage = true;
      while (hasNextPage) {
        const response = await client.query<
          CloakVendorListResult,
          { itemId: string; first: number; after: string | null }
        >({
          query: CLOAK_VENDOR_LIST,
          variables: { itemId, first: 50, after },
          fetchPolicy: 'network-only',
        });
        const page: CloakVendorListResult = response.data ?? {};
        const connection:
          | NonNullable<
              NonNullable<CloakVendorListResult['item']>['soldByVendors']
            >
          | null
          | undefined = page.item?.soldByVendors;
        all.push(
          ...(connection?.nodes ?? []).flatMap((offer) => offer.creatures),
        );
        hasNextPage = connection?.pageInfo.hasNextPage ?? false;
        after = connection?.pageInfo.endCursor ?? null;
        if (hasNextPage && !after) throw new Error('Missing vendor cursor');
      }
      setVendorRecords(all);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  };
  const onToggle = (event: React.SyntheticEvent<HTMLDetailsElement>) => {
    const isOpen = event.currentTarget.open;
    setOpen(isOpen);
    if (isOpen && vendorRecords == null && !loading) void loadVendors();
  };
  const shownVendors = useMemo(() => {
    const candidates = vendorRecords
      ? vendorRecords.filter(
          (vendor) =>
            vendor.realm === selectedRealm ||
            vendor.realm === Realm.Neutral ||
            vendor.realm == null,
        )
      : previewVendors;
    const grouped = new Map<string, CloakVendor[]>();
    for (const vendor of candidates) {
      const key = vendor.name.trim().toLocaleLowerCase();
      grouped.set(key, [...(grouped.get(key) ?? []), vendor]);
    }
    return [...grouped.values()].map((aliases) =>
      vendorCreatureWithRecordedLocation(aliases)!,
    );
  }, [previewVendors, selectedRealm, vendorRecords]);
  const vendorCount =
    vendorRecords != null || previewReady ? shownVendors.length : null;
  return (
    <details
      className="cloak-gallery-page__vendors"
      onToggle={onToggle}
      open={open}
    >
      <summary>
        {vendorCount == null ? 'View Vendors' : `View Vendors (${vendorCount})`}
      </summary>
      {loading && <p role="status">Loading eligible vendors…</p>}
      {failed && (
        <p role="alert">
          Vendor list unavailable.{' '}
          <button onClick={() => void loadVendors()}>Retry</button>
        </p>
      )}
      {vendorRecords != null && !shownVendors.length && (
        <p>No eligible vendors listed.</p>
      )}
      <ul>
        {shownVendors.map((vendor) => (
          <li key={vendor.id}>
            <Link to={`/creature/${vendor.id}`}>{vendor.name}</Link>
            {vendor.realm == null && <span> · Eligibility unknown</span>}
          </li>
        ))}
      </ul>
    </details>
  );
};

const CloakGallery = () => {
  const { t } = useTranslation('pages');
  const client = useApolloClient();
  const [race, setRace] = useState<Race>(Race.Orc);
  const [gender, setGender] = useState<Gender>(Gender.Male);
  const [chaosBodyGroup, setChaosBodyGroup] = useState<
    'chosen-marauder' | 'zealot-magus'
  >('zealot-magus');
  const [search, setSearch] = useState('');
  const [dyeableOnly, setDyeableOnly] = useState(false);
  const [origin, setOrigin] = useState('All');
  const [sort, setSort] = useState<CloakGallerySort>('name-asc');
  const [featuredCloak, setFeaturedCloak] = useState('');
  const [renderImages, setRenderImages] = useState<Record<string, string>>({});
  const [sourcesById, setSourcesById] = useState<Record<string, CloakSources>>(
    {},
  );
  const requestedSourceIds = useRef(new Set<string>());
  const inFlightCatalogueBodies = useRef(new Set<CloakBody>());
  const completeCatalogueBodies = useRef(new Set<CloakBody>());
  const [catalogueCompleteFor, setCatalogueCompleteFor] =
    useState<CloakBody | null>(null);
  const [catalogueLoadFailedFor, setCatalogueLoadFailedFor] =
    useState<CloakBody | null>(null);

  useEffect(() => {
    let active = true;
    void fetch('/gear-preview/cloak-gallery/manifest.json')
      .then((response) => {
        if (!response.ok) throw new Error('Cloak render manifest unavailable.');
        return response.json() as Promise<CloakGalleryRenderManifest>;
      })
      .then((manifest) => {
        if (
          !active ||
          manifest.schemaVersion !== 1 ||
          manifest.background !== '#252522' ||
          !Array.isArray(manifest.images)
        )
          return;
        setRenderImages(
          Object.fromEntries(
            manifest.images
              .filter(
                (entry) =>
                  entry.view === 'rear' &&
                  entry.background === '#252522' &&
                  !entry.transparent,
              )
              .flatMap((entry) => {
                const imageUrl = `/gear-preview/cloak-gallery/${entry.image}`;
                const keys = [entry.key];
                if (entry.renderKey) keys.push(entry.renderKey);
                else if (entry.appearanceKey && entry.race && entry.gender)
                  keys.push(
                    `${entry.appearanceKey}|${entry.race}|${entry.gender}`,
                  );
                return keys.map((key) => [key, imageUrl]);
              }),
          ),
        );
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const selectedRace = raceChoices.find(([value]) => value === race);
  const sampleCareer =
    race === Race.Chaos
      ? chaosBodyGroup === 'chosen-marauder'
        ? Career.Chosen
        : Career.Magus
      : (selectedRace?.[2] ?? Career.BlackOrc);
  const eligibleGenders =
    race === Race.Chaos && chaosBodyGroup === 'chosen-marauder'
      ? [Gender.Male]
      : (selectedRace?.[3] ?? [Gender.Male]);
  const genderIndex = gender === Gender.Female ? 2 : 1;
  const selectedRealm =
    getCareerRealm(sampleCareer) === 'order' ? Realm.Order : Realm.Destruction;
  const selectedBody =
    race === Race.Chaos && chaosBodyGroup === 'chosen-marauder'
      ? 'cwm'
      : (bodyCodeByRaceGender[`${race}:${gender}`] ?? 'orm');
  const curatedBodyEntries = cloakGalleryReferenceScope.bodies[selectedBody];
  const curatedItemIds = useMemo(
    () => curatedBodyEntries.map(({ itemId }) => itemId),
    [curatedBodyEntries],
  );
  const { data, loading, error, fetchMore } = useQuery<
    CloakGalleryPageQuery,
    CloakGalleryPageQueryVariables
  >(CLOAKS, {
    variables: { itemIds: curatedItemIds, first: 50, after: null },
    fetchPolicy: 'cache-first',
    notifyOnNetworkStatusChange: true,
  });
  const items = data?.items?.nodes ?? [];
  useEffect(() => {
    if (loading || !data?.items) return;
    if (completeCatalogueBodies.current.has(selectedBody)) {
      setCatalogueCompleteFor(selectedBody);
      return;
    }
    if (catalogueLoadFailedFor === selectedBody) return;
    if (inFlightCatalogueBodies.current.has(selectedBody)) return;
    inFlightCatalogueBodies.current.add(selectedBody);
    setCatalogueCompleteFor(null);
    void (async () => {
      try {
        let connection = data.items;
        while (connection?.pageInfo.hasNextPage) {
          const after = connection.pageInfo.endCursor;
          if (!after)
            throw new Error('Cloak catalogue page cursor unavailable.');
          const page = await fetchMore({
            variables: { after },
            updateQuery: (previous, { fetchMoreResult }) => {
              if (!fetchMoreResult?.items || !previous.items) return previous;
              const previousNodes = previous.items.nodes ?? [];
              const nextNodes = fetchMoreResult.items.nodes ?? [];
              const seen = new Set(previousNodes.map((item) => item.id));
              return {
                ...fetchMoreResult,
                items: {
                  ...fetchMoreResult.items,
                  nodes: [
                    ...previousNodes,
                    ...nextNodes.filter((item) => !seen.has(item.id)),
                  ],
                },
              };
            },
          });
          if (!page.data.items)
            throw new Error('Cloak catalogue page unavailable.');
          connection = page.data.items;
        }
        completeCatalogueBodies.current.add(selectedBody);
        setCatalogueCompleteFor(selectedBody);
      } catch {
        setCatalogueLoadFailedFor(selectedBody);
      } finally {
        inFlightCatalogueBodies.current.delete(selectedBody);
      }
    })();
  }, [
    catalogueLoadFailedFor,
    data?.items?.nodes,
    fetchMore,
    loading,
    selectedBody,
  ]);
  const catalogueReady = catalogueCompleteFor === selectedBody;
  const itemIds = useMemo(() => items.map(({ id }) => id), [items]);
  const itemIdsKey = itemIds.join(',');
  useEffect(() => {
    const pendingIds = itemIds.filter(
      (id) => !requestedSourceIds.current.has(id),
    );
    if (!pendingIds.length) return;
    const batches = Array.from(
      { length: Math.ceil(pendingIds.length / 20) },
      (_, index) => pendingIds.slice(index * 20, (index + 1) * 20),
    );
    for (const id of pendingIds) requestedSourceIds.current.add(id);
    void Promise.all(
      batches.map((batch) =>
        client.query<
          CloakGallerySourcesQuery,
          CloakGallerySourcesQueryVariables
        >({
          query: CLOAK_SOURCES,
          variables: { itemIds: batch, first: batch.length },
          fetchPolicy: 'cache-first',
        }),
      ),
    )
      .then((results) => {
        const sources = results.flatMap(
          (result) => result.data?.items?.nodes ?? [],
        );
        setSourcesById((current) => ({
          ...current,
          ...Object.fromEntries(sources.map((source) => [source.id, source])),
        }));
      })
      .catch(() => {
        for (const id of pendingIds) requestedSourceIds.current.delete(id);
      });
  }, [client, itemIdsKey]);
  const sourceById = new Map(Object.entries(sourcesById));
  const renderKey = (item: CloakItem) => {
    if (item.modelId == null) return `${item.id}-${race}-${gender}`;
    const appearanceKey = [
      item.modelId,
      item.dyeable,
      item.basePrimaryDye?.id ?? 'none',
      item.baseSecondaryDye?.id ?? 'none',
    ].join(':');
    return `${appearanceKey}|${race}|${gender}`;
  };
  const acquisitionByItem = (item: CloakItem) => {
    const sources = sourceById.get(item.id);
    const curatedOrigin = curatedBodyEntries.find(
      (entry) => entry.itemId === item.id,
    )?.origin;
    const names = [
      ...(curatedOrigin
        ? [`Origin · ${formatCatalogueOrigin(curatedOrigin)}`]
        : []),
      ...(sources?.rewardedFromQuests?.nodes ?? [])
        .filter((quest) => {
          const raceMatches =
            !quest.raceRestriction.length ||
            quest.raceRestriction.includes(race);
          const careerMatches =
            !quest.careerRestriction.length ||
            quest.careerRestriction.includes(sampleCareer);
          const giverRealms = new Set(
            quest.starterCreatures
              .map((creature) => creature.realm)
              .filter((realm): realm is Realm => realm != null),
          );
          const realmMatches =
            !giverRealms.size ||
            giverRealms.size > 1 ||
            giverRealms.has(Realm.Neutral) ||
            giverRealms.has(selectedRealm) ||
            quest.starterCreatures.some((creature) => creature.realm == null);
          return raceMatches && careerMatches && realmMatches;
        })
        .map((entry) => {
          const realmUnknown = entry.starterCreatures.some(
            (creature) => creature.realm == null,
          );
          return `Quest · ${entry.name}${realmUnknown ? ' · Eligibility unknown' : ''}`;
        }),
      ...(sources?.rewardedFromChapters?.nodes ?? [])
        .filter((chapter) =>
          chapter.rewards.some(
            (reward) =>
              reward.item.id === item.id &&
              (reward.realm === selectedRealm ||
                reward.realm === Realm.Neutral),
          ),
        )
        .map((entry) => `Chapter · ${entry.name}`),
    ];
    return [...new Set(names)].sort((a, b) => a.localeCompare(b));
  };
  const originByItem = (item: CloakItem) => {
    const sources = sourceById.get(item.id);
    const origins = [
      ...acquisitionByItem(item).filter((source) =>
        source.startsWith('Origin ·'),
      ),
      ...acquisitionByItem(item).filter((source) =>
        source.startsWith('Chapter ·'),
      ),
      ...acquisitionByItem(item).filter((source) =>
        source.startsWith('Quest ·'),
      ),
    ];
    const vendors = eligibleVendors(item, sources);
    if (vendors.length) origins.push('Vendors');
    return [...new Set(origins)].sort((a, b) => a.localeCompare(b));
  };

  const eligibleVendors = (
    item: CloakItem,
    sources = sourceById.get(item.id),
  ) => {
    const candidates = (sources?.soldByVendors?.nodes ?? []).flatMap((offer) =>
      (offer.creatures ?? []).filter(
        (creature): creature is CloakVendor =>
          creature.realm === Realm.Neutral ||
          creature.realm === selectedRealm ||
          creature.realm == null,
      ),
    );
    const byName = new Map<string, CloakVendor[]>();
    for (const creature of candidates) {
      const key = creature.name.trim().toLocaleLowerCase();
      byName.set(key, [...(byName.get(key) ?? []), creature]);
    }
    return [...byName.values()].map((aliases) => ({
      ...vendorCreatureWithRecordedLocation(aliases)!,
      eligibilityUnknown: aliases.every((creature) => creature.realm == null),
    }));
  };

  const catalogueItems = items.filter((item) => {
    const nameMatches = item.name
      .toLocaleLowerCase()
      .includes(search.trim().toLocaleLowerCase());
    return nameMatches && (!dyeableOnly || item.dyeable);
  });
  const originOptions = useMemo(() => {
    const values = catalogueItems.flatMap((item) => originByItem(item));
    return ['All', ...new Set(values).values()].sort((a, b) =>
      a === 'All' ? -1 : b === 'All' ? 1 : a.localeCompare(b),
    );
  }, [catalogueItems, sourcesById]);

  const originOptionsWithCounts = [
    {
      value: 'All',
      label: `All · ${uniqueCloakAppearanceCount(catalogueItems)}`,
    },
    ...originOptions
      .filter((value) => value !== 'All')
      .map((value) => ({
        value,
        label: `${value} · ${uniqueCloakAppearanceCount(catalogueItems.filter((item) => originByItem(item).includes(value)))}`,
      })),
  ];
  const sortOptions: WarhammerOption[] = [
    { value: 'name-asc', label: t('cloakGallery.sort.nameAsc') },
    { value: 'name-desc', label: t('cloakGallery.sort.nameDesc') },
    { value: 'source', label: t('cloakGallery.sort.source') },
    { value: 'rarity-desc', label: t('cloakGallery.sort.rarityDesc') },
    { value: 'rarity-asc', label: t('cloakGallery.sort.rarityAsc') },
    { value: 'dyeable-first', label: t('cloakGallery.sort.dyeableFirst') },
  ];

  const visibleItems = catalogueItems.filter(
    (item) => origin === 'All' || originByItem(item).includes(origin),
  );

  const featured =
    visibleItems.find((item) => item.id === featuredCloak) ??
    visibleItems.find((item) => renderImages[renderKey(item)]) ??
    visibleItems[0];
  const appearanceGroups = new Map<string, CloakGalleryCard>();
  for (const item of visibleItems) {
    const appearanceKey = cloakAppearanceKey(item);
    const existing = appearanceGroups.get(appearanceKey);
    if (existing) existing.identicalItems.push(item);
    else
      appearanceGroups.set(appearanceKey, {
        key: appearanceKey,
        item,
        identicalItems: [item],
        origins: [],
      });
  }
  const compareNames = (left: CloakGalleryCard, right: CloakGalleryCard) =>
    left.item.name.localeCompare(right.item.name, undefined, {
      sensitivity: 'base',
    });
  const rarityRank: Record<ItemRarity, number> = {
    [ItemRarity.Utility]: 0,
    [ItemRarity.Common]: 1,
    [ItemRarity.Uncommon]: 2,
    [ItemRarity.Rare]: 3,
    [ItemRarity.VeryRare]: 4,
    [ItemRarity.Mythic]: 5,
  };
  const compareCards = (left: CloakGalleryCard, right: CloakGalleryCard) => {
    if (sort === 'name-desc') return compareNames(right, left);
    if (sort === 'dyeable-first') {
      const dyeableOrder =
        Number(right.item.dyeable) - Number(left.item.dyeable);
      return dyeableOrder || compareNames(left, right);
    }
    if (sort === 'rarity-desc' || sort === 'rarity-asc') {
      const rarityOrder =
        rarityRank[right.item.rarity] - rarityRank[left.item.rarity];
      const orderedRarity = sort === 'rarity-desc' ? rarityOrder : -rarityOrder;
      return orderedRarity || compareNames(left, right);
    }
    if (sort === 'source') {
      const leftSource = left.origins[0] ?? 'Other';
      const rightSource = right.origins[0] ?? 'Other';
      const sourceOrder = leftSource.localeCompare(rightSource, undefined, {
        sensitivity: 'base',
      });
      return sourceOrder || compareNames(left, right);
    }
    return compareNames(left, right);
  };
  const sortCards = (cards: CloakGalleryCard[]) =>
    [...cards].sort(compareCards);
  const cardsByOrigin = new Map<string, CloakGalleryCard[]>();
  const cards = [...appearanceGroups.values()];
  const displayedAppearanceCount = new Set(cards.map((card) => card.key)).size;
  for (const card of cards) {
    card.origins = [...new Set(card.identicalItems.flatMap(originByItem))];
  }
  if (sort === 'source') {
    for (const card of cards) {
      for (const group of card.origins.length ? card.origins : ['Other']) {
        cardsByOrigin.set(group, [...(cardsByOrigin.get(group) ?? []), card]);
      }
    }
    for (const [group, groupCards] of cardsByOrigin)
      cardsByOrigin.set(group, sortCards(groupCards));
  } else {
    cardsByOrigin.set('Cloaks', sortCards(cards));
  }

  return (
    <main
      className="container is-max-widescreen equipment-page cloak-gallery-page mt-2"
      data-body-code={selectedBody}
    >
      <nav className="breadcrumb" aria-label="breadcrumbs">
        <ul>
          <li>
            <Link to="/">Home</Link>
          </li>
          <li>
            <Link to="/items">Database</Link>
          </li>
          <li className="is-active">
            <span aria-current="page">Cloak Gallery</span>
          </li>
        </ul>
      </nav>
      <header className="equipment-page-heading">
        <h1 className="title is-3">{t('cloakGallery.title')}</h1>
        <p>
          {loading && !items.length
            ? 'Loading cloaks…'
            : !catalogueReady
              ? 'Loading complete cloak catalogue…'
              : `${displayedAppearanceCount} cloak appearances for ${race}`}
        </p>
      </header>
      <WarhammerFilterPanel className="cloak-gallery-page__eligibility">
        <fieldset>
          <legend>Worn by</legend>
          <div className="cloak-gallery-page__race-picker">
            {raceChoices.map(([value, label, career, genders]) => (
              <button
                key={value}
                type="button"
                className={race === value ? 'is-selected' : ''}
                aria-pressed={race === value}
                title={label}
                onClick={() => {
                  setRace(value);
                  if (
                    value === Race.Chaos &&
                    chaosBodyGroup === 'chosen-marauder'
                  ) {
                    setGender(Gender.Male);
                  } else if (!genders.includes(gender)) {
                    setGender(genders[0]);
                  }
                }}
              >
                <img src={careerIcon(career)} alt="" />
                <span>{label}</span>
              </button>
            ))}
          </div>
          {race === Race.Chaos && (
            <div
              className="cloak-gallery-page__chaos-bodies"
              role="group"
              aria-label="Chaos body selection"
            >
              {(
                [
                  ['chosen-marauder', 'Chosen / Marauder'],
                  ['zealot-magus', 'Zealot / Magus'],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  className={chaosBodyGroup === value ? 'is-selected' : ''}
                  aria-pressed={chaosBodyGroup === value}
                  onClick={() => {
                    setChaosBodyGroup(value);
                    if (value === 'chosen-marauder') setGender(Gender.Male);
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
          <div className="cloak-gallery-page__gender field has-addons">
            {[Gender.Male, Gender.Female].map((value) => (
              <p className="control" key={value}>
                <button
                  className={`button is-small ${gender === value ? 'is-warning' : ''}`}
                  type="button"
                  aria-pressed={gender === value}
                  disabled={!eligibleGenders.includes(value)}
                  onClick={() => setGender(value)}
                >
                  {value}
                </button>
              </p>
            ))}
          </div>
        </fieldset>
      </WarhammerFilterPanel>
      <section
        className="cloak-gallery-page__featured"
        aria-label="Featured cloak"
      >
        {featured && (
          <article>
            <div>
              <p className="has-text-grey">Featured cloak</p>
              <h2 className="title is-4">{featured.name}</h2>
              <p>
                {acquisitionByItem(featured).join(' · ') ||
                  'Acquisition source not listed'}
              </p>
              <CloakVendorDetails
                itemId={featured.id}
                previewVendors={eligibleVendors(featured)}
                previewReady={sourceById.has(featured.id)}
                selectedRealm={selectedRealm}
              />
              <Link
                to={`/character/645193/gear-preview#gearpreview=animate=0&career=${sampleCareer}&gender=${genderIndex}&item_BACK=${featured.id}`}
              >
                Try on
              </Link>
            </div>
            <CloakRenderImage
              item={featured}
              image={renderImages[renderKey(featured)]}
            />
          </article>
        )}
      </section>

      <WarhammerFilterPanel className="cloak-gallery-page__filters">
        <div className="cloak-gallery-page__filter-row">
          <WarhammerSelect
            id="cloak-gallery-origin"
            label="Origin"
            value={origin}
            options={originOptionsWithCounts}
            onChange={setOrigin}
            layout="inline"
          />
          <WarhammerSelect
            id="cloak-gallery-sort"
            label={t('cloakGallery.sortBy')}
            value={sort}
            options={sortOptions}
            onChange={(value) => setSort(value as CloakGallerySort)}
            layout="inline"
          />
          <label className="label" htmlFor="cloak-gallery-search">
            Search cloaks
          </label>
          <input
            className="input"
            id="cloak-gallery-search"
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <label className="checkbox">
            <input
              type="checkbox"
              checked={dyeableOnly}
              onChange={(event) => setDyeableOnly(event.target.checked)}
            />{' '}
            Dyeable
          </label>
        </div>
      </WarhammerFilterPanel>

      {error && <p role="alert">Cloaks could not be loaded. Try refreshing.</p>}
      {!catalogueReady &&
        (catalogueLoadFailedFor === selectedBody ? (
          <p role="alert">
            The complete cloak catalogue could not be loaded.{' '}
            <button
              type="button"
              onClick={() => setCatalogueLoadFailedFor(null)}
            >
              Retry
            </button>
          </p>
        ) : (
          <p role="status">Loading complete cloak catalogue…</p>
        ))}
      {catalogueReady && !visibleItems.length && (
        <p>No cloaks match these filters.</p>
      )}
      {catalogueReady && (
        <div className="cloak-gallery-page__groups">
          {[...cardsByOrigin.entries()]
            .toSorted(([left], [right]) =>
              left.localeCompare(right, undefined, { sensitivity: 'base' }),
            )
            .map(([name, cloaks]) => (
              <section key={name} aria-label={name}>
                <h2>
                  {name} <span>{cloaks.length}</span>
                </h2>
                <div className="cloak-gallery-page__grid">
                  {cloaks.map((card) => {
                    const item = card.item;
                    const matchingRenderedItem = card.identicalItems.find(
                      (sourceItem) => renderImages[renderKey(sourceItem)],
                    );
                    const previewItem = matchingRenderedItem ?? item;
                    return (
                      <article
                        key={card.key}
                        className={
                          featured?.id === item.id ? 'is-featured' : ''
                        }
                      >
                        <button
                          type="button"
                          className="cloak-gallery-page__image-button"
                          aria-label={`Feature ${item.name}`}
                          onClick={() => setFeaturedCloak(item.id)}
                        >
                          <CloakRenderImage
                            item={previewItem}
                            image={renderImages[renderKey(previewItem)]}
                          />
                        </button>
                        <h3 className={itemNameClass(item)}>{item.name}</h3>
                        <p>
                          {acquisitionByItem(item).join(' · ') ||
                            'Acquisition source not listed'}
                        </p>
                        <CloakVendorDetails
                          itemId={item.id}
                          previewVendors={eligibleVendors(item)}
                          previewReady={sourceById.has(item.id)}
                          selectedRealm={selectedRealm}
                        />
                        {card.identicalItems.length > 1 && (
                          <details className="cloak-gallery-page__other-sources">
                            <summary>
                              {card.identicalItems.length - 1} other matching
                              item
                              {card.identicalItems.length === 2 ? '' : 's'}
                            </summary>
                            <ul>
                              {card.identicalItems
                                .slice(1)
                                .map((sourceItem) => (
                                  <li key={sourceItem.id}>
                                    <strong
                                      className={itemNameClass(sourceItem)}
                                    >
                                      {sourceItem.name}
                                    </strong>
                                    {' · '}
                                    {acquisitionByItem(sourceItem).join(
                                      ' · ',
                                    ) || 'Acquisition source not listed'}
                                    <CloakVendorDetails
                                      itemId={sourceItem.id}
                                      previewVendors={eligibleVendors(
                                        sourceItem,
                                      )}
                                      previewReady={sourceById.has(
                                        sourceItem.id,
                                      )}
                                      selectedRealm={selectedRealm}
                                    />
                                  </li>
                                ))}
                            </ul>
                          </details>
                        )}
                        {item.dyeable && (
                          <span className="cloak-gallery-page__dyeable">
                            Dyeable
                          </span>
                        )}
                        <Link
                          to={`/character/645193/gear-preview#gearpreview=animate=0&career=${sampleCareer}&gender=${genderIndex}&item_BACK=${item.id}`}
                        >
                          Try on
                        </Link>
                      </article>
                    );
                  })}
                </div>
              </section>
            ))}
        </div>
      )}
    </main>
  );
};

const CloakRenderImage = ({
  item,
  image,
}: {
  item: CloakItem;
  image?: string;
}) => (
  <figure className="cloak-gallery-page__render">
    {image ? (
      <img
        src={image}
        alt={`${item.name} worn from behind`}
        loading="lazy"
        onLoad={(event) => {
          event.currentTarget.parentElement?.setAttribute(
            'data-image-ready',
            'true',
          );
        }}
        onError={(event) => {
          event.currentTarget.hidden = true;
        }}
      />
    ) : (
      <figcaption>Image coming soon</figcaption>
    )}
  </figure>
);

export { CloakGallery };
