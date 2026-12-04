import { gql } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
import { useTranslation } from 'react-i18next';
import { Link, useParams, useSearchParams } from 'react-router';
import { CareerIcon } from '@/components/CareerIcon';
import { GuildLink } from '@/components/global/GuildLink';
import { SearchBox } from '@/components/global/SearchBox';
import { ErrorMessage } from '@/components/global/ErrorMessage';
import { QueryPagination } from '@/components/global/QueryPagination';
import { ItemPopupTrigger } from '@/components/item/ItemPopupTrigger';
import { itemNameClass } from '@/itemUtils';
import type { SearchPlayersQuery, SearchQuery } from '@/__generated__/graphql';
import useWindowDimensions from '@/hooks/useWindowDimensions';
import {
  type SearchResult,
  getSearchResultIcon,
  getSearchResultLink,
  getSearchResultZone,
} from '@/pages/searchResults';
import { type ReactElement, type ReactNode, useState } from 'react';
import clsx from 'clsx';

// LiveEvent.id currently fails in the production API resolver. Fetch IDs only
// for result types whose existing routes need them so other results still load.
export const SEARCH = gql`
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
        name
        ... on Character {
          id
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
        ... on Guild {
          id
        }
        ... on Item {
          id
          iconUrl
          rarity
          itemSet {
            id
          }
        }
        ... on Quest {
          id
        }
        ... on Creature {
          id
        }
        ... on Instance {
          id
        }
        ... on WarJournalStoryline {
          id
        }
        ... on WarJournalEntry {
          id
          storyline {
            id
            name
          }
        }
        ... on Zone {
          id
        }
        ... on GameObject {
          id
        }
        ... on Keep {
          id
          position {
            zone {
              id
              name
            }
          }
        }
        ... on BattlefieldObjective {
          id
          position {
            zone {
              id
              name
            }
          }
        }
        ... on PublicQuest {
          id
          position {
            zone {
              id
              name
            }
          }
        }
        ... on LandmarkMapPoint {
          id
          position {
            zone {
              id
              name
            }
          }
        }
        ... on WarcampMapPoint {
          id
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

export const SEARCH_PLAYERS = gql`
  query SearchPlayers(
    $query: String!
    $first: Int
    $last: Int
    $before: String
    $after: String
  ) {
    characters(
      where: { name: { contains: $query } }
      first: $first
      last: $last
      before: $before
      after: $after
    ) {
      nodes {
        __typename
        id
        name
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
  const icon = getSearchResultIcon(result);
  if (icon) {
    return (
      <span className="icon" aria-hidden="true">
        <i className={icon} />
      </span>
    );
  }
  return null;
};

const ResultName = ({ result }: { result: SearchResult }): ReactElement => {
  const link = getSearchResultLink(result);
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
  const zone = getSearchResultZone(result);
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
  const [searchParams] = useSearchParams();
  const playersOnly = searchParams.get('scope') === 'players';
  const unifiedSearch = useQuery<SearchQuery>(SEARCH, {
    variables: { first: perPage, query },
    skip: playersOnly,
  });
  const playersSearch = useQuery<SearchPlayersQuery>(SEARCH_PLAYERS, {
    variables: { first: perPage, query },
    skip: !playersOnly,
  });
  const loading = playersOnly ? playersSearch.loading : unifiedSearch.loading;
  const error = playersOnly ? playersSearch.error : unifiedSearch.error;
  const refetch = playersOnly ? playersSearch.refetch : unifiedSearch.refetch;
  const { width } = useWindowDimensions();
  const isMobile = width <= 768;

  const connection = playersOnly
    ? playersSearch.data?.characters
    : unifiedSearch.data?.search;
  const results = connection?.nodes ?? [];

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
      <SearchBox initialQuery={query} scope={playersOnly ? 'players' : 'all'} />
      <p className="help has-text-right">
        <Link
          to={
            playersOnly
              ? `/search/${encodeURIComponent(query)}`
              : `/search/${encodeURIComponent(query)}?scope=players`
          }
        >
          {t(
            playersOnly
              ? 'pages:searchPage.searchAllContent'
              : 'pages:searchPage.searchPlayersOnly',
          )}
        </Link>
      </p>
      {loading ? (
        <progress className="progress" aria-label={t('common:loading')} />
      ) : error ? (
        <ErrorMessage name={error.name} message={error.message} />
      ) : connection == null ? (
        <ErrorMessage customText={t('common:notFound')} />
      ) : (
        <>
          <p className="help search-result-count">
            {t('pages:searchPage.matchCount', { count: connection.totalCount })}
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
                    <tr
                      key={`${result.__typename}-${'id' in result ? result.id : result.name}`}
                    >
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
            pageInfo={connection.pageInfo}
            perPage={perPage}
            onPerPageChange={setPerPage}
            refetch={refetch}
          />
        </>
      )}
    </div>
  );
};
