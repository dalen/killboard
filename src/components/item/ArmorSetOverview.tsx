import { gql } from '@apollo/client';
import { useLazyQuery, useQuery } from '@apollo/client/react';
import { type ReactElement, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate } from 'react-router';
import type {
  ArmorSetPiecesQuery,
  Career,
  FindArmorSetPreviewCharacterQuery,
} from '@/__generated__/graphql';
import { GoldPrice } from '@/components/GoldPrice';
import { ErrorMessage } from '@/components/global/ErrorMessage';
import { WarhammerFilterPanel } from '@/components/global/WarhammerFormControls';
import { ItemPopupTrigger } from '@/components/item/ItemPopupTrigger';
import {
  type ArmorSetBonus,
  type ArmorSetCatalogueRow,
  type ArmorSetPiece,
  type ArmorSetStatLine,
  type ArmorSetSummary,
  type ArmorSetTableLayout,
  armorSetTableColumnWidths,
  armorSetTableLayout,
  catalogueItemIds,
  isPercentStat,
  missingSetMemberIds,
  summarizeArmorSets,
} from '@/components/armorSets/armorSetSummary';
import catalogue from '@/data/armorSetCatalogue.json';
import armorSetPreviewImages from '@/data/armorSetPreviewImages.json';
import { itemNameClass, statMultiplier } from '@/itemUtils';
import { armourSetDisplayLabel } from '@/components/character/gearPreviewArmourSetLabel';
import { armorSetGearPreviewUrl } from '@/components/armorSets/armorSetPreview';
import { playerAccessibleItemOffers } from '@/utils/publicItemCosts';
import './ArmorSetOverview.scss';

const ARMOR_SET_PIECES = gql`
  fragment ArmorSetPiece on Item {
    id
    name
    iconUrl
    slot
    rarity
    armor
    levelRequirement
    renownRankRequirement
    careerRestriction
    stats {
      stat
      value
      percentage
    }
    soldByVendors(first: 2) {
      nodes {
        price
        requiredItems {
          count
          item {
            id
            name
            iconUrl
          }
        }
      }
    }
    itemSet {
      id
      name
      level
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

  query ArmorSetPieces($ids: [ID!]!, $first: Int!) {
    items(where: { id: { in: $ids } }, first: $first) {
      nodes {
        ...ArmorSetPiece
      }
    }
  }
`;

const SET_CATALOGUE = catalogue.sets as ArmorSetCatalogueRow[];
// Keep the Gear Preview destination wired, but hidden until its public release is approved.
const ARMOR_SET_GEAR_PREVIEW_PUBLIC_RELEASED = false;
const ARMOR_SET_PREVIEW_IMAGES = armorSetPreviewImages as Partial<
  Record<Career, Record<string, string>>
>;

const FIND_ARMOR_SET_PREVIEW_CHARACTER = gql`
  query FindArmorSetPreviewCharacter($career: Career!) {
    characters(where: { careerLine: { eq: $career } }, first: 1) {
      nodes {
        id
        gender
      }
    }
  }
`;

/** The API returns at most this many items per request. */
const PAGE_SIZE = 50;

const chunk = (ids: readonly string[], index: number): string[] =>
  ids.slice(index * PAGE_SIZE, (index + 1) * PAGE_SIZE);

