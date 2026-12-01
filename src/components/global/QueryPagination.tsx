import { type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { OperationVariables } from '@apollo/client';
import { useTranslation } from 'react-i18next';
import type { PageInfo } from '@/__generated__/graphql';
import { WarhammerSelect } from '@/components/global/WarhammerFormControls';
import './QueryPagination.scss';

const FOOTER_PAGE_SIZES = [25, 50] as const;
const FOOTER_PAGE_SIZE_OPTIONS = FOOTER_PAGE_SIZES.map((size) => ({
  value: String(size),
  label: String(size),
}));
const LEGACY_PAGE_SIZES = [10, 15, 20, 25, 50];
const pageNumberByRoute = new Map<string, number>();

export const QueryPagination = ({
  pageInfo,
  totalCount,
  paginationId = 'main',
  paginationTargetId,
  perPage,
  refetch,
  onPerPageChange,
  showPageSize = true,
  className,
  layout = 'legacy',
}: {
  pageInfo: PageInfo;
  totalCount?: number;
  paginationId?: string;
  paginationTargetId?: string;
  perPage: number;
  onPerPageChange: (perPage: number) => void;
  showPageSize?: boolean;
  className?: string;
  layout?: 'legacy' | 'footer';
  refetch: (variables?: Partial<OperationVariables>) => Promise<unknown>;
}): ReactNode => {
  const { t } = useTranslation(['common']);
  const resolvedClassName =
    className ??
    (layout === 'legacy'
      ? 'field is-grouped is-align-items-center is-pulled-right'
      : '');
  const controlId = useId();
  const paginationContext = new URLSearchParams(window.location.search);
  Array.from(paginationContext.keys())
    .filter((key) => /after|before|cursor|page|perpage/i.test(key))
    .forEach((key) => paginationContext.delete(key));
  const paginationKey = `${window.location.pathname}?${paginationContext.toString()}:${paginationId}`;
  const [currentPage, setCurrentPage] = useState(
    () => pageNumberByRoute.get(paginationKey) ?? 1,
  );
  const previousPaginationKey = useRef(paginationKey);
  const previousPerPage = useRef(perPage);

  useEffect(() => {
    if (previousPaginationKey.current !== paginationKey) {
      previousPaginationKey.current = paginationKey;
      pageNumberByRoute.set(paginationKey, 1);
      setCurrentPage(1);
    }
  }, [paginationKey]);

  useEffect(() => {
    if (previousPerPage.current !== perPage) {
      previousPerPage.current = perPage;
      pageNumberByRoute.set(paginationKey, 1);
      setCurrentPage(1);
    }
  }, [paginationKey, perPage]);

  if (!pageInfo) {
    return null;
  }

  if (layout === 'legacy') {
    if (!pageInfo.hasPreviousPage && !pageInfo.hasNextPage) {
      return null;
    }

    return (
      <div className={resolvedClassName}>
        <label className="label is-small mb-0">
          {t('common:itemsPerPage')}
        </label>
        <div className="control">
          <div className="select is-small">
            <select
              aria-label={t('common:itemsPerPage')}
              value={perPage}
              onChange={(event) => {
                const nextPerPage = Number(event.currentTarget.value);
                onPerPageChange(nextPerPage);
                void refetch({
                  after: undefined,
                  before: undefined,
                  first: nextPerPage,
                  last: undefined,
                });
              }}
            >
              {LEGACY_PAGE_SIZES.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </div>
        </div>
        {pageInfo.hasPreviousPage && (
          <button
            className="button is-info is-small"
            type="button"
            onClick={() => {
              void refetch({
                after: undefined,
                before: pageInfo.startCursor,
                first: undefined,
                last: perPage,
              });
            }}
          >
            {t('common:prevPage')}
            <i className="fas fa-circle-chevron-left ml-1" aria-hidden="true" />
          </button>
        )}
        {pageInfo.hasNextPage && (
          <button
            className="button is-info is-small"
            type="button"
            onClick={() => {
              void refetch({
                after: pageInfo.endCursor,
                before: undefined,
                first: perPage,
                last: undefined,
              });
            }}
          >
            {t('common:nextPage')}
            <i
              className="fas fa-circle-chevron-right ml-1"
              aria-hidden="true"
            />
          </button>
        )}
      </div>
    );
  }

  const safePerPage = FOOTER_PAGE_SIZES.includes(
    perPage as (typeof FOOTER_PAGE_SIZES)[number],
  )
    ? perPage
    : 25;
  const totalPages =
    totalCount == null
      ? undefined
      : Math.max(1, Math.ceil(totalCount / safePerPage));

  const footer = (
    <nav
      className={`query-pagination-footer ${resolvedClassName}`.trim()}
      aria-label={`${t('common:prevPage')} / ${t('common:nextPage')}`}
    >
      {showPageSize && (
        <WarhammerSelect
          id={`query-pagination-page-size-${controlId}`}
          label={t('common:itemsPerPage')}
          value={String(safePerPage)}
          options={FOOTER_PAGE_SIZE_OPTIONS}
          layout="inline"
          onChange={(value) => {
            const nextPerPage = Number(value);
            pageNumberByRoute.set(paginationKey, 1);
            onPerPageChange(nextPerPage);
            void refetch({
              after: undefined,
              before: undefined,
              first: nextPerPage,
              last: undefined,
            });
          }}
        />
      )}
      <div className="query-pagination-actions">
        <button
          className="button is-small"
          type="button"
          disabled={!pageInfo.hasPreviousPage}
          onClick={() => {
            const previousPage = currentPage;
            const nextPage = Math.max(1, currentPage - 1);
            pageNumberByRoute.set(paginationKey, nextPage);
            setCurrentPage(nextPage);
            void refetch({
              after: undefined,
              before: pageInfo.startCursor,
              first: undefined,
              last: safePerPage,
            }).catch(() => {
              pageNumberByRoute.set(paginationKey, previousPage);
              setCurrentPage(previousPage);
            });
          }}
        >
          <i className="fas fa-circle-chevron-left mr-1" aria-hidden="true" />
          {t('common:prevPage')}
        </button>
        <span className="query-pagination-page" aria-live="polite">
          {totalPages
            ? t('common:pageNumberOf', { page: currentPage, total: totalPages })
            : t('common:pageNumber', { page: currentPage })}
        </span>
        <button
          className="button is-small"
          type="button"
          disabled={!pageInfo.hasNextPage}
          onClick={() => {
            const previousPage = currentPage;
            const nextPage = currentPage + 1;
            pageNumberByRoute.set(paginationKey, nextPage);
            setCurrentPage(nextPage);
            void refetch({
              after: pageInfo.endCursor,
              before: undefined,
              first: safePerPage,
              last: undefined,
            }).catch(() => {
              pageNumberByRoute.set(paginationKey, previousPage);
              setCurrentPage(previousPage);
            });
          }}
        >
          {t('common:nextPage')}
          <i className="fas fa-circle-chevron-right ml-1" aria-hidden="true" />
        </button>
      </div>
    </nav>
  );
  const target = paginationTargetId
    ? document.getElementById(paginationTargetId)
    : null;
  return target ? createPortal(footer, target) : footer;
};
