import { gql } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
import clsx from 'clsx';
import { type ReactElement, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useSearchParams } from 'react-router';
import { type ArmorSetPiecesQuery, Career } from '@/__generated__/graphql';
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
  armorSetTableLayout,
  catalogueItemIds,
  isPercentStat,
  missingSetMemberIds,
  summarizeArmorSets,
} from '@/components/armorSets/armorSetSummary';
import catalogue from '@/data/armorSetCatalogue.json';
import { itemNameClass, statMultiplier } from '@/itemUtils';
import { careerIcon } from '@/utils';
import './ArmorSets.scss';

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
    soldByVendors(first: 1) {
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
/** The API returns at most this many items per request. */
const PAGE_SIZE = 50;

/** Careers in realm mirror order: each column pairs a career with its counterpart. */
const CAREER_ROWS: readonly { realm: string; careers: readonly Career[] }[] = [
  {
    realm: 'order',
    careers: [
      Career.IronBreaker,
      Career.Slayer,
      Career.RunePriest,
      Career.Engineer,
      Career.KnightOfTheBlazingSun,
      Career.WitchHunter,
      Career.WarriorPriest,
      Career.BrightWizard,
      Career.SwordMaster,
      Career.WhiteLion,
      Career.Archmage,
      Career.ShadowWarrior,
    ],
  },
  {
    realm: 'destruction',
    careers: [
      Career.BlackOrc,
      Career.Choppa,
      Career.Shaman,
      Career.SquigHerder,
      Career.Chosen,
      Career.Marauder,
      Career.Zealot,
      Career.Magus,
      Career.BlackGuard,
      Career.WitchElf,
      Career.DiscipleOfKhaine,
      Career.Sorcerer,
    ],
  },
];

const getCareer = (value: string | null): Career | undefined =>
  value && Object.values(Career).includes(value as Career)
    ? (value as Career)
    : undefined;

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
  });

  return {
    loading: pagesLoading || extras.loading,
    error: [...pages, extras].find((query) => query.error)?.error,
    items: [...pageItems, ...(extras.data?.items?.nodes ?? [])],
  };
};

/** Fixed column widths, so every set table on the page lines up. */
const COLUMN_REM = {
  piece: 12.5,
  number: 3.1,
  armor: 3.8,
  other: 14.5,
  cost: 7.5,
};

const tableMinWidthRem = (layout: ArmorSetTableLayout): number =>
  COLUMN_REM.piece +
  COLUMN_REM.number *
    (1 + Number(layout.showRenown) + layout.statColumns.length) +
  (layout.showArmor ? COLUMN_REM.armor : 0) +
  (layout.showOther ? COLUMN_REM.other : 0) +
  (layout.showCost ? COLUMN_REM.cost : 0);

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
        title={item.name}
      >
        {count}
        <img src={item.iconUrl} alt={item.name} loading="lazy" />
      </Link>
    ))}
    {price > 0 && <GoldPrice price={price} />}
  </span>
);

