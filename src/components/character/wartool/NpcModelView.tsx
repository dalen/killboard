import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Suspense, lazy } from 'react';
import type { MutableRefObject } from 'react';
import type { TrophyPoint } from '../trophyPlacement';
import type { PreparedCharacterRender } from './characterPreparation';
import { WartoolSourceDataProvider } from './sourceData';

const loadNpcViewer = () => import('./NpcViewer');
const NpcViewer = lazy(loadNpcViewer);
/** Start downloading and compiling the renderer while Gear Preview's API/source data load. */
export const preloadNpcViewer = () => loadNpcViewer();
const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: Infinity, retry: 1 } },
});

/** Player-facing adapter around Wartool's original NPC renderer and player-approved source records. */
export const NpcModelView = ({
  snapshot,
  height = 400,
  onCanvasReady,
  onTrophyPointsChange,
  fitRef,
  fitKey,
  platformGround,
  platformVisible,
  fitOnGeometryReady,
  onAppearancePartError,
  modelPreloadRef,
}: {
  snapshot: PreparedCharacterRender;
  height?: number | string;
  onTrophyPointsChange?: (points: TrophyPoint[]) => void;
  onCanvasReady?: (canvas: HTMLCanvasElement) => void;
  fitRef?: MutableRefObject<(() => void) | null>;
  fitKey?: string;
  platformGround?: number;
  platformVisible?: boolean;
  fitOnGeometryReady?: boolean;
  onAppearancePartError?: (part: string, body: string) => void;
  modelPreloadRef?: MutableRefObject<
    ((urls: readonly string[]) => Promise<void>) | null
  >;
}) => (
  <QueryClientProvider client={queryClient}>
    <WartoolSourceDataProvider
      appearance={snapshot.appearance}
      dyes={snapshot.dyes}
      strings={snapshot.strings}
    >
      <Suspense
        fallback={
          <div style={{ height }}>Loading the Wartool model viewer…</div>
        }
      >
        <NpcViewer
          creatureModelId={snapshot.renderer.creatureModelId}
          playerBaseBody={snapshot.renderer.playerBaseBody}
          playerBaseAnimationSet={snapshot.renderer.playerBaseAnimationSet}
          careerId={snapshot.renderer.careerId}
          heldItems={[...snapshot.renderer.heldItems]}
          trophies={snapshot.attachments.trophies}
          heraldry={snapshot.attachments.heraldry}
          heldMotionRows={[...snapshot.renderer.heldMotionRows]}
          wornModels={[...snapshot.renderer.wornModels]}
          look={snapshot.renderer.look}
          height={height}
          weaponScale={snapshot.renderer.weaponScale}
          motion={snapshot.renderer.motion}
          speed={snapshot.renderer.speed}
          rotate={snapshot.renderer.rotate}
          onCanvasReady={onCanvasReady}
          onTrophyPointsChange={onTrophyPointsChange}
          fitRef={fitRef}
          fitKey={fitKey}
          platformGround={platformGround}
          platformVisible={platformVisible}
          fitOnGeometryReady={fitOnGeometryReady}
          onAppearancePartError={onAppearancePartError}
          modelPreloadRef={modelPreloadRef}
          npcIndex={snapshot.renderer.npcIndex}
          figuresIndex={snapshot.renderer.figuresIndex}
        />
      </Suspense>
    </WartoolSourceDataProvider>
  </QueryClientProvider>
);
