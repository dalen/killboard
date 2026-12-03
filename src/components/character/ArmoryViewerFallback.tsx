import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

export const ArmoryViewerFallback = ({
  onReturnToBonuses,
}: {
  onReturnToBonuses: () => void;
}): ReactElement => {
  const { t } = useTranslation('pages');

  return (
    <div className="character-armory-viewer-unavailable">
      <p>{t('characterPage.armoryViewerUnavailable')}</p>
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
