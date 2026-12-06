import { gql } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
import { useEffect, useMemo, useState } from 'react';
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
  EquipSlot,
  Gender,
  type ItemFilterInput,
  ItemRarity,
  Race,
} from '@/__generated__/graphql';
import type { WarhammerOption } from '@/components/global/WarhammerFormControls';
import { careerIcon } from '@/utils';
import { itemNameClass } from '@/itemUtils';
import './CloakGallery.scss';

const CLOAKS = gql`
  query CloakGalleryPage(
    $query: ItemFilterInput
    $career: Career!
    $first: Int!
    $after: String
  ) {
    items(
      where: $query
      usableByCareer: $career
      first: $first
      after: $after
    ) {
      nodes {
        id
        name
        description
        iconUrl
        rarity
        slot
        careerRestriction
        raceRestriction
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
          }
        }
        rewardedFromChapters(first: 3) {
          totalCount
          nodes {
            id
            name
          }
        }
        soldByVendors(first: 3) {
          totalCount
          nodes {
            creatures {
              id
              name
            }
          }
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

// Matches the Incarceris and Fist-cloak plain styles shown by the owner.
// Hide their aliases and base-dye variants with the same model.
const plainCloakModelIds = new Set([7134, 7174]);

type CloakItem = NonNullable<
  NonNullable<CloakGalleryPageQuery['items']>['nodes']
>[number];
type CloakSources = NonNullable<
  NonNullable<CloakGallerySourcesQuery['items']>['nodes']
>[number];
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

const CloakGallery = () => {
  const { t } = useTranslation('pages');
  const [race, setRace] = useState<Race>(Race.Orc);
  const [gender, setGender] = useState<Gender>(Gender.Male);
  const [search, setSearch] = useState('');
  const [dyeableOnly, setDyeableOnly] = useState(false);
  const [origin, setOrigin] = useState('All');
  const [sort, setSort] = useState<CloakGallerySort>('name-asc');
  const [featuredCloak, setFeaturedCloak] = useState('');
  const [renderImages, setRenderImages] = useState<Record<string, string>>({});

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
  const sampleCareer = selectedRace?.[2] ?? Career.BlackOrc;
  const eligibleGenders = selectedRace?.[3] ?? [Gender.Male];
  const genderIndex = gender === Gender.Female ? 2 : 1;
  const query = useMemo<ItemFilterInput>(
    () => ({
      slot: { eq: EquipSlot.Back },
      ...(search.trim() ? { name: { contains: search.trim() } } : {}),
    }),
    [search],
  );
  const { data, loading, error, fetchMore } = useQuery<
    CloakGalleryPageQuery,
    CloakGalleryPageQueryVariables
  >(CLOAKS, {
    variables: { query, career: sampleCareer, first: 50, after: null },
    notifyOnNetworkStatusChange: true,
  });
  const items = data?.items?.nodes ?? [];
  const itemIds = items.map(({ id }) => id);
  const { data: sourceData } = useQuery<
    CloakGallerySourcesQuery,
    CloakGallerySourcesQueryVariables
  >(CLOAK_SOURCES, {
    variables: { itemIds, first: itemIds.length },
    skip: !itemIds.length,
  });
  const sourceById = new Map<string, CloakSources>(
    (sourceData?.items?.nodes ?? []).map((source) => [source.id, source]),
  );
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
    const names = [
      ...(sources?.rewardedFromQuests?.nodes ?? []).map(
        (entry) => `Quest · ${entry.name}`,
      ),
      ...(sources?.rewardedFromChapters?.nodes ?? []).map(
        (entry) => `Chapter · ${entry.name}`,
      ),
      ...(sources?.soldByVendors?.nodes ?? []).flatMap((vendor) =>
        (vendor.creatures ?? []).map(({ name }) => `Vendor · ${name}`),
      ),
    ];
    return [...new Set(names)].sort((a, b) => a.localeCompare(b));
  };
  const originByItem = (item: CloakItem) => {
    const sources = sourceById.get(item.id);
    const origins = [
      ...(sources?.rewardedFromChapters?.nodes ?? []).map(
        (entry) => `Chapter · ${entry.name}`,
      ),
      ...(sources?.rewardedFromQuests?.nodes ?? []).map(
        (entry) => `Quest · ${entry.name}`,
      ),
    ];
    if (!origins.length && sources?.soldByVendors?.totalCount)
      origins.push('Vendors');
    return [...new Set(origins)].sort((a, b) => a.localeCompare(b));
  };

  const visibleCatalogueItems = items.filter(
    (item) => item.modelId == null || !plainCloakModelIds.has(item.modelId),
  );
  const originOptions = useMemo(() => {
    const values = visibleCatalogueItems.flatMap((item) => originByItem(item));
    return ['All', ...new Set(values).values()].sort((a, b) =>
      a === 'All' ? -1 : b === 'All' ? 1 : a.localeCompare(b),
    );
  }, [visibleCatalogueItems, sourceData]);

  const originOptionsWithCounts = [
    { value: 'All', label: `All · ${visibleCatalogueItems.length}` },
    ...originOptions
      .filter((value) => value !== 'All')
      .map((value) => ({
        value,
        label: `${value} · ${visibleCatalogueItems.filter((item) => originByItem(item).includes(value)).length}`,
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

  const visibleItems = visibleCatalogueItems.filter((item) => {
    const nameMatches = item.name
      .toLocaleLowerCase()
      .includes(search.trim().toLocaleLowerCase());
    const raceMatches =
      !item.raceRestriction.length || item.raceRestriction.includes(race);
    const careerMatches =
      !item.careerRestriction.length ||
      item.careerRestriction.includes(sampleCareer);
    const dyeMatches = !dyeableOnly || item.dyeable;
    const originMatches =
      origin === 'All' || originByItem(item).includes(origin);
    return (
      nameMatches && raceMatches && careerMatches && dyeMatches && originMatches
    );
  });

  const featured =
    visibleItems.find((item) => item.id === featuredCloak) ??
    visibleItems.find((item) => renderImages[renderKey(item)]) ??
    visibleItems[0];
  const appearanceGroups = new Map<string, CloakGalleryCard>();
  for (const item of visibleItems) {
    const appearanceKey =
      item.modelId == null
        ? `item:${item.id}`
        : `model:${item.modelId}:dye:${item.dyeable}:primary:${item.basePrimaryDye?.id ?? 'none'}:secondary:${item.baseSecondaryDye?.id ?? 'none'}`;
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
    <main className="container is-max-widescreen equipment-page cloak-gallery-page mt-2">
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
          {loading
            ? 'Loading cloaks…'
            : `${visibleItems.length} cloaks for ${race}`}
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
                  if (!genders.includes(gender)) setGender(genders[0]);
                }}
              >
                <img src={careerIcon(career)} alt="" />
                <span>{label}</span>
              </button>
            ))}
          </div>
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
                  featured.description ||
                  'Acquisition source not listed'}
              </p>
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
      {loading && !items.length && <p role="status">Loading cloaks…</p>}
      {!loading && !visibleItems.length && (
        <p>No cloaks match these filters.</p>
      )}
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
                      className={featured?.id === item.id ? 'is-featured' : ''}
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
                          item.description ||
                          'Acquisition source not listed'}
                      </p>
                      {card.identicalItems.length > 1 && (
                        <details className="cloak-gallery-page__other-sources">
                          <summary>
                            {card.identicalItems.length - 1} other matching item
                            {card.identicalItems.length === 2 ? '' : 's'}
                          </summary>
                          <ul>
                            {card.identicalItems.slice(1).map((sourceItem) => (
                              <li key={sourceItem.id}>
                                <strong className={itemNameClass(sourceItem)}>
                                  {sourceItem.name}
                                </strong>
                                {' · '}
                                {acquisitionByItem(sourceItem).join(' · ') ||
                                  sourceItem.description ||
                                  'Acquisition source not listed'}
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
      {data?.items?.pageInfo?.hasNextPage && (
        <button
          type="button"
          disabled={loading}
          onClick={() =>
            void fetchMore({
              variables: { after: data.items?.pageInfo?.endCursor },
              updateQuery: (previous, { fetchMoreResult }) => {
                if (!fetchMoreResult) return previous;
                if (!previous.items || !fetchMoreResult.items) return previous;
                return {
                  ...fetchMoreResult,
                  items: {
                    ...previous.items,
                    nodes: [
                      ...(previous.items?.nodes ?? []),
                      ...(fetchMoreResult.items?.nodes ?? []),
                    ],
                    pageInfo: fetchMoreResult.items.pageInfo,
                  },
                };
              },
            })
          }
        >
          {loading ? 'Loading…' : 'Load more cloaks'}
        </button>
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
      <figcaption>Rendered image pending approval</figcaption>
    )}
  </figure>
);

export { CloakGallery };