/** Loads a career's catalogue pieces in parallel pages, then any set members the catalogue lacks. */
const useArmorSetPieces = (career: Career | undefined) => {
  const ids = career ? catalogueItemIds(SET_CATALOGUE, career) : [];
  const pageQuery = (index: number) => {
    const pageIds = chunk(ids, index);
    return {
      variables: { ids: pageIds, first: pageIds.length },
      skip: pageIds.length === 0,
      errorPolicy: 'all' as const,
    };
  };
  const pages = [
    useQuery<ArmorSetPiecesQuery>(ARMOR_SET_PIECES, pageQuery(0)),
    useQuery<ArmorSetPiecesQuery>(ARMOR_SET_PIECES, pageQuery(1)),
    useQuery<ArmorSetPiecesQuery>(ARMOR_SET_PIECES, pageQuery(2)),
    useQuery<ArmorSetPiecesQuery>(ARMOR_SET_PIECES, pageQuery(3)),
    useQuery<ArmorSetPiecesQuery>(ARMOR_SET_PIECES, pageQuery(4)),
  ];
  const pagesLoading = pages.some((page) => page.loading);
  const pageItems: ArmorSetPiece[] = pages.flatMap(
    (page) => page.data?.items?.nodes ?? [],
  );

  const extraIds =
    career && !pagesLoading
      ? missingSetMemberIds(pageItems, career).slice(0, PAGE_SIZE)
      : [];
  const extras = useQuery<ArmorSetPiecesQuery>(ARMOR_SET_PIECES, {
    variables: { ids: extraIds, first: extraIds.length },
    skip: extraIds.length === 0,
    errorPolicy: 'all',
  });

  return {
    loading: pagesLoading || extras.loading,
    // Some vendor offers need items the API can't resolve, which fails a
    // whole request; keep the partial data and only report total failures.
    error: [...pages, extras].find((query) => query.error && !query.data)
      ?.error,
    items: [...pageItems, ...(extras.data?.items?.nodes ?? [])],
  };
};

/**
 * Fixed column widths, so every set table on the page lines up. With every
 * column shown (all 11 stats, level and renown) the tables still fit the
 * widescreen container (about 70rem) without scrolling.
 */
const signed = (value: number): string =>
  value > 0 ? `+${value}` : `${value}`;

const StatText = ({ line }: { line: ArmorSetStatLine }): ReactElement => {
  const { t } = useTranslation('enums');
  return (
    <>
      {signed(line.value * statMultiplier(line.stat))}
      {isPercentStat(line) ? '%' : ''} {t(`enums:stat.${line.stat}`)}
    </>
  );
};

const BonusText = ({ bonus }: { bonus: ArmorSetBonus }): ReactElement =>
  bonus.bonus.__typename === 'ItemStat' ? (
    <StatText line={bonus.bonus} />
  ) : (
    <>{bonus.bonus.description}</>
  );

export const ArmorSetPreview = ({
  career,
  set,
  image,
  pending,
  onPreview,
}: {
  career: Career;
  set: Pick<ArmorSetSummary, 'name'>;
  image?: string;
  pending: boolean;
  onPreview: () => void;
}): ReactElement => {
  const { t } = useTranslation('pages');
  const [expanded, setExpanded] = useState(false);
  const [imageLoaded, setImageLoaded] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  useEffect(() => {
    setImageLoaded(false);
    setImageFailed(false);
  }, [image]);
  const careerName = t(`enums:career.${career}`);
  const imageAlt = t('armorSets.previewImageAlt', {
    set: armourSetDisplayLabel([set.name]),
    career: careerName,
  });

  return (
    <aside className="armor-set-preview-column">
      {image && !imageFailed ? (
        <button
          className="armor-set-preview-image-button"
          type="button"
          aria-label={t('armorSets.enlargePreview')}
          aria-busy={!imageLoaded}
          onClick={() => setExpanded(true)}
        >
          <span className="armor-set-preview-image-frame">
            {!imageLoaded && (
              <span className="armor-set-preview-loading" role="status">
                <i className="armor-set-preview-spinner" aria-hidden="true" />
                {t('armorSets.previewImageLoading')}
              </span>
            )}
            <img
              className={imageLoaded ? 'is-loaded' : undefined}
              src={image}
              alt={imageAlt}
              loading="lazy"
              onLoad={() => setImageLoaded(true)}
              onError={() => {
                setImageLoaded(false);
                setImageFailed(true);
                setExpanded(false);
              }}
            />
          </span>
          <span className="armor-set-preview-enlarge" aria-hidden="true">
            <i className="fas fa-expand" />
          </span>
        </button>
      ) : (
        <div
          className="armor-set-preview-unavailable"
          role="img"
          aria-label={imageAlt}
        >
          <i className="fas fa-shield-halved" aria-hidden="true" />
          <span>{t('armorSets.previewImageUnavailable')}</span>
        </div>
      )}
      {ARMOR_SET_GEAR_PREVIEW_PUBLIC_RELEASED && (
        <button
          className="button is-small is-outlined armor-set-preview-action"
          type="button"
          disabled={pending}
          onClick={onPreview}
        >
          {pending ? t('armorSets.previewingSet') : t('armorSets.previewSet')}
        </button>
      )}
      {expanded && image && (
        <div
          className="armor-set-preview-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={imageAlt}
          onClick={(event) => {
            if (event.target === event.currentTarget) setExpanded(false);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') setExpanded(false);
          }}
        >
          <button
            className="button is-small armor-set-preview-close"
            type="button"
            aria-label={t('armorSets.closePreview')}
            onClick={() => setExpanded(false)}
          >
            ×
          </button>
          <img src={image} alt={imageAlt} />
        </div>
      )}
    </aside>
  );
};

