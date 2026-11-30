import { gql } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';
import { CareerIcon } from '@/components/CareerIcon';
import { GuildLink } from '@/components/global/GuildLink';
import { SearchBox } from '@/components/global/SearchBox';
import { ErrorMessage } from '@/components/global/ErrorMessage';
import { QueryPagination } from '@/components/global/QueryPagination';
import { ItemPopupTrigger } from '@/components/item/ItemPopupTrigger';
import { itemNameClass } from '@/itemUtils';
import type { SearchQuery } from '@/__generated__/graphql';
import useWindowDimensions from '@/hooks/useWindowDimensions';
import { type ReactElement, type ReactNode, useState } from 'react';
import clsx from 'clsx';

// Every result has its type, id and name; a result of a type without a
// fragment here (one the API adds later) still shows by those.
const SEARCH = gql`
  query Search(
    $query: String!
    $first: Int
    $last: Int
    $before: String
    $after: String
  ) {
    search(
      query: $query
      first: $first
      last: $last
      before: $before
      after: $after
    ) {
      nodes {
        __typename
        id
        name
        ... on Character {
          level
          career
          renownRank
          guildMembership {
            guild {
              id
              name
            }
          }
        }
        ... on Item {
          iconUrl
          rarity
          itemSet {
            id
          }
        }
        ... on Keep {
          position {
            zone {
              id
              name
            }
          }
        }
        ... on BattlefieldObjective {
          position {
            zone {
              id
              name
            }
          }
        }
        ... on PublicQuest {
          position {
            zone {
              id
              name
            }
          }
        }
        ... on LandmarkMapPoint {
          position {
            zone {
              id
              name
            }
          }
        }
        ... on WarcampMapPoint {
          position {
            zone {
              id
              name
            }
          }
        }
        ... on Instance {
          zone {
            id
            name
          }
        }
        ... on WarJournalEntry {
          storyline {
            id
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
      totalCount
    }
  }
`;

type SearchResult = NonNullable<
  NonNullable<SearchQuery['search']>['nodes']
>[number];

type ResultZone = { id: string; name: string } | null | undefined;

// The zone a place is in.
const resultZone = (result: SearchResult): ResultZone => {
  switch (result.__typename) {
    case 'Keep':
    case 'BattlefieldObjective':
    case 'PublicQuest':
    case 'LandmarkMapPoint':
    case 'WarcampMapPoint':
      return result.position.zone;
    case 'Instance':
      return result.zone;
    default:
      return null;
  }
};

// The page a result leads to; item sets, chapters and some others have none.
const resultLink = (result: SearchResult): string | null => {
  switch (result.__typename) {
    case 'Character':
      return `/character/${result.id}`;
    case 'Guild':
      return `/guild/${result.id}`;
    case 'Item':
      return `/item/${result.id}`;
    case 'Quest':
      return `/quest/${result.id}`;
    case 'Creature':
      return `/creature/${result.id}`;
    case 'Zone':
      return `/zone/${result.id}`;
    case 'GameObject':
      return `/gameobject/${result.id}`;
    case 'Instance':
      return `/instance/${result.id}`;
    case 'WarJournalStoryline':
      return `/storylines/${result.id}`;
    case 'WarJournalEntry':
      return `/storylines/${result.storyline.id}/${result.id}`;
    case 'LiveEvent':
      return '/events';
    case 'Keep':
    case 'BattlefieldObjective':
    case 'PublicQuest':
    case 'LandmarkMapPoint':
    case 'WarcampMapPoint': {
      const zone = resultZone(result);
      return zone ? `/zone/${zone.id}` : null;
    }
    default:
      return null;
  }
};

const ResultIcon = ({
  result,
}: {
  result: SearchResult;
}): ReactElement | null => {
  if (result.__typename === 'Character') {
    return <CareerIcon career={result.career} />;
  }
  if (result.__typename === 'Item') {
    return (
      <ItemPopupTrigger itemId={result.id}>
        <Link to={`/item/${result.id}`}>
          <figure className="image is-32x32 m-0">
            <img src={result.iconUrl} alt={result.name} />
          </figure>
        </Link>
      </ItemPopupTrigger>
    );
  }
  return null;
};

