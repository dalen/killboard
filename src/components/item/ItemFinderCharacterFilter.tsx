import { gql } from '@apollo/client';
import { useLazyQuery } from '@apollo/client/react';
import { useState } from 'react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { CareerIcon } from '@/components/CareerIcon';
import { WarhammerTextInput } from '@/components/global/WarhammerFormControls';
import type { ItemFinderCharacterSearchQuery } from '@/__generated__/graphql';

const ITEM_FINDER_CHARACTER_SEARCH = gql`
  query ItemFinderCharacterSearch($name: String!) {
    characters(where: { name: { contains: $name } }, first: 10) {
      nodes {
        id
        name
        career
        level
        renownRank
      }
    }
  }
`;

export const ItemFinderCharacterFilter = ({
  selected,
  onSelect,
  onClear,
}: {
  selected: { id: string; name: string } | null;
  onSelect: (character: { id: string; name: string }) => void;
  onClear: () => void;
}): ReactElement => {
  const { t } = useTranslation(['common', 'enums', 'pages']);
  const [query, setQuery] = useState(selected?.name ?? '');
  const [findCharacters, { data, loading, error }] =
    useLazyQuery<ItemFinderCharacterSearchQuery>(ITEM_FINDER_CHARACTER_SEARCH);
  const matches = data?.characters?.nodes ?? [];

  const submitLookup = () => {
    const value = query.trim();
    if (!value) return;
    if (/^\d+$/.test(value)) {
      onSelect({ id: value, name: `Character #${value}` });
      return;
    }
    void findCharacters({ variables: { name: value } });
  };

  return (
    <div className="item-finder-character-filter">
      <div className="item-finder-character-search">
        <WarhammerTextInput
          id="item-finder-character"
          label={t('pages:items.characterUsability')}
          value={query}
          placeholder={t('pages:items.characterSearchPlaceholder')}
          onChange={setQuery}
        />
        <button
          className="button is-small"
          type="button"
          disabled={!query.trim() || loading}
          onClick={submitLookup}
        >
          {loading ? t('common:loading') : t('pages:items.findCharacter')}
        </button>
      </div>
      {selected && (
        <div className="item-finder-selected-character">
          <span>
            {selected.name} · {t('pages:items.onlyItemsUsableByCharacter')}
          </span>
          <Link className="button is-small" to={`/character/${selected.id}`}>
            {t('pages:items.viewCharacterArmory')}
          </Link>
          <button className="button is-small" type="button" onClick={onClear}>
            {t('pages:items.clearCharacter')}
          </button>
        </div>
      )}
      {error && (
        <p className="help is-danger">
          {t('pages:items.characterSearchFailed')}
        </p>
      )}
      {!loading && data && matches.length === 0 && (
        <p className="help">{t('pages:items.noCharactersFound')}</p>
      )}
      {matches.length > 0 && (
        <ul
          className="item-finder-character-results"
          aria-label={t('pages:items.characterMatches')}
        >
          {matches.map((character) => (
            <li key={character.id}>
              <button
                type="button"
                onClick={() => {
                  onSelect({ id: character.id, name: character.name });
                  setQuery(character.name);
                }}
              >
                <CareerIcon career={character.career} />
                <span>{character.name}</span>
                <small>
                  {t(`enums:career.${character.career}`)} ·{' '}
                  {t('pages:items.characterLevel', {
                    level: character.level,
                    renown: character.renownRank,
                  })}
                </small>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