const CostCell = ({
  price,
  currencies,
}: {
  price: number;
  currencies: readonly {
    count: number;
    item: { id: string; name: string; iconUrl: string };
  }[];
}): ReactElement => (
  <span className="armor-set-cost">
    {currencies.map(({ count, item }) => (
      <Link
        key={item.id}
        to={`/item/${item.id}`}
        className="armor-set-currency"
        title={`${count.toLocaleString()} ${item.name}`}
        aria-label={`${count.toLocaleString()} ${item.name}`}
      >
        {count}
        <img src={item.iconUrl} alt={item.name} loading="lazy" />
      </Link>
    ))}
    {price > 0 && <GoldPrice price={price} />}
  </span>
);

const ArmorSetTable = ({
  career,
  set,
  layout,
  pending,
  onPreview,
}: {
  career: Career;
  set: ArmorSetSummary;
  layout: ArmorSetTableLayout;
  pending: boolean;
  onPreview: () => void;
}): ReactElement => {
  const { t } = useTranslation(['pages', 'enums']);
  const { statColumns, showRenown, showArmor, showOther, showCost } = layout;
  const columnWidths = armorSetTableColumnWidths(layout);
  const missing = set.memberCount - set.pieces.length;

  return (
    <article className="armor-set" id={`set-${set.id}`}>
      <div className="armor-set-preview-layout">
        <ArmorSetPreview
          career={career}
          set={set}
          image={ARMOR_SET_PREVIEW_IMAGES[career]?.[set.id]}
          pending={pending}
          onPreview={onPreview}
        />
        <div className="armor-set-details">
          <header className="armor-set-header">
            <h3>{armourSetDisplayLabel([set.name])}</h3>
            <span className="armor-set-meta">
              {t('pages:armorSets.setLevel', { level: set.level })}
              {' · '}
              {t('pages:armorSets.levelRequirement', {
                level: set.levelRequirement,
              })}
              {set.renownRankRequirement > 0 &&
                ` · ${t('pages:armorSets.renownRequirement', {
                  rank: set.renownRankRequirement,
                })}`}
              {' · '}
              {t('pages:armorSets.pieceCount', { count: set.memberCount })}
            </span>
          </header>
          <div className="table-container">
            <table className="table is-narrow is-fullwidth armor-set-table">
              <colgroup>
                <col style={{ width: `${columnWidths.piece}%` }} />
                <col style={{ width: `${columnWidths.number}%` }} />
                {showRenown && (
                  <col style={{ width: `${columnWidths.number}%` }} />
                )}
                {showArmor && (
                  <col style={{ width: `${columnWidths.armor}%` }} />
                )}
                {statColumns.map((stat) => (
                  <col
                    key={stat}
                    style={{ width: `${columnWidths.number}%` }}
                  />
                ))}
                {showOther && (
                  <col style={{ width: `${columnWidths.other}%` }} />
                )}
                {showCost && <col style={{ width: `${columnWidths.cost}%` }} />}
              </colgroup>
              <thead>
                <tr>
                  <th>{t('pages:armorSets.piece')}</th>
                  <th className="has-text-right">
                    {t('pages:armorSets.level')}
                  </th>
                  {showRenown && (
                    <th className="has-text-right">
                      {t('pages:armorSets.renown')}
                    </th>
                  )}
                  {showArmor && (
                    <th className="has-text-right">
                      {t('pages:armorSets.armor')}
                    </th>
                  )}
                  {statColumns.map((stat) => (
                    <th key={stat} className="has-text-right">
                      <abbr title={t(`enums:stat.${stat}`)}>
                        {t(`pages:armorSets.statAbbreviation.${stat}`)}
                      </abbr>
                    </th>
                  ))}
                  {showOther && <th>{t('pages:armorSets.other')}</th>}
                  {showCost && <th>{t('pages:armorSets.cost')}</th>}
                </tr>
              </thead>
              <tbody>
                {set.pieces.map((piece) => {
                  const cost = playerAccessibleItemOffers(
                    piece.soldByVendors?.nodes,
                  )[0];
                  return (
                    <tr key={piece.id}>
                      <td>
                        <ItemPopupTrigger
                          itemId={piece.id}
                          placement="right-start"
                          lazy
                        >
                          <Link
                            to={`/item/${piece.id}`}
                            className="armor-set-piece"
                          >
                            <img src={piece.iconUrl} alt="" loading="lazy" />
                            <span className={itemNameClass(piece)}>
                              {piece.name}
                            </span>
                          </Link>
                        </ItemPopupTrigger>
                      </td>
                      <td className="has-text-right">
                        {piece.levelRequirement}
                      </td>
                      {showRenown && (
                        <td className="has-text-right">
                          {piece.renownRankRequirement || '–'}
                        </td>
                      )}
                      {showArmor && (
                        <td className="has-text-right">{piece.armor || '–'}</td>
                      )}
                      {statColumns.map((stat) => {
                        const value = piece.stats
                          .filter(
                            (line) =>
                              line.stat === stat && !isPercentStat(line),
                          )
                          .reduce((total, line) => total + line.value, 0);
                        return (
                          <td key={stat} className="has-text-right">
                            {value || '–'}
                          </td>
                        );
                      })}
                      {showOther && (
                        <td className="armor-set-other">
                          {piece.stats
                            .filter(
                              (line) =>
                                !statColumns.includes(line.stat) ||
                                isPercentStat(line),
                            )
                            .map((line) => (
                              <span key={`${line.stat}-${line.percentage}`}>
                                <StatText line={line} />
                              </span>
                            ))}
                        </td>
                      )}
                      {showCost && (
                        <td>
                          {cost ? (
                            <CostCell
                              price={cost.price}
                              currencies={cost.requiredItems}
                            />
                          ) : (
                            <span
                              className="armor-set-muted"
                              title={t('pages:armorSets.unknownCost')}
                            >
                              –
                            </span>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr>
                  <th>{t('pages:armorSets.total')}</th>
                  <th className="has-text-right">{set.levelRequirement}</th>
                  {showRenown && (
                    <th className="has-text-right">
                      {set.renownRankRequirement || '–'}
                    </th>
                  )}
                  {showArmor && (
                    <th className="has-text-right">{set.totals.armor}</th>
                  )}
                  {statColumns.map((stat) => (
                    <th key={stat} className="has-text-right">
                      {set.totals.stats.get(stat) ?? '–'}
                    </th>
                  ))}
                  {showOther && (
                    <th className="armor-set-other">
                      {set.totals.otherStats.map((line) => (
                        <span key={`${line.stat}-${line.percentage}`}>
                          <StatText line={line} />
                        </span>
                      ))}
                    </th>
                  )}
                  {showCost && (
                    <th>
                      {set.totals.price === 0 &&
                      set.totals.currencies.length === 0 ? (
                        <span
                          className="armor-set-muted"
                          title={t('pages:armorSets.unknownCost')}
                        >
                          –
                        </span>
                      ) : (
                        <>
                          <CostCell
                            price={set.totals.price}
                            currencies={set.totals.currencies.map(
                              ({ count, ...item }) => ({ count, item }),
                            )}
                          />
                          {set.totals.costIncomplete && (
                            <span
                              className="armor-set-muted"
                              title={t('pages:armorSets.unknownCost')}
                            >
                              {' '}
                              {t('pages:armorSets.costPartial')}
                            </span>
                          )}
                        </>
                      )}
                    </th>
                  )}
                </tr>
              </tfoot>
            </table>
          </div>
          {set.bonuses.length > 0 && (
            <ol className="armor-set-bonuses">
              {set.bonuses.map((bonus, index) => (
                <li key={`${bonus.itemsRequired}-${index}`}>
                  <span className="armor-set-bonus-threshold">
                    {t('pages:armorSets.bonusThreshold', {
                      count: bonus.itemsRequired,
                    })}
                  </span>
                  <span>
                    <BonusText bonus={bonus} />
                  </span>
                </li>
              ))}
            </ol>
          )}
          {missing > 0 && (
            <p className="armor-set-muted">
              {t('pages:armorSets.missingPieces', { count: missing })}
            </p>
          )}
        </div>
      </div>
    </article>
  );
};

/** Armor sets for one career, grouped by tier: a tab of the Equipment page. */
export const ArmorSetOverview = ({
  career,
}: {
  career?: Career;
}): ReactElement => {
  const { t } = useTranslation(['pages']);
  const navigate = useNavigate();
  const { loading, error, items } = useArmorSetPieces(career);
  const [findPreviewCharacter, previewCharacterSearch] =
    useLazyQuery<FindArmorSetPreviewCharacterQuery>(
      FIND_ARMOR_SET_PREVIEW_CHARACTER,
      { fetchPolicy: 'network-only' },
    );
  const [previewingSetId, setPreviewingSetId] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState(false);
  const { hash } = useLocation();
  // Tier links can be shared, but the sections only exist once data has loaded.
  useEffect(() => {
    if (!loading && hash)
      document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [loading, hash]);
  const tiers =
    career && !loading ? summarizeArmorSets(SET_CATALOGUE, items, career) : [];
  // One shared column layout keeps every set's table aligned on the page.
  const layout = armorSetTableLayout(tiers.flatMap(({ sets }) => sets));
  const previewSet = async (set: ArmorSetSummary) => {
    if (!career) return;
    setPreviewingSetId(set.id);
    setPreviewError(false);
    try {
      const result = await findPreviewCharacter({
        variables: { career },
      });
      const character = result.data?.characters?.nodes?.[0];
      if (!character) {
        setPreviewError(true);
        return;
      }
      void navigate(
        armorSetGearPreviewUrl(character.id, career, character.gender, set),
      );
    } catch {
      setPreviewError(true);
    } finally {
      setPreviewingSetId(null);
    }
  };

  if (!career) {
    return (
      <WarhammerFilterPanel className="equipment-sets-empty">
        <p>{t('pages:armorSets.selectCareerPrompt')}</p>
      </WarhammerFilterPanel>
    );
  }
  if (loading) return <progress className="progress" />;
  if (error) return <ErrorMessage name={error.name} message={error.message} />;
  if (tiers.length === 0) {
    return <p className="armor-set-muted">{t('pages:armorSets.noSets')}</p>;
  }

  return (
    <div className="armor-sets-overview">
      {tiers.length > 1 && (
        <nav className="armor-sets-tier-nav">
          {tiers.map(({ tier, sets }) => (
            <a key={tier} href={`#tier-${tier}`}>
              {t('pages:armorSets.tier', { tier })}
              <span>{sets.length}</span>
            </a>
          ))}
        </nav>
      )}
      {previewError && (
        <p className="help is-danger" role="alert">
          {t('pages:armorSets.previewSetError')}
        </p>
      )}
      {tiers.map(({ tier, sets }) => (
        <section key={tier} id={`tier-${tier}`} className="armor-sets-tier">
          <h2>
            {t('pages:armorSets.tier', { tier })}
            <span>{t('pages:armorSets.setCount', { count: sets.length })}</span>
          </h2>
          {sets.map((set) => (
            <ArmorSetTable
              career={career}
              key={set.id}
              set={set}
              layout={layout}
              pending={
                previewingSetId === set.id || previewCharacterSearch.loading
              }
              onPreview={() => void previewSet(set)}
            />
          ))}
        </section>
      ))}
    </div>
  );
};