const ArmorSetTable = ({
  set,
  layout,
}: {
  set: ArmorSetSummary;
  layout: ArmorSetTableLayout;
}): ReactElement => {
  const { t } = useTranslation(['pages', 'enums']);
  const { statColumns, showRenown, showArmor, showOther, showCost } = layout;
  const missing = set.memberCount - set.pieces.length;

  return (
    <article className="armor-set" id={`set-${set.id}`}>
      <header className="armor-set-header">
        <h3>{set.name}</h3>
        <span className="armor-set-meta">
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
        <table
          className="table is-narrow is-fullwidth armor-set-table"
          style={{ minWidth: `${tableMinWidthRem(layout)}rem` }}
        >
          <colgroup>
            <col />
            <col style={{ width: `${COLUMN_REM.number}rem` }} />
            {showRenown && <col style={{ width: `${COLUMN_REM.number}rem` }} />}
            {showArmor && <col style={{ width: `${COLUMN_REM.armor}rem` }} />}
            {statColumns.map((stat) => (
              <col key={stat} style={{ width: `${COLUMN_REM.number}rem` }} />
            ))}
            {showOther && <col style={{ width: `${COLUMN_REM.other}rem` }} />}
            {showCost && <col style={{ width: `${COLUMN_REM.cost}rem` }} />}
          </colgroup>
          <thead>
            <tr>
              <th>{t('pages:armorSets.piece')}</th>
              <th className="has-text-right">{t('pages:armorSets.level')}</th>
              {showRenown && (
                <th className="has-text-right">
                  {t('pages:armorSets.renown')}
                </th>
              )}
              {showArmor && (
                <th className="has-text-right">{t('pages:armorSets.armor')}</th>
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
              const cost = piece.soldByVendors?.nodes?.[0];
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
                  <td className="has-text-right">{piece.levelRequirement}</td>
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
                        (line) => line.stat === stat && !isPercentStat(line),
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
    </article>
  );
};

const CareerPicker = ({
  selected,
}: {
  selected: Career | undefined;
}): ReactElement => {
  const { t } = useTranslation(['pages', 'enums']);
  return (
    <WarhammerFilterPanel className="armor-sets-career-panel">
      <div
        className="armor-sets-career-picker"
        role="group"
        aria-label={t('pages:armorSets.chooseCareer')}
      >
        {CAREER_ROWS.map(({ realm, careers }) => (
          <div
            key={realm}
            className={`armor-sets-career-row armor-sets-career-row-${realm}`}
          >
            {careers.map((career) => (
              <Link
                key={career}
                to={`/armor-sets?career=${career}`}
                className={clsx('armor-sets-career', {
                  'is-selected': career === selected,
                })}
                aria-current={career === selected ? 'page' : undefined}
                title={t(`enums:career.${career}`)}
              >
                <img
                  src={careerIcon(career)}
                  alt={t(`enums:career.${career}`)}
                />
              </Link>
            ))}
          </div>
        ))}
      </div>
    </WarhammerFilterPanel>
  );
};

export const ArmorSets = (): ReactElement => {
  const { t } = useTranslation(['common', 'pages', 'enums']);
  const [search] = useSearchParams();
  const career = getCareer(search.get('career'));
  const { loading, error, items } = useArmorSetPieces(career);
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

  return (
    <div className="container is-max-widescreen armor-sets-page mt-2">
      <nav className="breadcrumb" aria-label="breadcrumbs">
        <ul>
          <li>
            <Link to="/">{t('common:home')}</Link>
          </li>
          <li className={clsx({ 'is-active': !career })}>
            <Link to="/armor-sets">{t('pages:armorSets.title')}</Link>
          </li>
          {career && (
            <li className="is-active">
              <Link to={`/armor-sets?career=${career}`}>
                {t(`enums:career.${career}`)}
              </Link>
            </li>
          )}
        </ul>
      </nav>
      <header className="armor-sets-heading">
        <h1 className="title is-4">
          {career
            ? `${t(`enums:career.${career}`)} ${t('pages:armorSets.title')}`
            : t('pages:armorSets.title')}
        </h1>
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
      </header>
      <CareerPicker selected={career} />

      {!career && (
        <p className="armor-set-muted">
          {t('pages:armorSets.selectCareerPrompt')}
        </p>
      )}
      {career && loading && <progress className="progress" />}
      {career && error && (
        <ErrorMessage name={error.name} message={error.message} />
      )}
      {career && !loading && !error && tiers.length === 0 && (
        <p className="armor-set-muted">{t('pages:armorSets.noSets')}</p>
      )}
      {tiers.map(({ tier, sets }) => (
        <section key={tier} id={`tier-${tier}`} className="armor-sets-tier">
          <h2>
            {t('pages:armorSets.tier', { tier })}
            <span>{t('pages:armorSets.setCount', { count: sets.length })}</span>
          </h2>
          {sets.map((set) => (
            <ArmorSetTable key={set.id} set={set} layout={layout} />
          ))}
        </section>
      ))}
    </div>
  );
};
