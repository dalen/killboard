import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import type { GetCharacterArmoryQuery } from '@/__generated__/graphql';

type ArmoryCharacter = NonNullable<GetCharacterArmoryQuery['character']>;

export const ArmoryViewerFallback = ({
  character,
  onReturnToBonuses,
}: {
  character?: Pick<
    ArmoryCharacter,
    | 'career'
    | 'race'
    | 'gender'
    | 'showHelm'
    | 'showCloak'
    | 'showCloakHeraldry'
  >;
  onReturnToBonuses: () => void;
}): ReactElement => {
  const { t } = useTranslation(['pages', 'enums']);

  return (
    <div className="character-armory-viewer-unavailable">
      <p>{t('characterPage.armoryViewerUnavailable')}</p>
      {character && (
        <dl className="character-armory-recorded-identity">
          <div>
            <dt>{t('characterPage.armoryIdentity.career')}</dt>
            <dd>{t(`enums:career.${character.career}`)}</dd>
          </div>
          <div>
            <dt>{t('characterPage.armoryIdentity.race')}</dt>
            <dd>{t(`enums:race.${character.race}`)}</dd>
          </div>
          <div>
            <dt>{t('characterPage.armoryIdentity.gender')}</dt>
            <dd>
              {t(
                `characterPage.armoryIdentity.${character.gender.toLowerCase()}`,
              )}
            </dd>
          </div>
          <div>
            <dt>{t('characterPage.armoryIdentity.helm')}</dt>
            <dd>
              {t(
                `characterPage.armoryIdentity.${character.showHelm ? 'shown' : 'hidden'}`,
              )}
            </dd>
          </div>
          <div>
            <dt>{t('characterPage.armoryIdentity.cloak')}</dt>
            <dd>
              {t(
                `characterPage.armoryIdentity.${character.showCloak ? 'shown' : 'hidden'}`,
              )}
            </dd>
          </div>
          <div>
            <dt>{t('characterPage.armoryIdentity.cloakHeraldry')}</dt>
            <dd>
              {t(
                `characterPage.armoryIdentity.${character.showCloakHeraldry ? 'shown' : 'hidden'}`,
              )}
            </dd>
          </div>
        </dl>
      )}
      <button
        className="button is-small"
        type="button"
        onClick={onReturnToBonuses}
      >
        {t('characterPage.armoryReturnToBonuses')}
      </button>
    </div>
  );
};
