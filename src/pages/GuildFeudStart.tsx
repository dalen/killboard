import { gql } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
import { useEffect, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';
import { Realm, type Query } from '@/__generated__/graphql';
import { ErrorMessage } from '@/components/global/ErrorMessage';
import { WarhammerPanel } from '@/components/global/WarhammerPanel';
import { WarhammerTextInput } from '@/components/global/WarhammerFormControls';
import './GuildFeudStart.scss';

const GUILDS_FOR_FEUD = gql`
  query GuildsForFeud($query: String!, $first: Int!) {
    guilds(where: { name: { contains: $query } }, first: $first) {
      totalCount
      nodes {
        id
        name
        realm
      }
    }
  }
`;

const GUILD_FEUD_PREFILL = gql`
  query GuildFeudPrefill($guildId1: ID!, $guildId2: ID!) {
    guild1: guild(id: $guildId1) {
      id
      name
      realm
    }
    guild2: guild(id: $guildId2) {
      id
      name
      realm
    }
  }
`;

const GUILD_SEARCH_LIMIT = 8;

interface SelectedGuild {
  id: string;
  name: string;
  realm: Realm;
}

interface GuildFeudPrefillData {
  guild1: SelectedGuild | null;
  guild2: SelectedGuild | null;
}

interface GuildFeudPrefillVariables {
  guildId1: string;
  guildId2: string;
}

const GuildPicker = ({
  side,
  selectedGuild,
  excludedGuildId,
  onSelect,
  onClear,
}: {
  side: 'first' | 'second';
  selectedGuild?: SelectedGuild;
  excludedGuildId?: string;
  onSelect: (guild: SelectedGuild) => void;
  onClear: () => void;
}): ReactElement => {
  const { t } = useTranslation('pages');
  const [searchText, setSearchText] = useState('');
  const [query, setQuery] = useState('');
  const normalizedSearch = searchText.trim();

  useEffect(() => {
    if (normalizedSearch.length < 2) {
      setQuery('');
      return undefined;
    }
    const timer = window.setTimeout(() => setQuery(normalizedSearch), 250);
    return () => window.clearTimeout(timer);
  }, [normalizedSearch]);

  const { data, loading, error } = useQuery<Query>(GUILDS_FOR_FEUD, {
    variables: { query, first: GUILD_SEARCH_LIMIT },
    skip: query.length < 2 || selectedGuild != null,
  });
  const guilds = data?.guilds?.nodes ?? [];
  const matchingGuilds = guilds.filter((guild) => guild.id !== excludedGuildId);
  const hasMoreMatches = (data?.guilds?.totalCount ?? 0) > GUILD_SEARCH_LIMIT;

  return (
    <WarhammerPanel
      className="guild-feud-picker"
      heading={t(`guildFeud.${side}Guild`)}
      headingLevel="h2"
    >
      {selectedGuild ? (
        <div className="guild-feud-selected">
          <div>
            <strong>{selectedGuild.name}</strong>
            <span>
              {selectedGuild.realm === Realm.Order
                ? t('guildFeud.order')
                : t('guildFeud.destruction')}
            </span>
          </div>
          <button
            className="button is-small is-outlined"
            type="button"
            onClick={onClear}
          >
            {t('guildFeud.changeGuild')}
          </button>
        </div>
      ) : (
        <>
          <WarhammerTextInput
            id={`guild-feud-${side}-search`}
            label={t('guildFeud.searchLabel')}
            value={searchText}
            onChange={setSearchText}
            placeholder={t('guildFeud.searchPlaceholder')}
            type="search"
            inputMode="search"
          />
          {normalizedSearch.length < 2 ? (
            <p className="help">{t('guildFeud.searchHint')}</p>
          ) : query !== normalizedSearch || loading ? (
            <progress
              className="progress is-small"
              aria-label={t('common:loading')}
            />
          ) : error ? (
            <ErrorMessage name={error.name} message={error.message} />
          ) : matchingGuilds.length === 0 ? (
            <p className="help">{t('guildFeud.noGuildMatches')}</p>
          ) : (
            <div className="guild-feud-search-results">
              {matchingGuilds.map((guild) => (
                <button
                  className="button is-fullwidth is-justify-content-space-between"
                  key={guild.id}
                  type="button"
                  onClick={() => {
                    setSearchText('');
                    setQuery('');
                    onSelect({
                      id: guild.id,
                      name: guild.name,
                      realm: guild.realm,
                    });
                  }}
                >
                  <span>{guild.name}</span>
                  <span className="is-size-7">
                    {guild.realm === Realm.Order
                      ? t('guildFeud.order')
                      : t('guildFeud.destruction')}
                  </span>
                </button>
              ))}
            </div>
          )}
          {hasMoreMatches && query === normalizedSearch && !loading && (
            <p className="help">{t('guildFeud.refineSearch')}</p>
          )}
        </>
      )}
    </WarhammerPanel>
  );
};

export const GuildFeudStart = (): ReactElement => {
  const { t } = useTranslation(['common', 'pages']);
  const [searchParams, setSearchParams] = useSearchParams();
  const guildId1 = searchParams.get('guild1') ?? '';
  const guildId2 = searchParams.get('guild2') ?? '';
  const [guild1, setGuild1] = useState<SelectedGuild>();
  const [guild2, setGuild2] = useState<SelectedGuild>();
  const prefillId1 = guildId1 || guildId2;
  const prefillId2 = guildId2 || guildId1;
  const {
    data: prefillData,
    loading: prefillLoading,
    variables: prefillVariables,
  } = useQuery<GuildFeudPrefillData, GuildFeudPrefillVariables>(
    GUILD_FEUD_PREFILL,
    {
      variables: { guildId1: prefillId1, guildId2: prefillId2 },
      skip: (!guildId1 && !guildId2) || guildId1 === guildId2,
    },
  );

  useEffect(() => {
    if (
      prefillData &&
      !prefillLoading &&
      prefillVariables.guildId1 === prefillId1 &&
      prefillVariables.guildId2 === prefillId2
    ) {
      setGuild1(guildId1 ? (prefillData.guild1 ?? undefined) : undefined);
      setGuild2(guildId2 ? (prefillData.guild2 ?? undefined) : undefined);
    }
  }, [
    guildId1,
    guildId2,
    prefillData,
    prefillId1,
    prefillId2,
    prefillLoading,
    prefillVariables,
  ]);

  const updateSelection = (
    side: 'first' | 'second',
    selectedGuild?: SelectedGuild,
  ): void => {
    const param = side === 'first' ? 'guild1' : 'guild2';
    const next = new URLSearchParams(searchParams);
    if (selectedGuild) next.set(param, selectedGuild.id);
    else next.delete(param);
    setSearchParams(next, { replace: true });
    if (side === 'first') setGuild1(selectedGuild);
    else setGuild2(selectedGuild);
  };

  return (
    <div className="container is-max-desktop mt-2 guild-feud-start">
      <nav className="breadcrumb" aria-label="Breadcrumb">
        <ul>
          <li>
            <Link to="/">{t('common:home')}</Link>
          </li>
          <li>
            <Link to="/guilds">{t('pages:home.showGuildLeaderboard')}</Link>
          </li>
          <li className="is-active">
            <span aria-current="page">{t('pages:guildFeud.startTitle')}</span>
          </li>
        </ul>
      </nav>
      <WarhammerPanel
        heading={t('pages:guildFeud.startTitle')}
        headingLevel="h1"
      >
        <p className="mb-4">{t('pages:guildFeud.startDescription')}</p>
        <div className="columns guild-feud-picker-columns">
          <div className="column">
            <GuildPicker
              side="first"
              selectedGuild={guild1}
              excludedGuildId={guild2?.id}
              onSelect={(guild) => updateSelection('first', guild)}
              onClear={() => updateSelection('first')}
            />
          </div>
          <div className="column">
            <GuildPicker
              side="second"
              selectedGuild={guild2}
              excludedGuildId={guild1?.id}
              onSelect={(guild) => updateSelection('second', guild)}
              onClear={() => updateSelection('second')}
            />
          </div>
        </div>
        {guild1 && guild2 && (
          <div className="has-text-centered mt-3">
            <Link
              className="button is-primary"
              to={`/guild/${guild1.id}/feud/${guild2.id}`}
            >
              {t('pages:guildFeud.startComparison')}
            </Link>
          </div>
        )}
      </WarhammerPanel>
    </div>
  );
};
