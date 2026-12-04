import type { FormEvent, ReactElement } from 'react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router';

export type SearchBoxScope = 'players' | 'all' | 'guilds';

export const SearchBox = ({
  initialQuery,
  onSubmit,
  scope = 'all',
}: {
  initialQuery?: string;
  onSubmit?: (query: string) => void;
  scope?: SearchBoxScope;
}): ReactElement => {
  const { t } = useTranslation('components');
  const navigate = useNavigate();
  const location = useLocation();
  const [query, setQuery] = useState(initialQuery ?? '');
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const nextQuery = initialQuery ?? '';
    setQuery(nextQuery);
  }, [initialQuery]);

  useEffect(() => {
    const state = location.state;
    if (
      typeof state === 'object' &&
      state !== null &&
      'focusSearch' in state &&
      state.focusSearch === true
    ) {
      input.current?.focus();
    }
  }, [location.key, location.state]);

  const applyQuery = (value: string): void => {
    const normalized = value.trim();
    if (onSubmit) {
      onSubmit(normalized);
      return;
    }
    if (!normalized) {
      return;
    }
    const encoded = encodeURIComponent(normalized);
    const destination =
      scope === 'guilds'
        ? `/search/guild/${encoded}`
        : scope === 'players'
          ? `/search/${encoded}?scope=players`
          : `/search/${encoded}`;
    void navigate(destination, { state: { focusSearch: true } });
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    applyQuery(query);
  };

  return (
    <form onSubmit={handleSubmit} role="search">
      <div className="field mb-4">
        <p className="control has-icons-left">
          <input
            ref={input}
            className="input"
            type="search"
            aria-label={t('searchBox.placeholder') ?? ''}
            placeholder={t('searchBox.placeholder') ?? ''}
            value={query}
            onChange={(event) => {
              setQuery(event.currentTarget.value);
            }}
          />
          <button
            className="icon is-small is-left search-box-submit"
            type="submit"
            aria-label={t('searchBox.submit') ?? ''}
            title={t('searchBox.submit') ?? ''}
            style={{
              background: 'transparent',
              border: 0,
              color: 'inherit',
              cursor: 'pointer',
              pointerEvents: 'auto',
            }}
          >
            <i className="fas fa-search" />
          </button>
        </p>
      </div>
    </form>
  );
};
