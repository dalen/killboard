import { Component, Suspense, lazy, useRef } from 'react';
import type { MutableRefObject, ReactElement, ReactNode } from 'react';
import type { PreparedCharacterRender } from './wartool/characterPreparation';
import { ArmoryViewerFallback } from './ArmoryViewerFallback';
import { paperDollPlatform } from './paperDollPlatform';
import type { GetCharacterArmoryQuery } from '@/__generated__/graphql';

type ArmoryCharacter = NonNullable<GetCharacterArmoryQuery['character']>;

const LazyNpcModelView = lazy(() =>
  import('./wartool/NpcModelView').then(({ NpcModelView }) => ({
    default: NpcModelView,
  })),
);

/** The immutable snapshot returned by Gear Preview's shared preparation adapter. */
export type ArmoryCharacterRenderData = PreparedCharacterRender;

class RendererErrorBoundary extends Component<
  { children: ReactNode; fallback: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  render(): ReactNode {
    if (this.state.failed) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

/** Armory-owned lazy mount; Gear Preview remains the owner of render-data preparation. */
export const ArmoryCharacterViewer = ({
  data,
  character,
  onReturnToBonuses,
  fitRef,
  locked = true,
  platformVisible,
}: {
  data: ArmoryCharacterRenderData;
  character?: ArmoryCharacter;
  onReturnToBonuses: () => void;
  fitRef?: MutableRefObject<(() => void) | null>;
  locked?: boolean;
  platformVisible?: boolean;
}): ReactElement => {
  const localFitRef = useRef<(() => void) | null>(null);
  const effectiveFitRef = fitRef ?? localFitRef;

  return (
    <RendererErrorBoundary
      fallback={
        <ArmoryViewerFallback
          character={character}
          onReturnToBonuses={onReturnToBonuses}
        />
      }
    >
      <Suspense
        fallback={
          <div className="character-armory-viewer-loading" role="status">
            Loading the recorded character…
          </div>
        }
      >
        <div
          className={`character-armory-viewer-model${locked ? ' is-locked' : ''}`}
          data-interaction-locked={locked}
          inert={locked}
        >
          <LazyNpcModelView
            snapshot={{
              ...data,
              renderer: { ...data.renderer, rotate: false },
            }}
            height="100%"
            fitRef={effectiveFitRef}
            platformGround={paperDollPlatform.ground}
            platformVisible={platformVisible}
            fitOnGeometryReady
            fitKey={`${data.identity.characterId}:${data.identity.body}`}
          />
        </div>
      </Suspense>
    </RendererErrorBoundary>
  );
};
