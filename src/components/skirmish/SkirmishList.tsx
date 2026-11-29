import type { DocumentNode } from '@apollo/client';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import type { Query } from '@/__generated__/graphql';
import { ErrorMessage } from '@/components/global/ErrorMessage';
import { getCurrentFilters } from '@/components/kill/KillsFilters';
import { SkirmishListTable } from '@/components/skirmish/SkirmishListTable';
import { QueryPagination } from '@/components/global/QueryPagination';
import { useQuery } from '@apollo/client/react';

export const SkirmishList = ({
  query,
  queryOptions,
  perPage,
  title,
  showZone = true,
}: {
  query: DocumentNode;
  queryOptions?: useQuery.Options<Query>;
  perPage: number;
  title?: string | null;
  showZone?: boolean;
}): React.ReactElement | null => {
  const [currentPerPage, setPerPage] = React.useState(perPage >= 50 ? 50 : 25);
  const { t } = useTranslation(['common', 'components']);
  const [search] = useSearchParams();

  const { loading, error, data, refetch } = useQuery<Query>(query, {
    ...queryOptions,
    variables: {
      ...queryOptions?.variables,
      first: currentPerPage,
      ...getCurrentFilters(search),
    },
  });

  if (loading) {
    return <progress className="progress" />;
  }
  if (error) {
    return <ErrorMessage name={error.name} message={error.message} />;
  }

  const skirmishes = data?.skirmishes;

  if (skirmishes?.nodes == null) {
    return <p>{t('common:error')}</p>;
  }

  if (skirmishes.nodes.length === 0) {
    return <p>{t('common:noResults')}</p>;
  }

  const { pageInfo } = skirmishes;

  return (
    <div>
      {title && (
        <div className="is-size-4 is-family-secondary is-uppercase">
          {title} {skirmishes.totalCount != null && skirmishes.totalCount}
        </div>
      )}
      <SkirmishListTable data={skirmishes.nodes} showZone={showZone} />
      <QueryPagination
        layout="footer"
        pageInfo={pageInfo}
        totalCount={skirmishes.totalCount ?? undefined}
        perPage={currentPerPage}
        onPerPageChange={setPerPage}
        refetch={refetch}
      />
    </div>
  );
};
