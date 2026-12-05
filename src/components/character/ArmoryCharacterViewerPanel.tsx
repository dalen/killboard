import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import type { GetCharacterArmoryQuery } from '@/__generated__/graphql';
import { ArmoryCharacterViewer } from './ArmoryCharacterViewer';
import type { ArmoryRenderSources } from './armoryCharacterRenderPreparation';
import { prepareArmoryCharacterRender } from './armoryCharacterRenderPreparation';
import { ArmoryViewerFallback } from './ArmoryViewerFallback';
import { paperDollPlatform } from './paperDollPlatform';
import { loadArmoryCharacterRenderSources } from './loadArmoryCharacterRenderSources';

type ArmoryCharacter = NonNullable<GetCharacterArmoryQuery['character']>;
type LoadState =
  | { status: 'loading' }
  | { status: 'ready'; sources: ArmoryRenderSources }
  | { status: 'failed' };

type IdleMotionState = 'checking' | 'ready' | 'missing';

const ARMORY_BACKGROUNDS = {
  black: '#050505',
  grey: '#2f2f2f',
  stone:
    'linear-gradient(180deg, rgba(26, 24, 21, .14), rgba(10, 9, 8, .5)), url("/images/ror.jpg") center / cover no-repeat, #27231e',
  gold: paperDollPlatform.background,
} as const;
type ArmoryBackground = keyof typeof ARMORY_BACKGROUNDS;

export const ArmoryCharacterViewerPanel = ({
  character,
  onReturnToBonuses,
}: {
  character: ArmoryCharacter;
  onReturnToBonuses: () => void;
}): ReactElement => {
  const { t } = useTranslation('pages');
  const [loadState, setLoadState] = useState<LoadState>({ status: 'loading' });
  const [showHelm, setShowHelm] = useState(character.showHelm);
  const [showCloak, setShowCloak] = useState(character.showCloak);
  const [background, setBackground] = useState<ArmoryBackground>('gold');
  const [locked, setLocked] = useState(true);
  const [idleMotionState, setIdleMotionState] =
    useState<IdleMotionState>('checking');
  const fitRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    setShowHelm(character.showHelm);
    setShowCloak(character.showCloak);
  }, [character.id]);

  useEffect(() => {
    const controller = new AbortController();
    setLoadState({ status: 'loading' });
    void loadArmoryCharacterRenderSources(
      controller.signal,
      character.modelId,
    ).then(
      (sources) => setLoadState({ status: 'ready', sources }),
      () => {
        if (!controller.signal.aborted) setLoadState({ status: 'failed' });
      },
    );
    return () => controller.abort();
  }, [character.id]);

  const prepared = useMemo(
    () =>
      loadState.status === 'ready'
        ? prepareArmoryCharacterRender(character, loadState.sources, {
            showHelm,
            showCloak,
          })
        : null,
    [character, loadState, showCloak, showHelm],
  );
  const fallbackStage = (
    <div
      className="character-armory-character-stage"
      style={{ background: ARMORY_BACKGROUNDS[background] }}
    >
      <ArmoryViewerFallback
        character={character}
        onReturnToBonuses={onReturnToBonuses}
      />
    </div>
  );

  useEffect(() => {
    const motion = prepared?.renderer.motion;
    if (!motion) {
      setIdleMotionState('missing');
      return undefined;
    }
    const controller = new AbortController();
    setIdleMotionState('checking');
    void fetch(`https://assets.warol.net/live/art/anims/${motion}.glb`, {
      method: 'HEAD',
      signal: controller.signal,
    }).then(
      (response) => {
        if (!controller.signal.aborted)
          setIdleMotionState(response.ok ? 'ready' : 'missing');
      },
      () => {
        if (!controller.signal.aborted) setIdleMotionState('missing');
      },
    );
    return () => controller.abort();
  }, [prepared?.renderer.motion]);

  if (loadState.status === 'loading') {
    return (
      <div
        className="character-armory-character-stage character-armory-viewer-loading-stage"
        style={{ background: ARMORY_BACKGROUNDS[background] }}
      >
        <div className="character-armory-viewer-loading" role="status">
          Loading the recorded character…
        </div>
      </div>
    );
  }

  if (loadState.status === 'failed' || prepared == null) {
    return fallbackStage;
  }

  if (idleMotionState === 'checking') {
    return (
      <div
        className="character-armory-character-stage character-armory-viewer-loading-stage"
        style={{ background: ARMORY_BACKGROUNDS[background] }}
      >
        <div className="character-armory-viewer-loading" role="status">
          Checking the character’s idle animation…
        </div>
      </div>
    );
  }

  if (idleMotionState === 'missing') {
    return fallbackStage;
  }

  return (
    <div className="character-armory-viewer-layout">
      <div
        className="character-armory-character-stage"
        style={{ background: ARMORY_BACKGROUNDS[background] }}
      >
        <ArmoryCharacterViewer
          data={prepared}
          character={character}
          locked={locked}
          platformVisible={background === 'gold'}
          fitRef={fitRef}
          onReturnToBonuses={onReturnToBonuses}
        />
      </div>
      <div className="character-armory-viewer-controls">
        <label className="checkbox">
          <input
            type="checkbox"
            checked={locked}
            onChange={(event) => setLocked(event.currentTarget.checked)}
          />{' '}
          {t('pages:characterPage.armoryControls.lockView')}
        </label>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={showHelm}
            onChange={(event) => setShowHelm(event.currentTarget.checked)}
          />{' '}
          {t('pages:characterPage.armoryControls.showHelm')}
        </label>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={showCloak}
            onChange={(event) => setShowCloak(event.currentTarget.checked)}
          />{' '}
          {t('pages:characterPage.armoryControls.showCloak')}
        </label>
        <label
          className="character-armory-viewer-background"
          htmlFor="character-armory-background"
        >
          <span>{t('pages:characterPage.armoryControls.background')}</span>
          <select
            id="character-armory-background"
            value={background}
            onChange={(event) =>
              setBackground(event.currentTarget.value as ArmoryBackground)
            }
          >
            <option value="black">
              {t('pages:characterPage.armoryControls.black')}
            </option>
            <option value="grey">
              {t('pages:characterPage.armoryControls.neutralGrey')}
            </option>
            <option value="stone">
              {t('pages:characterPage.armoryControls.darkStone')}
            </option>
            <option value="gold">
              {t('pages:characterPage.armoryControls.gold')}
            </option>
          </select>
        </label>
        <button
          className="button is-small character-armory-viewer-reset"
          type="button"
          onClick={() => fitRef.current?.()}
        >
          {t('pages:characterPage.armoryControls.resetView')}
        </button>
      </div>
      <p className="character-armory-viewer-guide">
        {t('pages:characterPage.armoryControls.guide')}
      </p>
    </div>
  );
};