const ResultName = ({ result }: { result: SearchResult }): ReactElement => {
  const link = resultLink(result);
  const name: ReactNode = (
    <strong
      className={
        result.__typename === 'Item' ? itemNameClass(result) : undefined
      }
    >
      {result.name}
    </strong>
  );
  return link ? <Link to={link}>{name}</Link> : <>{name}</>;
};

const ResultInfo = ({
  result,
}: {
  result: SearchResult;
}): ReactElement | null => {
  const { t } = useTranslation('pages');
  if (result.__typename === 'Character') {
    return (
      <small>
        {t('searchPage.levelShort', { level: result.level })}
        <br />
        {t('searchPage.renownRankShort', { rank: result.renownRank })}
      </small>
    );
  }
  if (result.__typename === 'WarJournalEntry') {
    return (
      <small>
        <Link to={`/storylines/${result.storyline.id}`}>
          {result.storyline.name}
        </Link>
      </small>
    );
  }
  const zone = resultZone(result);
  if (zone) {
    return (
      <small>
        <Link to={`/zone/${zone.id}`}>{zone.name}</Link>
      </small>
    );
  }
  return null;
};

export const Search = (): ReactElement => {
  const [perPage, setPerPage] = useState(25);
  const { t } = useTranslation(['common', 'pages']);
  const { query = '' } = useParams();
  const { loading, error, data, refetch } = useQuery<SearchQuery>(SEARCH, {
    variables: { first: perPage, query },
  });
  const { width } = useWindowDimensions();
  const isMobile = width <= 768;

  const search = data?.search;
  const results = search?.nodes ?? [];

  return (
    <div className="container is-max-desktop mt-2">
      <nav className="breadcrumb" aria-label="breadcrumbs">
        <ul>
          <li>
            <Link to="/">{t('common:home')}</Link>
          </li>
          <li className="is-active">
            <Link to="/search">{t('pages:searchPage.search')}</Link>
          </li>
        </ul>
      </nav>
      <SearchBox initialQuery={query} isPlayer />
      {loading ? (
        <progress className="progress" aria-label={t('common:loading')} />
      ) : error ? (
        <ErrorMessage name={error.name} message={error.message} />
      ) : search == null ? (
        <ErrorMessage customText={t('common:notFound')} />
      ) : (
        <>
          <p className="help search-result-count">
            {t('pages:searchPage.matchCount', { count: search.totalCount })}
          </p>
          <div className="table-container">
            <table
              className={clsx(
                'table',
                'is-striped',
                'is-hoverable',
                isMobile ? 'is-narrow' : 'is-fullwidth',
              )}
            >
              <thead>
                <tr>
                  <th></th>
                  <th>{t('pages:searchPage.name')}</th>
                  <th>{t('pages:searchPage.info')}</th>
                  <th align="right">{t('pages:searchPage.type')}</th>
                </tr>
              </thead>
              <tbody>
                {results.length === 0 ? (
                  <tr>
                    <td colSpan={4}>{t('common:notFound')}</td>
                  </tr>
                ) : (
                  results.map((result) => (
                    <tr key={`${result.__typename}-${result.id}`}>
                      <td>
                        <ResultIcon result={result} />
                      </td>
                      <td>
                        <ResultName result={result} />
                        {result.__typename === 'Character' && (
                          <>
                            <br />
                            <GuildLink guild={result.guildMembership?.guild} />
                          </>
                        )}
                      </td>
                      <td>
                        <ResultInfo result={result} />
                      </td>
                      <td align="right">
                        <span className="tag is-primary">
                          {t(`pages:searchPage.types.${result.__typename}`, {
                            defaultValue: result.__typename,
                          })}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <QueryPagination
            layout="footer"
            pageInfo={search.pageInfo}
            perPage={perPage}
            onPerPageChange={setPerPage}
            refetch={refetch}
          />
        </>
      )}
    </div>
  );
};
